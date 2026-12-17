import { LimiteAlcanzadoException } from '../limites/politica';
import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { BuscarUsuariosDto, MSJ_SIN_FILTROS } from './dto/buscar-usuarios.dto';
import { CrearUsuarioDto } from './dto/crear-usuario.dto';
import { EditarUsuarioDto } from './dto/editar-usuario.dto';
import { PerfilService } from '../auth/perfil.service';
import { Prisma } from '../generated/prisma/client';
import {
  apellidosAgrupados,
  candidatosUsuario,
  elegirUsuarioLibre,
  normalizar,
} from './nombre-usuario';
import {
  catalogoEliminado,
  MSJ_AREA_NO_DISPONIBLE,
  MSJ_AREA_NO_EXISTE,
  MSJ_CATALOGO_NO_EXISTE,
  MSJ_PUESTO_NO_EXISTE,
  MSJ_SEDE_NO_EXISTE,
  MSJ_PUESTO_DE_OTRA_AREA,
  MSJ_PUESTO_NO_DISPONIBLE,
  MSJ_USUARIO_DUPLICADO,
  MSJ_YA_ACTIVO,
  UsuariosService,
} from './usuarios.service';

/** HU-03: límites sin tope; ejecuta la acción con el mismo mock de BD. */
const limitesLibres = (db: unknown) => ({
  verificar: jest.fn(),
  conLimite: jest.fn((_e: string, _r: string, _n: unknown, accion: (tx: unknown) => unknown) =>
    accion(db),
  ),
});

const SEDE = '11111111-1111-4111-8111-111111111111';
const AREA = '22222222-2222-4222-8222-222222222222';
const PUESTO = '33333333-3333-4333-8333-333333333333';

const valido = {
  nombres: 'Juan Carlos',
  apellidos: 'Pérez Rojas',
  tipoDocumento: 'DNI' as const,
  numeroDocumento: '12345678',
  usuario: 'jperez',
  rol: 'TRABAJADOR' as const,
  sedeId: SEDE,
  areaId: AREA,
  puestoId: PUESTO,
};

describe('nombre de usuario (APO-40)', () => {
  it('normaliza tildes y ñ', () => {
    expect(normalizar('  Ñaupari Pérez ')).toBe('naupari perez');
  });

  it('propone jperez, jperezr, juan.perez y luego números', () => {
    const gen = candidatosUsuario('Juan Carlos', 'Pérez Rojas');
    expect([...Array(5)].map(() => gen.next().value)).toEqual([
      'jperez',
      'jperezr',
      'juan.perez',
      'jperez2',
      'jperez3',
    ]);
  });

  it('CA3: sugiere uno libre en la empresa', () => {
    expect(elegirUsuarioLibre('Juan', 'Pérez Rojas', new Set(['jperez', 'jperezr']))).toBe(
      'juan.perez',
    );
    expect(elegirUsuarioLibre('Juan', 'Pérez', new Set(['jperez', 'juan.perez']))).toBe('jperez2');
  });

  it('CA-03 (DEF-05): los apellidos compuestos no se cortan en la partícula', () => {
    const gen = candidatosUsuario('María José', 'De la Cruz Huamán');
    expect([...Array(3)].map(() => gen.next().value)).toEqual([
      'mdelacruz',
      'mdelacruzh',
      'maria.delacruz',
    ]);
    expect(apellidosAgrupados('Del Río San Martín')).toEqual(['delrio', 'sanmartin']);
    expect(apellidosAgrupados('Ortega y Gasset Pérez')).toEqual(['ortegaygasset', 'perez']);
    expect(apellidosAgrupados('Pérez Rojas')).toEqual(['perez', 'rojas']);
    expect(elegirUsuarioLibre('Ana', 'de los Santos', new Set())).toBe('adelossantos');
  });

  it('siempre devuelve al menos 3 caracteres', () => {
    expect(elegirUsuarioLibre('A', 'B', new Set())).toBe('ab0');
  });
});

