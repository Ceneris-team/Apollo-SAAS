import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CrearEmpresaDto } from './dto/crear-empresa.dto';
import {
  EmpresasService,
  MSJ_ADMIN_INACTIVO,
  MSJ_RUC_DUPLICADO,
  MSJ_SIN_ADMIN,
  MSJ_SUBDOMINIO_DUPLICADO,
  MSJ_YA_SUSPENDIDA,
  MSJ_YA_TIENE_ADMIN,
  generarPasswordTemporal,
} from './empresas.service';
import { LOGO_MAX_BYTES, validarLogo } from './logo.validator';
import type { PrismaService } from '../prisma/prisma.service';

type Delegado = Record<string, jest.Mock>;
interface PrismaFake {
  empresa: Delegado;
  usuario: Delegado;
  $transaction?: jest.Mock;
}
interface ConData {
  data: Record<string, unknown>;
}

/** Primer argumento con el que se llamó al mock, con el tipo que esperamos. */
function argumento<T>(fn: jest.Mock): T {
  return (fn.mock.calls as unknown[][])[0][0] as T;
}

function servicio(prisma: PrismaFake) {
  return new EmpresasService(prisma as unknown as PrismaService);
}

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

function archivo(buffer: Buffer, size = buffer.length) {
  return { buffer, size } as Express.Multer.File;
}

function errores(datos: Record<string, unknown>) {
  const dto = plainToInstance(CrearEmpresaDto, datos);
  return validateSync(dto).map((e) => e.property);
}

describe('CrearEmpresaDto', () => {
  const valido = {
    razonSocial: 'Minera',
    ruc: '20123456789',
    subdominio: 'minera-1',
  };

  it('acepta datos válidos', () => {
    expect(errores(valido)).toEqual([]);
  });

  it.each(['123', '2012345678a', '201234567890', ''])(
    'rechaza RUC "%s"',
    (ruc) => {
      expect(errores({ ...valido, ruc })).toContain('ruc');
    },
  );

  it.each([
    'Minera',
    'mi_empresa',
    'mi empresa',
    '-minera',
    'minera-',
    'a'.repeat(64),
  ])('rechaza subdominio "%s"', (subdominio) => {
    expect(errores({ ...valido, subdominio })).toContain('subdominio');
  });

  it.each(['abc', 'a1-b2', '123'])('acepta subdominio "%s"', (subdominio) => {
    expect(errores({ ...valido, subdominio })).toEqual([]);
  });
});

describe('validarLogo', () => {
  it('acepta PNG por su firma', () => {
    expect(validarLogo(archivo(PNG))).toBe('png');
  });

  it('acepta SVG limpio', () => {
    expect(
      validarLogo(archivo(Buffer.from('<svg xmlns="x"><rect/></svg>'))),
    ).toBe('svg');
  });

  it.each([
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><a href="javascript:alert(1)"/></svg>',
    // OBS-02: el mismo esquema disfrazado con entidades o caracteres de control
    '<svg><a href="javascript&#58;alert(1)"/></svg>',
    '<svg><a href="javascript&#x3A;alert(1)"/></svg>',
    '<svg><a href="javascript&colon;alert(1)"/></svg>',
    '<svg><a href="&#106;&#97;&#118;&#97;&#115;&#99;&#114;&#105;&#112;&#116;&#58;alert(1)"/></svg>',
    '<svg><a href="java&#x09;script:alert(1)"/></svg>',
    '<svg><a href="java	script:alert(1)"/></svg>',
    '<svg><a href="javascript&amp;#58;alert(1)"/></svg>',
    '<svg><a xlink:href="JaVaScRiPt:alert(1)"/></svg>',
    '<svg>&lt;script&gt;alert(1)&lt;/script&gt;</svg>',
  ])('rechaza SVG con contenido activo', (svg) => {
    expect(() => validarLogo(archivo(Buffer.from(svg)))).toThrow(
      BadRequestException,
    );
  });

  it('acepta entidades inofensivas en un SVG', () => {
    expect(
      validarLogo(
        archivo(
          Buffer.from('<svg><text>Caf&#233; &amp; T&eacute;</text></svg>'),
        ),
      ),
    ).toBe('svg');
  });

  it('rechaza otros formatos aunque digan ser PNG', () => {
    expect(() => validarLogo(archivo(Buffer.from('GIF89a')))).toThrow(
      'PNG o SVG',
    );
  });

  it('rechaza más de 2 MB', () => {
    expect(() => validarLogo(archivo(PNG, LOGO_MAX_BYTES + 1))).toThrow('2 MB');
  });

  it('exige el logo', () => {
    expect(() => validarLogo(undefined)).toThrow('obligatorio');
  });
});

