import type { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import {
  CierreCursoService,
  MSJ_PREGUNTAS_VIDEO_PENDIENTES,
  MSJ_VIDEOS_PENDIENTES,
  notaSobreVeinte,
} from './cierre-curso.service';

test('resume las evaluaciones de la empresa y pagina los resultados registrados', async () => {
  const finalizacion = new Date('2026-12-11T18:00:00.000Z');
  const agregado = jest
    .fn()
    .mockResolvedValue({ _count: { _all: 31, aprobadoEn: 20 }, _avg: { mejorNota: 14.5 } });
  const findMany = jest.fn().mockResolvedValue([
    {
      usuario: { id: 'qa', nombres: 'QA', apellidos: 'Demo', usuario: 'qa' },
      mejorNota: 16,
      intentosUsados: 1,
      completadoEn: finalizacion,
      aprobadoEn: finalizacion,
    },
  ]);
  const tx = {
    capacitacion: { findFirst: jest.fn().mockResolvedValue({ notaMinima: 11 }) },
    avanceCapacitacion: { aggregate: agregado, findMany },
  };
  const servicio = new CierreCursoService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const admin = {
    id: 'admin',
    usuario: 'admin',
    rol: 'ADMINISTRADOR_EMPRESA' as const,
    empresaId: 'empresa',
    email: null,
  };
  await expect(servicio.resultados(admin, 'curso', 3, 'otra')).resolves.toEqual({
    total: 31,
    aprobados: 20,
    promedio: 14.5,
    notaMinima: 11,
    pagina: 2,
    paginas: 2,
    trabajadores: [
      {
        id: 'qa',
        nombres: 'QA',
        apellidos: 'Demo',
        usuario: 'qa',
        mejorNota: 16,
        intentosUsados: 1,
        completadoEn: finalizacion.toISOString(),
        aprobado: true,
      },
    ],
  });
  expect(tx.capacitacion.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        id: 'curso',
        empresaId: 'empresa',
        OR: [{ estado: 'PUBLISHED' }, { publicadaEn: { not: null } }],
      },
    }),
  );
  expect(findMany).toHaveBeenCalledWith(
    expect.objectContaining({
      skip: 30,
      take: 30,
      where: expect.objectContaining({
        usuario: { empresaId: 'empresa', rol: 'TRABAJADOR' },
      }),
    }),
  );
});

test('reparte veinte puntos en céntimos sin perder el residuo al subdividir', () => {
  expect(notaSobreVeinte([[true], [true], [true]])).toBe(20);
  expect(notaSobreVeinte([[true], [false], [true]])).toBe(13.33);
  expect(notaSobreVeinte([[true], [true, true, true]])).toBe(20);
  expect(notaSobreVeinte([[false], [true, false, false]])).toBe(3.34);
  expect(notaSobreVeinte(Array(17).fill([true]))).toBe(20);
  expect(notaSobreVeinte([[false], [false], [false]])).toBe(0);
});

test('solo devuelve el nombre, curso, fecha y estado en la consulta pública', async () => {
  const datos = { nombre: 'Trabajador Demo', curso: 'Bloqueo', fecha: '2026-12-11T16:00:00Z' };
  const findUnique = jest.fn().mockResolvedValue({
    certificadoDatos: { ...datos, nota: 20, dni: 'privado' },
    aprobadoEn: null,
  });
  const db = {
    withTenantContext: (_empresa: null, _plataforma: boolean, action: () => unknown) => action(),
    avanceCapacitacion: { findUnique },
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  await expect(servicio.verificar('3fe3b588-9ca6-4b09-a379-876fc103eab8')).resolves.toEqual({
    ...datos,
    estado: 'Vigente',
  });
  findUnique.mockResolvedValue(null);
  await expect(servicio.verificar('3fe3b588-9ca6-4b09-a379-876fc103eab8')).rejects.toThrow(
    'Certificado no encontrado',
  );
});

test('el reintento conserva el límite usado y la reactivación restaura el cupo sin borrar el certificado', async () => {
  const anterior = {
    intentosUsados: 1,
    mejorNota: 10,
    completadoEn: new Date(),
    certificadoCodigo: 'emitido',
  };
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    capacitacion: { findFirst: jest.fn().mockResolvedValue({ intentos: 2, notaMinima: 14 }) },
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(anterior), upsert: jest.fn() },
    avanceCapsula: { deleteMany: jest.fn() },
  };
  const servicio = new CierreCursoService({
    $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService);
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  await servicio.reintentar(trabajador, 'curso');
  expect(tx.avanceCapacitacion.upsert.mock.calls[0][0].update).toEqual({
    reiniciadoEn: expect.any(Date),
    iniciadoEn: expect.any(Date),
    completadoEn: null,
    firmaCierre: null,
    capsulasCompletadas: 0,
    // HU-47: el intento nuevo no retoma el punto del anterior.
    puntoGuardado: Prisma.DbNull,
    puntoGuardadoEn: null,
  });
  // HU-45: el intento nuevo pide volver a ver los videos completos.
  expect(tx.avanceCapsula.deleteMany).toHaveBeenCalledWith({
    where: { usuarioId: 'trabajador', capacitacionId: 'curso' },
  });
  tx.avanceCapacitacion.findUnique.mockResolvedValue({ ...anterior, intentosUsados: 2 });
  await expect(servicio.reintentar(trabajador, 'curso')).rejects.toThrow('otro intento');
  await servicio.reactivar(
    { ...trabajador, rol: 'ADMINISTRADOR_EMPRESA' },
    'curso',
    trabajador.id,
    'ajena',
  );
  expect(tx.usuario.findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ empresaId: 'empresa' }),
    }),
  );
  expect(tx.avanceCapacitacion.upsert.mock.calls[1][0].update).toEqual({
    reiniciadoEn: expect.any(Date),
    iniciadoEn: null,
    completadoEn: null,
    firmaCierre: null,
    capsulasCompletadas: 0,
    puntoGuardado: Prisma.DbNull,
    puntoGuardadoEn: null,
    intentosUsados: 0,
    mejorNota: null,
    aprobadoEn: null,
  });
});