describe('CrearUsuarioDto', () => {
  const errores = (datos: object) =>
    validateSync(plainToInstance(CrearUsuarioDto, datos)).map((e) => e.property);

  it('acepta datos válidos', () => {
    expect(errores(valido)).toEqual([]);
  });

  it('valida DNI y carné de extranjería según el tipo', () => {
    expect(errores({ ...valido, numeroDocumento: undefined })).toContain('numeroDocumento');
    expect(errores({ ...valido, tipoDocumento: 'CE' })).toContain('numeroDocumento');
    expect(errores({ ...valido, tipoDocumento: 'CE', numeroDocumento: '001234567' })).toEqual([]);
    expect(errores({ ...valido, tipoDocumento: 'CE', numeroDocumento: '1234567890123' })).toContain(
      'numeroDocumento',
    );
  });

  it('no permite crear SUPERADMIN ni ADMINISTRADOR_EMPRESA', () => {
    expect(errores({ ...valido, rol: 'SUPERADMIN' })).toContain('rol');
    expect(errores({ ...valido, rol: 'ADMINISTRADOR_EMPRESA' })).toContain('rol');
  });

  it.each(['Jperez', 'j', 'juan perez', '.juan', 'juan-'])('rechaza el usuario "%s"', (usuario) => {
    // 'Jperez' se pasa a minúsculas antes de validar, así que es válido
    const resultado = errores({ ...valido, usuario });
    if (usuario === 'Jperez') expect(resultado).toEqual([]);
    else expect(resultado).toContain('usuario');
  });

  it('exige sede, área y puesto', () => {
    expect(errores({ ...valido, sedeId: '', areaId: undefined, puestoId: 'x' })).toEqual(
      expect.arrayContaining(['sedeId', 'areaId', 'puestoId']),
    );
  });
});