describe('EmpresasService', () => {
  const dto = {
    razonSocial: 'Minera',
    ruc: '20123456789',
    subdominio: 'minera',
  };
  let prisma: PrismaFake;
  let service: EmpresasService;

  beforeEach(() => {
    prisma = {
      empresa: {
        findFirst: jest.fn(),
        findUnique: jest.fn(),
        create: jest.fn(),
      },
      usuario: { count: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    };
    service = servicio(prisma);
  });

  it('CA2: no permite un RUC ya registrado', async () => {
    prisma.empresa.findFirst.mockResolvedValue({ ruc: dto.ruc });
    await expect(service.crear(dto, archivo(PNG))).rejects.toThrow(
      new ConflictException(MSJ_RUC_DUPLICADO),
    );
    expect(prisma.empresa.create).not.toHaveBeenCalled();
  });

  it('no permite un subdominio ya registrado', async () => {
    prisma.empresa.findFirst.mockResolvedValue({ ruc: '20999999999' });
    await expect(service.crear(dto, archivo(PNG))).rejects.toThrow(
      MSJ_SUBDOMINIO_DUPLICADO,
    );
  });

  it('CA3: crea el administrador con contraseña temporal hasheada y ligado a la empresa', async () => {
    prisma.empresa.findUnique.mockResolvedValue({ id: 'e1' });
    prisma.usuario.count.mockResolvedValue(0);
    prisma.usuario.create.mockImplementation(({ data }: ConData) =>
      Promise.resolve(data),
    );

    const { passwordTemporal } = await service.crearAdministrador('e1', {
      nombres: 'Ana',
      apellidos: 'Rojas',
      email: 'ana@x.pe',
    });

    const { data } = argumento<{ data: { passwordHash: string } }>(
      prisma.usuario.create,
    );
    expect(data).toMatchObject({
      empresaId: 'e1',
      rol: 'ADMINISTRADOR_EMPRESA',
      debeCambiarPassword: true,
    });
    expect(passwordTemporal).toHaveLength(12);
    expect(data.passwordHash).not.toContain(passwordTemporal);
    expect(data.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('no crea un segundo administrador', async () => {
    prisma.empresa.findUnique.mockResolvedValue({ id: 'e1' });
    prisma.usuario.count.mockResolvedValue(1);
    await expect(
      service.crearAdministrador('e1', {
        nombres: 'A',
        apellidos: 'B',
        email: 'a@b.pe',
      }),
    ).rejects.toThrow(MSJ_YA_TIENE_ADMIN);
  });

  describe('cambiarEstado (HU-02)', () => {
    let tx: { empresa: Delegado; auditoriaEmpresa: Delegado };
    beforeEach(() => {
      tx = {
        empresa: {
          updateMany: jest.fn(),
          findUnique: jest.fn(),
          findUniqueOrThrow: jest
            .fn()
            .mockResolvedValue({ id: 'e1', estado: 'SUSPENDIDA' }),
        },
        auditoriaEmpresa: { create: jest.fn() },
      };
      prisma.$transaction = jest.fn((fn: (t: typeof tx) => unknown) => fn(tx));
    });

    it('CA1: suspende solo cambiando el estado y registra la auditoría', async () => {
      tx.empresa.updateMany.mockResolvedValue({ count: 1 });
      await service.cambiarEstado('e1', 'SUSPENDER', 'admin1', 'Falta de pago');
      expect(tx.empresa.updateMany).toHaveBeenCalledWith({
        where: { id: 'e1', estado: 'ACTIVA' },
        data: { estado: 'SUSPENDIDA' },
      });
      expect(tx.auditoriaEmpresa.create).toHaveBeenCalledWith({
        data: {
          empresaId: 'e1',
          accion: 'SUSPENDER',
          estadoAnterior: 'ACTIVA',
          estadoNuevo: 'SUSPENDIDA',
          motivo: 'Falta de pago',
          realizadoPorId: 'admin1',
        },
      });
    });

    it('CA2: reactiva una empresa suspendida', async () => {
      tx.empresa.updateMany.mockResolvedValue({ count: 1 });
      await service.cambiarEstado('e1', 'REACTIVAR', 'admin1');
      expect(argumento(tx.empresa.updateMany)).toEqual({
        where: { id: 'e1', estado: 'SUSPENDIDA' },
        data: { estado: 'ACTIVA' },
      });
    });

    it('no audita si la empresa ya estaba en ese estado', async () => {
      tx.empresa.updateMany.mockResolvedValue({ count: 0 });
      tx.empresa.findUnique.mockResolvedValue({ estado: 'SUSPENDIDA' });
      await expect(
        service.cambiarEstado('e1', 'SUSPENDER', 'admin1'),
      ).rejects.toThrow(MSJ_YA_SUSPENDIDA);
      expect(tx.auditoriaEmpresa.create).not.toHaveBeenCalled();
    });

    it('404 si la empresa no existe', async () => {
      tx.empresa.updateMany.mockResolvedValue({ count: 0 });
      tx.empresa.findUnique.mockResolvedValue(null);
      await expect(
        service.cambiarEstado('e1', 'REACTIVAR', 'admin1'),
      ).rejects.toThrow('no existe');
    });
  });

  it('genera contraseñas distintas', () => {
    expect(generarPasswordTemporal()).not.toBe(generarPasswordTemporal());
  });
});

describe('Restablecer la contraseña del administrador (superadmin)', () => {
  const EMP = '58f67e97-8100-4000-8000-000000000001';
  const ADMIN = {
    id: 'adm1',
    nombres: 'Luis',
    apellidos: 'Quispe',
    usuario: 'luis',
  };
  let prisma: PrismaFake;
  let service: EmpresasService;

  beforeEach(() => {
    prisma = {
      empresa: {
        findUnique: jest.fn().mockResolvedValue({ usuarios: [ADMIN] }),
      },
      usuario: { updateMany: jest.fn().mockResolvedValue({ count: 1 }) },
    };
    service = servicio(prisma);
  });

  it('genera una temporal, obliga a cambiarla y cierra sus sesiones', async () => {
    const r = await service.restablecerPasswordAdministrador(EMP);
    expect(r.usuario).toEqual(ADMIN);
    expect(r.passwordTemporal).toHaveLength(12);
    const { where, data } = argumento<{
      where: unknown;
      data: Record<string, unknown>;
    }>(prisma.usuario.updateMany);
    expect(where).toEqual({ id: 'adm1', activo: true });
    expect(data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(data.debeCambiarPassword).toBe(true);
    expect(data.sesionesDesde).toBeInstanceOf(Date);
  });

  it('404 si la empresa no existe o no tiene administrador', async () => {
    prisma.empresa.findUnique.mockResolvedValueOnce(null);
    await expect(service.restablecerPasswordAdministrador(EMP)).rejects.toThrow(
      'La empresa no existe',
    );
    prisma.empresa.findUnique.mockResolvedValueOnce({ usuarios: [] });
    await expect(service.restablecerPasswordAdministrador(EMP)).rejects.toThrow(
      MSJ_SIN_ADMIN,
    );
    expect(prisma.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('409 si el administrador está desactivado', async () => {
    prisma.usuario.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.restablecerPasswordAdministrador(EMP)).rejects.toThrow(
      MSJ_ADMIN_INACTIVO,
    );
  });
});
