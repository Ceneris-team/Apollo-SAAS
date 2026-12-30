import { ForbiddenException } from '@nestjs/common';
import { crearCapacitacionSchema } from '@apollo/schemas';
import { CrearCapacitacionPipe } from './crear-capacitacion.pipe';
import { CapacitacionesService } from './capacitaciones.service';
import { PrismaService } from '../prisma/prisma.service';
import { UsuarioSesion } from '../auth/decoradores';
import { CapacitacionesController, EditarDatosDto, EvaluarDto } from './capacitaciones.module';
import { crearValidationPipe } from '../validacion';
import { ROLES } from '../auth/decoradores';

const valido = {
  titulo: ' Inducción ',
  descripcion: 'Seguridad en planta',
  categoria: 'SST',
  duracionMinutos: 60,
  intentos: 3,
};
const pipe = new CrearCapacitacionPipe();
const validar = async (body: unknown) => pipe.transform(body);
const sesion: UsuarioSesion = {
  id: 'creador',
  empresaId: 'empresa-a',
  usuario: 'supervisor',
  email: null,
  rol: 'SUPERVISOR',
};

describe('HU-17: creación de capacitación', () => {
  const prisma = {
    capacitacion: {
      create: jest.fn().mockImplementation(({ data }) => Promise.resolve({ id: 'nueva', ...data })),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn(),
    },
    usoIaModelo: { updateMany: jest.fn().mockResolvedValue({ count: 1 }), findMany: jest.fn() },
  };
  const service = new CapacitacionesService(prisma as unknown as PrismaService);
  beforeEach(() => jest.clearAllMocks());
  it('registra Borrador con nota 11 por defecto y el tenant/creador de la sesión', async () => {
    const dto = await validar(valido);
    expect(await service.crear(sesion, dto)).toMatchObject({
      estado: 'DRAFT',
      notaMinima: 11,
      titulo: 'Inducción',
      empresaId: 'empresa-a',
      creadoPorId: 'creador',
    });
  });
  it.each([0, 11, 14.5, 20])('permite cambiar la nota a %s', async (notaMinima) => {
    expect((await service.crear(sesion, await validar({ ...valido, notaMinima }))).notaMinima).toBe(
      notaMinima,
    );
  });
  it.each(['titulo', 'descripcion', 'categoria', 'duracionMinutos', 'intentos'])(
    'rechaza omitir %s sin persistir',
    async (campo) => {
      const body = { ...valido };
      delete body[campo];
      await expect(validar(body).then((dto) => service.crear(sesion, dto))).rejects.toThrow();
      expect(prisma.capacitacion.create).not.toHaveBeenCalled();
    },
  );
  it.each(['titulo', 'descripcion', 'categoria'])('rechaza espacios en %s', async (campo) => {
    await expect(validar({ ...valido, [campo]: '   ' })).rejects.toThrow();
  });
  it.each([-1, 21, null, '', '11', 11.111])('rechaza nota inválida %s', async (notaMinima) => {
    await expect(validar({ ...valido, notaMinima })).rejects.toThrow();
  });
  it.each([
    { intentos: 0 },
    { intentos: 1.5 },
    { duracionMinutos: 0 },
    { duracionMinutos: 1.5 },
    { estado: 'PUBLISHED' },
    { empresaId: 'otra' },
    { creadoPorId: 'otro' },
  ])('rechaza datos inválidos o suplantación %j', async (extra) => {
    await expect(validar({ ...valido, ...extra })).rejects.toThrow();
  });
  it('limita las rutas a administrador y supervisor', () => {
    expect(Reflect.getMetadata(ROLES, CapacitacionesController)).toEqual([
      'ADMINISTRADOR_EMPRESA',
      'SUPERVISOR',
    ]);
    expect(Reflect.getMetadata(ROLES, CapacitacionesController.prototype.listar)).toEqual([
      'ADMINISTRADOR_EMPRESA',
      'SUPERVISOR',
      'TRABAJADOR',
    ]);
    expect(Reflect.getMetadata(ROLES, CapacitacionesController.prototype.crear)).toBeUndefined();
  });
  it.each(['TRABAJADOR', 'SUPERADMIN'] as const)('impide crear al rol %s', (rol) => {
    expect(() => service.crear({ ...sesion, rol }, crearCapacitacionSchema.parse(valido))).toThrow(
      ForbiddenException,
    );
    expect(prisma.capacitacion.create).not.toHaveBeenCalled();
  });
  it('rechaza creadores sin empresa', () => {
    expect(() =>
      service.crear({ ...sesion, empresaId: null }, crearCapacitacionSchema.parse(valido)),
    ).toThrow(ForbiddenException);
  });
  it('el supervisor consulta solo sus registros de su empresa', async () => {
    await service.listar(sesion);
    expect(prisma.capacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { empresaId: 'empresa-a', creadoPorId: 'creador' },
      }),
    );
  });
  it('el administrador consulta solo su empresa', async () => {
    await service.listar({ ...sesion, rol: 'ADMINISTRADOR_EMPRESA' });
    expect(prisma.capacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { empresaId: 'empresa-a' } }),
    );
  });
  it('HU-29: devuelve cada llamada de IA y totales de la capacitación', async () => {
    prisma.capacitacion.findFirst.mockResolvedValue({ id: 'curso-1', titulo: 'Inducción' });
    prisma.usoIaModelo.findMany.mockResolvedValue([
      {
        id: 'uso-1',
        generacionId: 'gen-1',
        propuestaId: null,
        proveedor: 'bedrock',
        modelo: 'sonnet',
        operacion: 'GENERAR_PAQUETE_CAPACITACION',
        tokensEntrada: 100,
        tokensSalida: 50,
        tokensCacheLectura: 40000,
        tokensCacheEscritura: 500,
        costoUsd: 0.123456,
        creadoEn: new Date('2026-12-29T20:00:00Z'),
      },
    ]);

    const admin = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
    await expect(service.consumoIa(admin, 'curso-1')).resolves.toMatchObject({
      capacitacion: { id: 'curso-1', titulo: 'Inducción' },
      generaciones: [
        expect.objectContaining({
          id: 'uso-1',
          generacionId: 'gen-1',
          tokensTotales: 40650,
          costoEstimadoUsd: 0.123456,
        }),
      ],
      totales: expect.objectContaining({
        llamadas: 1,
        tokensTotales: 40650,
        costoEstimadoUsd: 0.123456,
      }),
    });
    expect(prisma.usoIaModelo.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { empresaId: 'empresa-a', capacitacionId: 'curso-1' },
      }),
    );
  });
  it('el trabajador solo consulta capacitaciones publicadas asignadas a su puesto o directamente', async () => {
    await service.listar({ ...sesion, rol: 'TRABAJADOR' });
    expect(prisma.capacitacion.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        omit: { observacionesRevision: true, publicadaPorId: true, publicadaEn: true },
        where: {
          empresaId: 'empresa-a',
          estado: 'PUBLISHED',
          OR: [
            { asignacionesDirectas: { some: { empresaId: 'empresa-a', usuarioId: sesion.id } } },
            {
              asignaciones: {
                some: {
                  puesto: {
                    empresaId: 'empresa-a',
                    usuarios: { some: { id: sesion.id, empresaId: 'empresa-a' } },
                  },
                },
              },
            },
          ],
        },
      }),
    );
  });
  it('rechaza consultar capacitaciones para un trabajador sin empresa', () => {
    expect(() => service.listar({ ...sesion, rol: 'TRABAJADOR', empresaId: null })).toThrow(
      ForbiddenException,
    );
  });
});