describe('UsuariosService.crear', () => {
  let prisma: any;
  let service: UsuariosService;

  beforeEach(() => {
    prisma = {
      sede: {
        findFirst: jest.fn().mockResolvedValue({
          activa: true,
          vigenciaDesde: null,
          vigenciaHasta: null,
        }),
      },
      area: { findFirst: jest.fn().mockResolvedValue({ activa: true }) },
      puesto: {
        findFirst: jest.fn().mockResolvedValue({ activo: true, areaId: AREA }),
      },
      usuario: {
        findFirst: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockImplementation(({ data }) => Promise.resolve(data)),
      },
    };
    service = new UsuariosService(prisma, limitesLibres(prisma) as never);
  });

  it('HU-03: no crea el usuario si la empresa alcanzó su límite', async () => {
    const limites = {
      conLimite: jest
        .fn()
        .mockRejectedValue(
          new LimiteAlcanzadoException(
            { recurso: 'USUARIOS', uso: 250n, limite: 250n, ciclo: '250', plan: 'Estándar' },
            1n,
          ),
        ),
    };
    service = new UsuariosService(prisma, limites as never);
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(LimiteAlcanzadoException);
    expect(limites.conLimite).toHaveBeenCalledWith('emp1', 'USUARIOS', 1, expect.any(Function));
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('DEF-31: si el puesto se elimina entre la validación y el alta, responde 400 (no 500)', async () => {
    prisma.usuario.create.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('x', {
        code: 'P2003',
        clientVersion: 'test',
        meta: {
          modelName: 'Usuario',
          driverAdapterError: { cause: { constraint: { index: 'usuarios_puesto_id_fkey' } } },
        },
      }),
    );
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(
      new BadRequestException(MSJ_PUESTO_NO_EXISTE),
    );
  });

  it('CA1: registra con contraseña temporal y ligado a la empresa de la sesión', async () => {
    const { passwordTemporal } = await service.crear('emp1', { ...valido });
    const data = prisma.usuario.create.mock.calls[0][0].data;
    expect(data).toMatchObject({
      empresaId: 'emp1',
      debeCambiarPassword: true,
      rol: 'TRABAJADOR',
    });
    expect(passwordTemporal).toHaveLength(12);
    expect(data.passwordHash).toMatch(/^\$argon2id\$/);
  });

  it('CA2: no permite un DNI ya registrado en la empresa', async () => {
    prisma.usuario.findFirst.mockImplementation(({ where }) =>
      Promise.resolve(where.numeroDocumento ? { id: 'x' } : null),
    );
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(
      new ConflictException('El DNI ya está registrado en tu empresa'),
    );
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('busca el DNI solo dentro de la empresa', async () => {
    await service.crear('emp1', { ...valido });
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          empresaId: 'emp1',
          numeroDocumento: '12345678',
        }),
      }),
    );
  });

  it('no permite un usuario ya existente', async () => {
    prisma.usuario.findFirst.mockImplementation(({ where }) =>
      Promise.resolve(where.usuario ? { id: 'x' } : null),
    );
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(MSJ_USUARIO_DUPLICADO);
  });

  it('avisa si el nombre de usuario ya está en uso, solo dentro de la empresa', async () => {
    prisma.usuario.findFirst.mockResolvedValueOnce({ id: 'x' });
    await expect(service.usuarioDisponible('emp1', ' JPerez ')).resolves.toBe(false);
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { empresaId: 'emp1', usuario: 'jperez' } }),
    );
    await expect(service.usuarioDisponible('emp1', 'libre')).resolves.toBe(true);
  });

  it('busca homónimos sin distinguir mayúsculas ni espacios de más, dentro de la empresa', async () => {
    prisma.usuario.findMany = jest.fn().mockResolvedValue([]);
    await service.homonimos('emp1', '  Juan   Carlos ', 'PÉREZ  rojas');
    expect(prisma.usuario.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          empresaId: 'emp1',
          nombres: { equals: 'Juan Carlos', mode: 'insensitive' },
          apellidos: { equals: 'PÉREZ rojas', mode: 'insensitive' },
        },
      }),
    );
    prisma.usuario.findMany.mockClear();
    await expect(service.homonimos('emp1', 'Juan', '  ')).resolves.toEqual([]);
    expect(prisma.usuario.findMany).not.toHaveBeenCalled();
  });

  it.each([
    ['DNI', '1234567'],
    ['DNI', '1234567A'],
    ['CE', '12345678'],
  ] as const)('rechaza %s con número %s', async (tipoDocumento, numeroDocumento) => {
    await expect(
      service.crear('emp1', { ...valido, tipoDocumento, numeroDocumento }),
    ).rejects.toThrow(BadRequestException);
  });

  it('registra altas con carné de extranjería y conserva los ceros', async () => {
    await service.crear('emp1', {
      ...valido,
      tipoDocumento: 'CE',
      numeroDocumento: '001234567',
    });
    expect(prisma.usuario.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ tipoDocumento: 'CE', numeroDocumento: '001234567' }),
      }),
    );
  });

  it('rechaza una sede de otra empresa', async () => {
    prisma.sede.findFirst.mockResolvedValue(null);
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow('sede');
    expect(prisma.sede.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: SEDE, empresaId: 'emp1' } }),
    );
  });

  it('HU-14 CA3: no asigna usuarios nuevos a una sede inactiva', async () => {
    prisma.sede.findFirst.mockResolvedValue({
      activa: false,
      vigenciaDesde: null,
      vigenciaHasta: null,
    });
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow('inactiva');
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('HU-14 CA3: tampoco a una sede con la vigencia terminada', async () => {
    prisma.sede.findFirst.mockResolvedValue({
      activa: true,
      vigenciaDesde: null,
      vigenciaHasta: new Date('2020-01-31T00:00:00Z'),
    });
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow('ya terminó');
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('HU-15: no asigna usuarios nuevos a un área o un puesto inactivos', async () => {
    prisma.area.findFirst.mockResolvedValueOnce({ activa: false });
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(MSJ_AREA_NO_DISPONIBLE);
    prisma.puesto.findFirst.mockResolvedValueOnce({
      activo: false,
      areaId: AREA,
    });
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(MSJ_PUESTO_NO_DISPONIBLE);
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });

  it('HU-15: el puesto debe pertenecer al área elegida', async () => {
    prisma.puesto.findFirst.mockResolvedValue({
      activo: true,
      areaId: 'otra-area',
    });
    await expect(service.crear('emp1', { ...valido })).rejects.toThrow(MSJ_PUESTO_DE_OTRA_AREA);
    expect(prisma.usuario.create).not.toHaveBeenCalled();
  });
});

describe('DEF-27: edición del DNI', () => {
  it.each(['', '1234567', '123456789', '1234567A', 12345678, null])(
    'rechaza el DNI inválido %p',
    (dni) => {
      expect(validateSync(plainToInstance(EditarUsuarioDto, { dni }))).toEqual([
        expect.objectContaining({ property: 'dni' }),
      ]);
    },
  );

  function contexto(numeroDocumento: string | null = '12345678') {
    const usuario = {
      id: 'usuario',
      empresaId: 'empresa',
      tipoDocumento: numeroDocumento ? 'DNI' : null,
      numeroDocumento,
    };
    const prisma = {
      usuario: {
        findFirst: jest.fn().mockResolvedValue(usuario),
        findUniqueOrThrow: jest.fn().mockResolvedValue(usuario),
        update: jest.fn(({ data }) => Promise.resolve(Object.assign(usuario, data))),
      },
    };
    return {
      prisma,
      service: new UsuariosService(prisma as never, limitesLibres(prisma) as never),
      perfil: new PerfilService(prisma as never),
    };
  }

  it('permite editar un CE válido y rechaza CE fuera de longitud o dos documentos', async () => {
    const { service, perfil } = contexto();
    const ce = '001234567';
    expect(validateSync(plainToInstance(EditarUsuarioDto, { ce }))).toEqual([]);
    expect(validateSync(plainToInstance(EditarUsuarioDto, { ce: '12345678' }))).toContainEqual(
      expect.objectContaining({ property: 'ce' }),
    );
    await expect(
      service.editar('empresa', 'usuario', {
        ce,
        dni: '12345678',
        numeroDocumentoAnterior: '12345678',
      }),
    ).rejects.toThrow(BadRequestException);
    await service.editar('empresa', 'usuario', { ce, numeroDocumentoAnterior: '12345678' });
    await expect(perfil.obtener('usuario')).resolves.toMatchObject({
      tipoDocumento: 'CE',
      numeroDocumento: ce,
    });
  });

  it.each(['12345678', null])(
    'CP-293: muestra el nuevo DNI en el perfil si antes tenía %p',
    async (anterior) => {
      const { service, prisma, perfil } = contexto(anterior);
      const dni = '01234567';
      expect(validateSync(plainToInstance(EditarUsuarioDto, { dni }))).toEqual([]);
      await service.editar('empresa', 'usuario', { dni, numeroDocumentoAnterior: anterior });
      expect(prisma.usuario.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({ empresaId: 'empresa', numeroDocumento: anterior }),
          data: expect.objectContaining({ tipoDocumento: 'DNI', numeroDocumento: dni }),
        }),
      );
      await expect(perfil.obtener('usuario')).resolves.toMatchObject({
        tipoDocumento: 'DNI',
        numeroDocumento: dni,
      });
    },
  );

  it('traduce la restricción única de la empresa a un error claro', async () => {
    const { service, prisma } = contexto();
    prisma.usuario.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('duplicado', {
        code: 'P2002',
        clientVersion: 'test',
        meta: { target: ['empresa_id', 'tipo_documento', 'numero_documento'] },
      }),
    );
    await expect(
      service.editar('empresa', 'usuario', {
        dni: '01234567',
        numeroDocumentoAnterior: '12345678',
      }),
    ).rejects.toThrow('El DNI ya está registrado en tu empresa');
  });

  it('rechaza usuarios de otra empresa y confirmaciones sobre un valor desactualizado', async () => {
    const { service, prisma } = contexto();
    const dto = { dni: '01234567', numeroDocumentoAnterior: '87654321' };
    await expect(service.editar('empresa', 'usuario', dto)).rejects.toThrow(ConflictException);
    prisma.usuario.findFirst.mockResolvedValue(null);
    await expect(service.editar('otra empresa', 'usuario', dto)).rejects.toThrow(NotFoundException);
    expect(prisma.usuario.findFirst).toHaveBeenLastCalledWith(
      expect.objectContaining({
        where: { id: 'usuario', empresaId: 'otra empresa' },
      }),
    );
    expect(prisma.usuario.update).not.toHaveBeenCalled();
  });
});

