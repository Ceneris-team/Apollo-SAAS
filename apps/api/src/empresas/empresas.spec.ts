import { BadRequestException, ConflictException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { CrearEmpresaDto } from './dto/crear-empresa.dto';
import {
  EmpresasService,
  MSJ_RUC_DUPLICADO,
  MSJ_SUBDOMINIO_DUPLICADO,
  MSJ_YA_TIENE_ADMIN,
  generarPasswordTemporal,
} from './empresas.service';
import { LOGO_MAX_BYTES, validarLogo } from './logo.validator';

const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');

function archivo(buffer: Buffer, size = buffer.length) {
  return { buffer, size } as Express.Multer.File;
}

function errores(datos: Record<string, unknown>) {
  const dto = plainToInstance(CrearEmpresaDto, datos);
  return validateSync(dto).map((e) => e.property);
}

describe('CrearEmpresaDto', () => {
  const valido = { razonSocial: 'Minera', ruc: '20123456789', subdominio: 'minera-1' };

  it('acepta datos válidos', () => {
    expect(errores(valido)).toEqual([]);
  });

  it.each(['123', '2012345678a', '201234567890', ''])('rechaza RUC "%s"', (ruc) => {
    expect(errores({ ...valido, ruc })).toContain('ruc');
  });

  it.each(['Minera', 'mi_empresa', 'mi empresa', '-minera', 'minera-', 'a'.repeat(64)])(
    'rechaza subdominio "%s"',
    (subdominio) => {
      expect(errores({ ...valido, subdominio })).toContain('subdominio');
    },
  );

  it.each(['abc', 'a1-b2', '123'])('acepta subdominio "%s"', (subdominio) => {
    expect(errores({ ...valido, subdominio })).toEqual([]);
  });
});

describe('validarLogo', () => {
  it('acepta PNG por su firma', () => {
    expect(validarLogo(archivo(PNG))).toBe('png');
  });

  it('acepta SVG limpio', () => {
    expect(validarLogo(archivo(Buffer.from('<svg xmlns="x"><rect/></svg>')))).toBe('svg');
  });

  it.each([
    '<svg><script>alert(1)</script></svg>',
    '<svg onload="alert(1)"></svg>',
    '<svg><a href="javascript:alert(1)"/></svg>',
  ])('rechaza SVG con contenido activo', (svg) => {
    expect(() => validarLogo(archivo(Buffer.from(svg)))).toThrow(BadRequestException);
  });

  it('rechaza otros formatos aunque digan ser PNG', () => {
    expect(() => validarLogo(archivo(Buffer.from('GIF89a')))).toThrow('PNG o SVG');
  });

  it('rechaza más de 2 MB', () => {
    expect(() => validarLogo(archivo(PNG, LOGO_MAX_BYTES + 1))).toThrow('2 MB');
  });

  it('exige el logo', () => {
    expect(() => validarLogo(undefined)).toThrow('obligatorio');
  });
});

describe('EmpresasService', () => {
  const dto = { razonSocial: 'Minera', ruc: '20123456789', subdominio: 'minera' };
  let prisma: any;
  let service: EmpresasService;

  beforeEach(() => {
    prisma = {
      empresa: { findFirst: jest.fn(), findUnique: jest.fn(), create: jest.fn() },
      usuario: { count: jest.fn(), create: jest.fn() },
    };
    service = new EmpresasService(prisma);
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
    await expect(service.crear(dto, archivo(PNG))).rejects.toThrow(MSJ_SUBDOMINIO_DUPLICADO);
  });

  it('CA3: crea el administrador con contraseña temporal hasheada y ligado a la empresa', async () => {
    prisma.empresa.findUnique.mockResolvedValue({ id: 'e1' });
    prisma.usuario.count.mockResolvedValue(0);
    prisma.usuario.create.mockImplementation(({ data }) => Promise.resolve(data));

    const { passwordTemporal } = await service.crearAdministrador('e1', {
      nombres: 'Ana',
      apellidos: 'Rojas',
      email: 'ana@x.pe',
    });

    const data = prisma.usuario.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      empresaId: 'e1',
      rol: 'ADMINISTRADOR_EMPRESA',
      debeCambiarPassword: true,
    });
    expect(passwordTemporal).toHaveLength(12);
    expect(data.passwordHash).not.toContain(passwordTemporal);
    expect(data.passwordHash).toMatch(/^\$2[aby]\$12\$/);
  });

  it('no crea un segundo administrador', async () => {
    prisma.empresa.findUnique.mockResolvedValue({ id: 'e1' });
    prisma.usuario.count.mockResolvedValue(1);
    await expect(
      service.crearAdministrador('e1', { nombres: 'A', apellidos: 'B', email: 'a@b.pe' }),
    ).rejects.toThrow(MSJ_YA_TIENE_ADMIN);
  });

  it('genera contraseñas distintas', () => {
    expect(generarPasswordTemporal()).not.toBe(generarPasswordTemporal());
  });
});