describe('HU-53: preguntas por intento de la evaluación final', () => {
  const admin: UsuarioSesion = { ...sesion, id: 'admin', rol: 'ADMINISTRADOR_EMPRESA' };
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const service = new CapacitacionesService({
    capacitacion: { updateMany },
  } as unknown as PrismaService);
  beforeEach(() => jest.clearAllMocks());

  it('guarda la cantidad junto a la nota mínima y permite dejarla sin configurar', async () => {
    await expect(service.evaluar(admin, 'curso', 14, 10)).resolves.toEqual({
      notaMinima: 14,
      preguntasEvaluacion: 10,
    });
    expect(updateMany.mock.calls[0][0].data).toEqual({ notaMinima: 14, preguntasEvaluacion: 10 });
    await service.evaluar(admin, 'curso', 14, null);
    expect(updateMany.mock.calls[1][0].data).toEqual({ notaMinima: 14, preguntasEvaluacion: null });
  });

  it('sin enviar la cantidad, no la cambia', async () => {
    await service.evaluar(admin, 'curso', 12);
    expect(updateMany.mock.calls[0][0].data).toEqual({ notaMinima: 12 });
  });
});

describe('HU-54: intentos y espera entre intentos', () => {
  const admin: UsuarioSesion = { ...sesion, id: 'admin', rol: 'ADMINISTRADOR_EMPRESA' };
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const service = new CapacitacionesService({
    capacitacion: { updateMany },
  } as unknown as PrismaService);
  beforeEach(() => jest.clearAllMocks());

  it('guarda el número de intentos y las horas de espera con la evaluación', async () => {
    await expect(
      service.evaluar(admin, 'curso', 14, undefined, { intentos: 3, esperaIntentosHoras: 24 }),
    ).resolves.toEqual({ notaMinima: 14, intentos: 3, esperaIntentosHoras: 24 });
    expect(updateMany.mock.calls[0][0].data).toEqual({
      notaMinima: 14,
      intentos: 3,
      esperaIntentosHoras: 24,
    });
  });
});