describe('HU-11: desactivar y restablecer contraseña', () => {
  const U = '44444444-4444-4444-8444-444444444444';
  let prisma: any;
  let service: UsuariosService;

  beforeEach(() => {
    prisma = {
      usuario: {
        findFirst: jest.fn().mockResolvedValue({ id: U }),
        updateMany: jest.fn().mockResolvedValue({ count: 1 }),
        findUniqueOrThrow: jest.fn().mockResolvedValue({ id: U, activo: false }),
      },
    };
    service = new UsuariosService(prisma, limitesLibres(prisma) as never);
  });

  it('HU-03: reactivar ocupa cupo del plan; desactivar no', async () => {
    const limites = {
      conLimite: jest
        .fn()
        .mockRejectedValue(
          new LimiteAlcanzadoException(
            { recurso: 'USUARIOS', uso: 250n, limite: 250n, ciclo: '250', plan: 'Estándar' },
            1n,
          ),
        ),
    };
    service = new UsuariosService(prisma, limites as never);
    await expect(service.cambiarActivo('emp1', 'admin', U, true)).rejects.toThrow(
      LimiteAlcanzadoException,
    );
    expect(prisma.usuario.updateMany).not.toHaveBeenCalled();

    await service.cambiarActivo('emp1', 'admin', U, false);
    expect(limites.conLimite).toHaveBeenCalledTimes(1);
    expect(prisma.usuario.updateMany).toHaveBeenCalledTimes(1);
  });

  it('HU-03: reactivar a alguien ya activo responde «ya activo» sin pasar por el límite', async () => {
    prisma.usuario.findFirst.mockResolvedValue({ id: U, activo: true });
    const limites = { conLimite: jest.fn() };
    service = new UsuariosService(prisma, limites as never);
    await expect(service.cambiarActivo('emp1', 'admin', U, true)).rejects.toThrow(MSJ_YA_ACTIVO);
    expect(limites.conLimite).not.toHaveBeenCalled();
  });

  it('CA1: desactiva de forma lógica (solo cambia activo, no borra)', async () => {
    await service.cambiarActivo('emp1', 'admin', U, false);
    expect(prisma.usuario.updateMany).toHaveBeenCalledWith({
      where: { id: U, empresaId: 'emp1', activo: true },
      data: { activo: false },
    });
    expect(prisma.usuario.delete).toBeUndefined();
  });

  it('reactiva a un usuario desactivado', async () => {
    await service.cambiarActivo('emp1', 'admin', U, true);
    expect(prisma.usuario.updateMany.mock.calls[0][0]).toEqual({
      where: { id: U, empresaId: 'emp1', activo: false },
      data: { activo: true },
    });
  });

  it('409 si ya estaba desactivado', async () => {
    prisma.usuario.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.cambiarActivo('emp1', 'admin', U, false)).rejects.toThrow(
      'ya está desactivado',
    );
  });

  it('CA2: genera una nueva contraseña temporal y obliga a cambiarla', async () => {
    const { passwordTemporal } = await service.restablecerPassword('emp1', 'admin', U);
    const { where, data } = prisma.usuario.updateMany.mock.calls[0][0];
    expect(where).toEqual({ id: U, empresaId: 'emp1', activo: true });
    expect(data.debeCambiarPassword).toBe(true);
    expect(passwordTemporal).toHaveLength(12);
    expect(data.passwordHash).toMatch(/^\$argon2id\$/);
    expect(data.sesionesDesde).toBeInstanceOf(Date);
  });

  it('no restablece la contraseña de un usuario desactivado', async () => {
    prisma.usuario.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.restablecerPassword('emp1', 'admin', U)).rejects.toThrow('reactívalo');
  });

  it('no permite actuar sobre un usuario de otra empresa', async () => {
    prisma.usuario.findFirst.mockResolvedValue(null);
    await expect(service.restablecerPassword('emp1', 'admin', U)).rejects.toThrow(
      'no existe en tu empresa',
    );
    expect(prisma.usuario.findFirst).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: U, empresaId: 'emp1' } }),
    );
    expect(prisma.usuario.updateMany).not.toHaveBeenCalled();
  });

  it('el administrador no puede desactivarse ni restablecerse a sí mismo', async () => {
    await expect(service.cambiarActivo('emp1', U, U, false)).rejects.toThrow(BadRequestException);
    await expect(service.restablecerPassword('emp1', U, U)).rejects.toThrow(BadRequestException);
  });
});