test('entrega la nota emitida y las firmas solo desde el documento autorizado', async () => {
  const fecha = '2026-12-11T18:00:00.000Z';
  const datos = {
    nombre: 'Trabajador Demo',
    curso: 'Bloqueo',
    fecha,
    nota: 16.75,
    firmas: [{ nombre: 'Firmante Demo', cargo: 'Responsable' }],
  };
  const findFirst = jest.fn().mockResolvedValue({
    certificadoDatos: datos,
    mejorNota: 20,
    aprobadoEn: new Date(),
  });
  const db = { avanceCapacitacion: { findFirst } } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const trabajador = {
    id: 'titular',
    usuario: 'qa',
    email: null,
    empresaId: 'empresa',
    rol: 'TRABAJADOR' as const,
  };
  const codigo = '3fe3b588-9ca6-4b09-a379-876fc103eab8';
  await expect(servicio.documento(trabajador, codigo)).resolves.toEqual(datos);
  expect(findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        certificadoCodigo: codigo,
        capacitacion: { empresaId: 'empresa' },
        usuarioId: 'titular',
      },
    }),
  );
  const admin = { ...trabajador, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await servicio.documento(admin, codigo);
  expect(findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { certificadoCodigo: codigo, capacitacion: { empresaId: 'empresa' } },
    }),
  );
  findFirst.mockResolvedValue(null);
  await expect(servicio.documento({ ...trabajador, id: 'otro' }, codigo)).rejects.toThrow(
    'no encontrado',
  );
  await expect(servicio.documento({ ...trabajador, rol: 'SUPERVISOR' }, codigo)).rejects.toThrow();
});

test('HU-45 CA2: un video solo cuenta si el servidor validó que se vio completo', async () => {
  const VIDEO = '6f1c2a3b-4d5e-4f60-8a71-829304a5b6c7';
  const avancesVideo = jest.fn().mockResolvedValue([]);
  const upsert = jest.fn();
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    capacitacion: {
      findFirst: jest.fn().mockResolvedValue({
        titulo: 'Uso de EPP',
        versionCapsulas: 1,
        versionPreguntas: 1,
        notaMinima: 11,
        intentos: 3,
        capsulas: [{ id: VIDEO, tipo: 'VIDEO', contenido: {} }],
        preguntas: [],
      }),
    },
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(null), upsert },
    avanceCapsula: { findMany: avancesVideo },
    pregunta: { findMany: jest.fn().mockResolvedValue([]) },
    eventoAprendizaje: { findMany: jest.fn().mockResolvedValue([]) },
    usuario: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ nombres: 'Juan', apellidos: 'Pérez' }),
    },
  };
  const db = {
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  // Manipulación: el video viene en «secciones» sin que el servidor validara el avance.
  const cuerpo = { version: '1:1', secciones: [VIDEO], respuestas: {} };
  await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).rejects.toThrow(
    MSJ_VIDEOS_PENDIENTES,
  );
  expect(upsert).not.toHaveBeenCalled();
  expect(avancesVideo).toHaveBeenCalledWith({
    where: {
      usuarioId: 'trabajador',
      capacitacionId: 'curso',
      capsulaId: { in: [VIDEO] },
      completadaEn: { not: null },
    },
    select: { capsulaId: true },
  });

  avancesVideo.mockResolvedValue([{ capsulaId: VIDEO }]);
  await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toEqual(
    expect.objectContaining({ aprobada: true }),
  );
  expect(upsert).toHaveBeenCalled();
});