describe('HU-12 (CA1) / DEF-167: editar datos de la ficha', () => {
  const admin: UsuarioSesion = { ...sesion, id: 'admin', rol: 'ADMINISTRADOR_EMPRESA' };
  const cambios = {
    titulo: 'Inducción SST',
    descripcion: 'Actualizada',
    categoria: 'Seguridad',
    duracionMinutos: 90,
  };
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const findFirst = jest.fn();
  const service = new CapacitacionesService({
    capacitacion: { updateMany, findFirst },
  } as unknown as PrismaService);
  beforeEach(() => jest.clearAllMocks());

  it('actualiza título, descripción, categoría y duración de una capacitación editable', async () => {
    updateMany.mockResolvedValueOnce({ count: 1 });
    await expect(service.editar(sesion, 'curso', cambios)).resolves.toEqual(cambios);
    expect(updateMany).toHaveBeenCalledWith({
      where: {
        id: 'curso',
        empresaId: 'empresa-a',
        creadoPorId: 'creador',
        estado: { in: ['DRAFT', 'OBSERVED'] },
      },
      data: cambios,
    });
  });

  it('el administrador edita cualquier capacitación de su empresa (sin filtrar por creador)', async () => {
    updateMany.mockResolvedValueOnce({ count: 1 });
    await service.editar(admin, 'curso', cambios);
    expect(updateMany.mock.calls[0][0].where).toEqual({
      id: 'curso',
      empresaId: 'empresa-a',
      estado: { in: ['DRAFT', 'OBSERVED'] },
    });
  });

  it('DEF-167: guarda un solo campo sin exigir el resto de la ficha', async () => {
    updateMany.mockResolvedValueOnce({ count: 1 });
    await expect(service.editar(sesion, 'curso', { titulo: 'Solo el título' })).resolves.toEqual({
      titulo: 'Solo el título',
    });
    expect(updateMany.mock.calls[0][0].data).toEqual({ titulo: 'Solo el título' });
  });

  it('DEF-167: rechaza un cuerpo sin ningún campo', async () => {
    await expect(service.editar(sesion, 'curso', {})).rejects.toMatchObject({ status: 400 });
    expect(updateMany).not.toHaveBeenCalled();
  });

  it('404 si la capacitación no existe o no es del supervisor', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    findFirst.mockResolvedValueOnce(null);
    await expect(service.editar(sesion, 'ajeno', cambios)).rejects.toMatchObject({ status: 404 });
  });

  it('409 si la capacitación ya no es editable (p. ej. publicada)', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    findFirst.mockResolvedValueOnce({ id: 'curso' });
    await expect(service.editar(sesion, 'curso', cambios)).rejects.toMatchObject({ status: 409 });
  });
});