describe('HU-10: buscar y filtrar usuarios', () => {
  let prisma: any;
  let service: UsuariosService;
  const administrador = {
    rol: 'ADMINISTRADOR_EMPRESA' as const,
    sedeId: null,
    areaId: null,
  };
  const supervisor = {
    rol: 'SUPERVISOR' as const,
    sedeId: SEDE,
    areaId: AREA,
  };
  const dto = (datos: Record<string, unknown>) => {
    const d = plainToInstance(BuscarUsuariosDto, datos);
    return {
      d,
      errores: validateSync(d, { whitelist: true, forbidNonWhitelisted: true }),
    };
  };

  beforeEach(() => {
    prisma = {
      usuario: {
        count: jest.fn().mockResolvedValue(45),
        findMany: jest.fn().mockResolvedValue([]),
      },
      $transaction: jest.fn((ops: Promise<unknown>[] | ((tx: any) => unknown)) =>
        typeof ops === 'function' ? ops(prisma) : Promise.all(ops),
      ),
    };
    service = new UsuariosService(prisma, limitesLibres(prisma) as never);
  });

  it('detalle 1: exige al menos un filtro', async () => {
    await expect(service.buscar('emp1', dto({}).d, administrador)).rejects.toThrow(
      new BadRequestException(MSJ_SIN_FILTROS),
    );
    await expect(service.buscar('emp1', dto({ pagina: '2' }).d, administrador)).rejects.toThrow(
      MSJ_SIN_FILTROS,
    );
    expect(prisma.usuario.findMany).not.toHaveBeenCalled();
  });

  it('DEF-06: un nombre que queda vacío al normalizarse no cuenta como filtro', async () => {
    for (const nombre of ['!!', '¿?', ' ** ']) {
      const { d, errores } = dto({ nombre });
      expect(errores).toEqual([]);
      await expect(service.buscar('emp1', d, administrador)).rejects.toThrow(
        new BadRequestException(MSJ_SIN_FILTROS),
      );
    }
    expect(prisma.usuario.count).not.toHaveBeenCalled();
    expect(prisma.usuario.findMany).not.toHaveBeenCalled();

    // Con otro filtro efectivo la búsqueda sigue y el nombre vacío se ignora.
    await service.buscar('emp1', dto({ nombre: '!!', estado: 'activo' }).d, administrador);
    expect(prisma.usuario.findMany.mock.calls[0][0].where).toMatchObject({
      empresaId: 'emp1',
      AND: [],
      activo: true,
    });
  });

  it('CA1: combina todos los filtros con Y y siempre dentro de la empresa', async () => {
    const { d, errores } = dto({
      nombre: ' María  Pérez ',
      documento: '4000',
      sedeId: SEDE,
      puestoId: PUESTO,
      estado: 'inactivo',
    });
    expect(errores).toHaveLength(0);
    await service.buscar('emp1', d, administrador);
    const { where } = prisma.usuario.findMany.mock.calls[0][0];
    expect(where).toEqual({
      empresaId: 'emp1',
      AND: [{ busqueda: { contains: 'maria' } }, { busqueda: { contains: 'perez' } }],
      numeroDocumento: { contains: '4000' },
      sedeId: SEDE,
      puestoId: PUESTO,
      activo: false,
    });
    expect(prisma.usuario.count.mock.calls[0][0].where).toEqual(where);
  });

  it('CA1: pagina los resultados y ordena por apellidos', async () => {
    const r = await service.buscar(
      'emp1',
      dto({ estado: 'activo', pagina: '3', tamano: '20' }).d,
      administrador,
    );
    const args = prisma.usuario.findMany.mock.calls[0][0];
    expect(args).toMatchObject({
      skip: 40,
      take: 20,
      orderBy: [{ apellidos: 'asc' }, { nombres: 'asc' }, { id: 'asc' }],
    });
    expect(r).toMatchObject({ total: 45, pagina: 3, tamano: 20, paginas: 3 });
  });

  it('limita la búsqueda del supervisor a los trabajadores de su sede y área', async () => {
    const { d, errores } = dto({ nombre: 'Juan', sedeId: SEDE, areaId: AREA });
    expect(errores).toHaveLength(0);
    await service.buscar('emp1', d, supervisor);
    expect(prisma.usuario.findMany.mock.calls[0][0].where).toMatchObject({
      empresaId: 'emp1',
      sedeId: SEDE,
      areaId: AREA,
      rol: 'TRABAJADOR',
    });
  });

  it.each([
    ['sedeId', '99999999-9999-4999-8999-999999999999'],
    ['areaId', '99999999-9999-4999-8999-999999999999'],
  ] as const)('deniega al supervisor filtrar por otra %s', async (campo, id) => {
    await expect(
      service.buscar('emp1', dto({ nombre: 'Juan', [campo]: id }).d, supervisor),
    ).rejects.toMatchObject({ status: 403 });
    expect(prisma.usuario.findMany).not.toHaveBeenCalled();
  });

  it('valida los filtros', () => {
    expect(dto({ nombre: 'a' }).errores).not.toHaveLength(0);
    expect(dto({ documento: '12-3' }).errores).not.toHaveLength(0);
    expect(dto({ sedeId: 'x' }).errores).not.toHaveLength(0);
    expect(dto({ areaId: 'x' }).errores).not.toHaveLength(0);
    expect(dto({ estado: 'todos' }).errores).not.toHaveLength(0);
    expect(dto({ estado: 'activo', tamano: '101' }).errores).not.toHaveLength(0);
    expect(dto({ estado: 'activo', pagina: '0' }).errores).not.toHaveLength(0);
    const { d } = dto({ documento: ' ab12 ', nombre: '   ' });
    expect(d.documento).toBe('AB12');
    expect(d.nombre).toBeUndefined();
    expect(d).toMatchObject({ pagina: 1, tamano: 20 });
  });
});