test('HU-46 D1: las preguntas del video se califican con el primer intento registrado en el servidor', async () => {
  const VIDEO = '6f1c2a3b-4d5e-4f60-8a71-829304a5b6c7';
  const PREGUNTA = '7a2b3c4d-5e6f-4a70-8b81-92a3b4c5d6e7';
  const eventos = jest.fn().mockResolvedValue([]);
  const upsert = jest.fn();
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    capacitacion: {
      findFirst: jest.fn().mockResolvedValue({
        titulo: 'Uso de EPP',
        versionCapsulas: 1,
        versionPreguntas: 1,
        notaMinima: 11,
        intentos: 3,
        capsulas: [{ id: VIDEO, tipo: 'VIDEO', contenido: {} }],
        preguntas: [
          {
            id: PREGUNTA,
            capsulaId: VIDEO,
            tipo: 'OPCION_UNICA',
            opciones: [
              { id: 'a', texto: 'Casco', correcta: true },
              { id: 'b', texto: 'Gorra', correcta: false },
            ],
          },
        ],
      }),
    },
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(null), upsert },
    avanceCapsula: { findMany: jest.fn().mockResolvedValue([{ capsulaId: VIDEO }]) },
    pregunta: { findMany: jest.fn().mockResolvedValue([{ id: PREGUNTA, capsulaId: VIDEO }]) },
    eventoAprendizaje: { findMany: eventos },
    usuario: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({ nombres: 'Juan', apellidos: 'Pérez' }),
    },
  };
  const db = {
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  // El navegador manda la correcta, pero eso no cuenta: manda el servidor.
  const cuerpo = { version: '1:1', secciones: [VIDEO], respuestas: { [PREGUNTA]: ['a'] } };

  // Sin respuesta correcta registrada: el video tiene preguntas pendientes.
  await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).rejects.toThrow(
    MSJ_PREGUNTAS_VIDEO_PENDIENTES,
  );
  expect(upsert).not.toHaveBeenCalled();

  // Falló al primer intento y acertó al reintentar: cuenta el primero (0/20).
  eventos.mockResolvedValue([
    { preguntaId: PREGUNTA, opcionesElegidas: ['b'] },
    { preguntaId: PREGUNTA, opcionesElegidas: ['a'] },
  ]);
  await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toEqual(
    expect.objectContaining({ nota: 0, aprobada: false }),
  );
  expect(eventos).toHaveBeenCalledWith({
    where: {
      usuarioId: 'trabajador',
      capacitacionId: 'curso',
      tipo: 'RESPUESTA_PREGUNTA_VIDEO',
      preguntaId: { in: [PREGUNTA] },
    },
    orderBy: [{ ocurridoEn: 'asc' }, { numeroIntento: 'asc' }],
    select: { preguntaId: true, opcionesElegidas: true },
  });

  // Acertó al primer intento: 20/20.
  upsert.mockClear();
  eventos.mockResolvedValue([{ preguntaId: PREGUNTA, opcionesElegidas: ['a'] }]);
  await expect(
    servicio.finalizar(trabajador, 'curso', { ...cuerpo, respuestas: {} }),
  ).resolves.toEqual(expect.objectContaining({ nota: 20, aprobada: true }));
});

test('HU-46 D1: en un intento nuevo solo cuentan los eventos desde que empezó', async () => {
  const VIDEO = '6f1c2a3b-4d5e-4f60-8a71-829304a5b6c7';
  const PREGUNTA = '7a2b3c4d-5e6f-4a70-8b81-92a3b4c5d6e7';
  const reiniciadoEn = new Date('2026-12-14T10:00:00Z');
  const eventos = jest.fn().mockResolvedValue([]);
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    capacitacion: {
      findFirst: jest.fn().mockResolvedValue({
        titulo: 'Uso de EPP',
        versionCapsulas: 1,
        versionPreguntas: 1,
        notaMinima: 11,
        intentos: 3,
        capsulas: [{ id: VIDEO, tipo: 'VIDEO', contenido: {} }],
        preguntas: [
          {
            id: PREGUNTA,
            capsulaId: VIDEO,
            tipo: 'VERDADERO_FALSO',
            opciones: [
              { id: 'v', texto: 'Verdadero', correcta: true },
              { id: 'f', texto: 'Falso', correcta: false },
            ],
          },
        ],
      }),
    },
    avanceCapacitacion: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ reiniciadoEn, intentosUsados: 1, mejorNota: 0, completadoEn: null }),
      upsert: jest.fn(),
    },
    avanceCapsula: { findMany: jest.fn().mockResolvedValue([{ capsulaId: VIDEO }]) },
    pregunta: { findMany: jest.fn().mockResolvedValue([{ id: PREGUNTA, capsulaId: VIDEO }]) },
    eventoAprendizaje: { findMany: eventos },
    usuario: { findUniqueOrThrow: jest.fn() },
  };
  const db = {
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  await expect(
    servicio.finalizar(trabajador, 'curso', {
      version: '1:1',
      intento: reiniciadoEn.toISOString(),
      secciones: [VIDEO],
      respuestas: {},
    }),
  ).rejects.toThrow(MSJ_PREGUNTAS_VIDEO_PENDIENTES);
  expect(eventos.mock.calls[0][0].where.ocurridoEn).toEqual({ gte: reiniciadoEn });
});