describe('HU-12 / DEF-196: un dato nulo se rechaza con HTTP 400, no con 500', () => {
  const validar = (dto: unknown, metatype: unknown) =>
    crearValidationPipe().transform(dto, {
      type: 'body',
      metatype: metatype as new () => unknown,
    });

  it.each(['titulo', 'descripcion', 'categoria', 'duracionMinutos'])(
    'rechaza %s en nulo diciendo qué corregir',
    async (campo) => {
      await expect(validar({ [campo]: null }, EditarDatosDto)).rejects.toMatchObject({
        status: 400,
      });
    },
  );

  it('sigue aceptando la ficha completa y los campos sueltos (DEF-167)', async () => {
    await expect(
      validar(
        {
          titulo: 'Inducción SST',
          descripcion: 'Actualizada',
          categoria: 'Seguridad',
          duracionMinutos: 90,
        },
        EditarDatosDto,
      ),
    ).resolves.toMatchObject({ titulo: 'Inducción SST', duracionMinutos: 90 });
    await expect(validar({ categoria: 'Seguridad' }, EditarDatosDto)).resolves.toEqual({
      categoria: 'Seguridad',
    });
  });

  it.each(['intentos', 'esperaIntentosHoras'])(
    'la evaluación también rechaza %s en nulo',
    async (campo) => {
      await expect(validar({ notaMinima: 14, [campo]: null }, EvaluarDto)).rejects.toMatchObject({
        status: 400,
      });
    },
  );

  it('la evaluación conserva los nulos que la columna sí admite', async () => {
    await expect(
      validar({ notaMinima: 14, preguntasEvaluacion: null, tiempoExamenMinutos: null }, EvaluarDto),
    ).resolves.toEqual({ notaMinima: 14, preguntasEvaluacion: null, tiempoExamenMinutos: null });
  });
});

describe('HU-12 (CA2) / DEF-197: el administrador configura la evaluación en revisión', () => {
  const admin: UsuarioSesion = { ...sesion, id: 'admin', rol: 'ADMINISTRADOR_EMPRESA' };
  const updateMany = jest.fn().mockResolvedValue({ count: 1 });
  const findFirst = jest.fn();
  const service = new CapacitacionesService({
    capacitacion: { updateMany, findFirst },
  } as unknown as PrismaService);
  beforeEach(() => jest.clearAllMocks());

  it('acepta el curso que el supervisor le envió (IN_REVIEW), sin tener que devolverlo', async () => {
    await service.evaluar(admin, 'curso', 14, 10);
    expect(updateMany.mock.calls[0][0].where.estado).toEqual({
      in: ['DRAFT', 'OBSERVED', 'IN_REVIEW'],
    });
  });

  it('409 solo cuando el estado no admite cambios (p. ej. publicada)', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    findFirst.mockResolvedValueOnce({ id: 'curso' });
    await expect(service.evaluar(admin, 'curso', 14, 10)).rejects.toMatchObject({ status: 409 });
  });

  it('404 si la capacitación no es de su empresa', async () => {
    updateMany.mockResolvedValueOnce({ count: 0 });
    findFirst.mockResolvedValueOnce(null);
    await expect(service.evaluar(admin, 'ajeno', 14, 10)).rejects.toMatchObject({ status: 404 });
  });

  it('no abre la evaluación a otros roles', async () => {
    await expect(service.evaluar(sesion, 'curso', 14, 10)).rejects.toThrow(ForbiddenException);
    expect(updateMany).not.toHaveBeenCalled();
  });
});