describe('DEF-31: catalogoEliminado', () => {
  const fk = (index: string) =>
    new Prisma.PrismaClientKnownRequestError('x', {
      code: 'P2003',
      clientVersion: 'test',
      meta: { driverAdapterError: { cause: { constraint: { index } } } },
    });

  it('dice qué catálogo se eliminó, también desde el historial de cambios de puesto', () => {
    expect(catalogoEliminado(fk('usuarios_sede_id_fkey'))?.message).toBe(MSJ_SEDE_NO_EXISTE);
    expect(catalogoEliminado(fk('usuarios_area_id_fkey'))?.message).toBe(MSJ_AREA_NO_EXISTE);
    expect(catalogoEliminado(fk('usuarios_puesto_id_fkey'))?.message).toBe(MSJ_PUESTO_NO_EXISTE);
    expect(catalogoEliminado(fk('historial_puestos_area_nueva_id_fkey'))?.message).toBe(
      MSJ_AREA_NO_EXISTE,
    );
    expect(catalogoEliminado(fk('historial_puestos_puesto_nuevo_id_fkey'))?.message).toBe(
      MSJ_PUESTO_NO_EXISTE,
    );
    expect(catalogoEliminado(fk('otra'))?.message).toBe(MSJ_CATALOGO_NO_EXISTE);
  });

  it('otros errores siguen su camino', () => {
    expect(catalogoEliminado(new Error('x'))).toBeNull();
    expect(
      catalogoEliminado(
        new Prisma.PrismaClientKnownRequestError('x', { code: 'P2002', clientVersion: 'test' }),
      ),
    ).toBeNull();
  });
});
