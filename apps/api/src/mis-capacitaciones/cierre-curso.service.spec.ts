import { recalcularNotaDesdeEvento } from './nota-eventos';
import { versionConsentimiento } from '../auth/consentimiento-biometrico';
import type { UsuarioSesion } from '../auth/decoradores';

import type { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '../generated/prisma/client';
import {
  CierreCursoService,
  MSJ_EXAMEN_PENDIENTE,
  MSJ_PREGUNTAS_VIDEO_PENDIENTES,
  MSJ_VIDEOS_PENDIENTES,
  notaSobreVeinte,
} from './cierre-curso.service';

const imagenFirma = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAIAAAABCAIAAAB7QOjdAAAACXBIWXMAAAPoAAAD6AG1e1JrAAAAD0lEQVR4nGP4//8/AwMDAA74Av7Ji4P1AAAAAElFTkSuQmCC',
  'base64',
);
const imagenUrl = `data:image/png;base64,${imagenFirma.toString('base64')}`;

const envioAprobado = {
  enviadoEn: new Date('2026-12-15T12:00:00Z'),
  versionDatos: 'actual',
  consentimiento: { usuario: { versionDatosIdentidad: 'actual' } },
};
const datosVerificados = {
  estado: 'APROBADA',
  nombreVerificado: 'Ana María Núñez Pérez',
  tipoDocumentoVerificado: 'DNI',
  numeroDocumentoVerificado: '45678912',
};
const verificacionIdentidad = () => ({
  findUnique: jest.fn().mockResolvedValue(datosVerificados),
});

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
        certificadoRetenido: true,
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
  const findUnique = jest.fn().mockResolvedValue({
    nombreCompleto: 'Trabajador Demo',
    capacitacionTitulo: 'Bloqueo',
    aprobadoEn: new Date('2026-12-11T16:00:00.000Z'),
  });
  const db = {
    withTenantContext: (_empresa: null, _plataforma: boolean, action: () => unknown) => action(),
    certificado: { findUnique },
    certificadoAnterior: { findUnique: jest.fn().mockResolvedValue(null) },
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  await expect(servicio.verificar('3fe3b588-9ca6-4b09-a379-876fc103eab8')).resolves.toEqual({
    nombre: 'Trabajador Demo',
    curso: 'Bloqueo',
    fecha: '2026-12-11T16:00:00.000Z',
    estado: 'Vigente',
  });
  // La consulta pública nunca pide el documento ni la nota.
  expect(findUnique.mock.calls[0][0].select).toEqual({
    nombreCompleto: true,
    capacitacionTitulo: true,
    aprobadoEn: true,
    reemplazadoPor: { select: { codigo: true } },
    // HU-77: solo para saber si venció.
    recertificacion: { select: { id: true } },
    avance: { select: { aprobadoEn: true } },
    capacitacion: { select: { vigenciaMeses: true } },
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
    // HU-53: el intento nuevo sortea su propia evaluación final.
    examen: Prisma.DbNull,
    examenVenceEn: null,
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
    examenVenceEn: null,
    reiniciadoEn: expect.any(Date),
    iniciadoEn: null,
    completadoEn: null,
    firmaCierre: null,
    capsulasCompletadas: 0,
    puntoGuardado: Prisma.DbNull,
    puntoGuardadoEn: null,
    examen: Prisma.DbNull,
    intentosUsados: 0,
    mejorNota: null,
    aprobadoEn: null,
  });
});

test('entrega la copia emitida con documento, nota y firmas solo al titular o su empresa', async () => {
  const firmas = [{ nombre: 'Firmante Demo', cargo: 'Responsable' }];
  const findFirst = jest.fn().mockResolvedValue({
    nombreCompleto: 'Trabajador Demo',
    tipoDocumento: 'DNI',
    numeroDocumento: '45678912',
    capacitacionTitulo: 'Bloqueo',
    nota: 16.75,
    aprobadoEn: new Date('2026-12-11T18:00:00.000Z'),
    empresaRazonSocial: 'Empresa Demo SAC',
    firmas,
  });
  const db = {
    certificado: { findFirst },
    certificadoAnterior: { findFirst: jest.fn().mockResolvedValue(null) },
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const trabajador = {
    id: 'titular',
    usuario: 'qa',
    email: null,
    empresaId: 'empresa',
    rol: 'TRABAJADOR' as const,
  };
  const codigo = '3fe3b588-9ca6-4b09-a379-876fc103eab8';
  await expect(servicio.documento(trabajador, codigo)).resolves.toEqual({
    nombre: 'Trabajador Demo',
    tipoDocumento: 'DNI',
    numeroDocumento: '45678912',
    curso: 'Bloqueo',
    fecha: '2026-12-11T18:00:00.000Z',
    nota: 16.75,
    empresa: 'Empresa Demo SAC',
    firmas,
  });
  expect(findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { codigo, empresaId: 'empresa', usuarioId: 'titular' },
    }),
  );
  const admin = { ...trabajador, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await servicio.documento(admin, codigo);
  expect(findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({ where: { codigo, empresaId: 'empresa' } }),
  );
  findFirst.mockResolvedValue(null);
  await expect(servicio.documento({ ...trabajador, id: 'otro' }, codigo)).rejects.toThrow(
    'no encontrado',
  );
  await expect(servicio.documento({ ...trabajador, rol: 'SUPERVISOR' }, codigo)).rejects.toThrow();
});

describe('finalizar y el certificado', () => {
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  const capsula = '0b7a3f2e-5c1d-4e8f-9a6b-1c2d3e4f5a6b';
  const intento = '2026-12-14T15:00:00.000Z';
  const cuerpo = { version: '3:4', intento, secciones: [capsula], respuestas: {} };
  const avanceCompleto = {
    reiniciadoEn: new Date(intento),
    intentosUsados: 0,
    puntoGuardado: {
      version: cuerpo.version,
      intento,
      completadas: [capsula],
      respuestas: {},
      posiciones: {},
    },
  };

  function preparar(anterior: Record<string, unknown> | null, notaMinima = 11, verificada = true) {
    const tx = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
      capacitacion: {
        findFirst: jest.fn().mockResolvedValue({
          titulo: 'Bloqueo y etiquetado',
          versionCapsulas: 3,
          versionPreguntas: 4,
          redondeoNota: 'DOS_DECIMALES',
          notaMinima,
          intentos: 2,
          capsulas: [{ id: capsula, tipo: 'DIAPOSITIVAS', contenido: {} }],
          preguntas: [],
        }),
      },
      avanceCapacitacion: {
        findUnique: jest.fn().mockResolvedValue(anterior),
        upsert: jest.fn(),
        update: jest.fn(),
      },
      eventoAprendizaje: { create: jest.fn() },
      intentoJuego: { findMany: jest.fn().mockResolvedValue([]) },
      envioIdentidad: {
        findFirst: jest.fn().mockResolvedValue(verificada ? envioAprobado : null),
      },
      verificacionIdentidad: verificacionIdentidad(),
      firmaCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },
      usuario: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          nombres: 'Ana María',
          apellidos: 'Núñez Pérez',
          tipoDocumento: 'DNI',
          numeroDocumento: '45678912',
          empresa: {
            id: 'empresa',
            razonSocial: 'Empresa Demo SAC',
            logoUrl: '/logo.png',
            colorPrimario: '#0f766e',
            colorAcento: null,
            firmantesCertificado: [
              {
                firma: { nombre: 'Firmante Uno', cargo: 'Gerente SSOMA', imagen: imagenFirma },
              },
              { firma: { nombre: 'Firmante Dos', cargo: '', imagen: null } },
            ],
          },
        }),
      },
      certificado: { create: jest.fn().mockResolvedValue({ codigo: 'nuevo-codigo' }) },
      notificacion: { create: jest.fn() },
    };
    const db = {
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
      usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
      historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    } as unknown as PrismaService;
    return { tx, servicio: new CierreCursoService(db) };
  }

  test('DEF-5004: declarar diapositivas en el cierre sin avance guardado no permite aprobar', async () => {
    const { tx, servicio } = preparar({ reiniciadoEn: new Date(intento), intentosUsados: 0 });
    await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).rejects.toMatchObject({
      status: 409,
    });
    expect(tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();
    expect(tx.certificado.create).not.toHaveBeenCalled();
  });

  test('al aprobar emite el certificado con la copia de los datos verificados', async () => {
    const { tx, servicio } = preparar(avanceCompleto);
    await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toEqual({
      nota: 20,
      aprobada: true,
      codigo: 'nuevo-codigo',
    });
    expect(tx.envioIdentidad.findFirst).toHaveBeenCalledWith({
      where: {
        empresaId: 'empresa',
        usuarioId: 'trabajador',
        version: versionConsentimiento,
        estado: 'APROBADA',
      },
      select: expect.objectContaining({ versionDatos: true }),
    });
    const { data } = tx.certificado.create.mock.calls[0][0];
    expect(data).toEqual({
      codigo: expect.stringMatching(/^[0-9a-f-]{36}$/),
      empresaId: 'empresa',
      usuarioId: 'trabajador',
      capacitacionId: 'curso',
      nombreCompleto: 'Ana María Núñez Pérez',
      tipoDocumento: 'DNI',
      numeroDocumento: '45678912',
      capacitacionTitulo: 'Bloqueo y etiquetado',
      nota: 20,
      aprobadoEn: expect.any(Date),
      empresaRazonSocial: 'Empresa Demo SAC',
      empresaLogoUrl: '/logo.png',
      empresaColorPrimario: '#0f766e',
      empresaColorAcento: null,
      firmas: [{ nombre: 'Firmante Uno', cargo: 'Gerente SSOMA', imagenUrl }],
      plantillaVersion: 1,
    });
    const { update } = tx.avanceCapacitacion.upsert.mock.calls[0][0];
    expect(update.certificadoCodigo).toBe('nuevo-codigo');
    expect(update).not.toHaveProperty('certificadoDatos');
  });

  test('si desaprueba no emite certificado', async () => {
    const { tx, servicio } = preparar(avanceCompleto, 21);
    await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toMatchObject({
      aprobada: false,
      codigo: null,
    });
    expect(tx.certificado.create).not.toHaveBeenCalled();
    expect(tx.avanceCapacitacion.upsert.mock.calls[0][0].update).not.toHaveProperty(
      'certificadoCodigo',
    );
  });

  test('DEF-133: retiene el certificado si los datos cambiaron después de la aprobación', async () => {
    const { tx, servicio } = preparar(avanceCompleto);
    tx.envioIdentidad.findFirst.mockResolvedValue({
      ...envioAprobado,
      consentimiento: { usuario: { versionDatosIdentidad: 'modificada' } },
    });
    await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toMatchObject({
      nota: 20,
      aprobada: true,
      certificadoRetenido: true,
      codigo: null,
    });
    expect(tx.certificado.create).not.toHaveBeenCalled();
  });

  test('si ya tenía certificado (reactivado) lo conserva y no emite otro', async () => {
    const { tx, servicio } = preparar({
      ...avanceCompleto,
      certificadoCodigo: 'emitido',
      aprobadoEn: null,
    });
    await expect(servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toMatchObject({
      aprobada: true,
      codigo: 'emitido',
    });
    expect(tx.certificado.create).not.toHaveBeenCalled();
    expect(tx.avanceCapacitacion.upsert.mock.calls[0][0].update).not.toHaveProperty(
      'certificadoCodigo',
    );
  });

  test.each(['empresa-a', 'empresa-b'])(
    'HU-62 CA1 (%s): si aprueba sin identidad verificada retiene el certificado en cualquier empresa',
    async (empresaId) => {
      const { tx, servicio } = preparar(avanceCompleto, 11, false);
      await expect(
        servicio.finalizar({ ...trabajador, empresaId }, 'curso', cuerpo),
      ).resolves.toEqual({
        nota: 20,
        aprobada: true,
        codigo: null,
        certificadoRetenido: true,
      });
      expect(tx.envioIdentidad.findFirst).toHaveBeenCalledWith({
        where: {
          empresaId,
          usuarioId: 'trabajador',
          version: versionConsentimiento,
          estado: 'APROBADA',
        },
        select: expect.objectContaining({ versionDatos: true }),
      });
      expect(tx.certificado.create).not.toHaveBeenCalled();
      const { update } = tx.avanceCapacitacion.upsert.mock.calls[0][0];
      expect(update).toMatchObject({
        mejorNota: 20,
        aprobadoEn: expect.any(Date),
      });
      expect(update).not.toHaveProperty('certificadoCodigo');
    },
  );

  test('HU-62 CA1: reintentar finalizar con curso aprobado y certificado retenido es idempotente y emite si ya se verificó', async () => {
    const aprobadoEn = new Date('2026-12-14T16:00:00.000Z');
    const anterior = {
      reiniciadoEn: new Date(intento),
      intentosUsados: 1,
      mejorNota: 18,
      completadoEn: aprobadoEn,
      aprobadoEn,
      certificadoCodigo: null,
      firmaCierre: 'firma-previa',
    };
    const retenido = preparar(anterior, 11, false);
    await expect(retenido.servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toEqual({
      nota: 18,
      aprobada: true,
      codigo: null,
      certificadoRetenido: true,
    });
    expect(retenido.tx.certificado.create).not.toHaveBeenCalled();
    expect(retenido.tx.avanceCapacitacion.upsert).not.toHaveBeenCalled();

    const verificado = preparar(anterior, 11, true);
    await expect(verificado.servicio.finalizar(trabajador, 'curso', cuerpo)).resolves.toEqual({
      nota: 18,
      aprobada: true,
      codigo: 'nuevo-codigo',
    });
    expect(verificado.tx.certificado.create).toHaveBeenCalledTimes(1);
    expect(verificado.tx.avanceCapacitacion.update).toHaveBeenCalledWith({
      where: { usuarioId_capacitacionId: { usuarioId: 'trabajador', capacitacionId: 'curso' } },
      data: { certificadoCodigo: 'nuevo-codigo' },
    });
  });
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
        redondeoNota: 'DOS_DECIMALES',
        notaMinima: 11,
        intentos: 3,
        capsulas: [{ id: VIDEO, tipo: 'VIDEO', contenido: {} }],
        preguntas: [],
      }),
    },
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(null), upsert },
    avanceCapsula: { findMany: avancesVideo },
    envioIdentidad: { findFirst: jest.fn().mockResolvedValue(envioAprobado) },
    verificacionIdentidad: verificacionIdentidad(),
    pregunta: { findMany: jest.fn().mockResolvedValue([]) },
    eventoAprendizaje: { create: jest.fn(), findMany: jest.fn().mockResolvedValue([]) },
    firmaCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },

    usuario: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        nombres: 'Juan',
        apellidos: 'Pérez',
        tipoDocumento: 'DNI',
        numeroDocumento: '45678912',
        empresa: {
          id: 'empresa',
          razonSocial: 'Empresa Demo SAC',
          logoUrl: null,
          colorPrimario: null,
          colorAcento: null,
          firmantesCertificado: [],
        },
      }),
    },
    // HU-57: al aprobar se emite el certificado.
    certificado: { create: jest.fn().mockResolvedValue({ codigo: 'nuevo-codigo' }) },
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
        redondeoNota: 'DOS_DECIMALES',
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
    eventoAprendizaje: { create: jest.fn(), findMany: eventos },
    envioIdentidad: { findFirst: jest.fn().mockResolvedValue(envioAprobado) },
    verificacionIdentidad: verificacionIdentidad(),
    firmaCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },

    usuario: {
      findUniqueOrThrow: jest.fn().mockResolvedValue({
        nombres: 'Juan',
        apellidos: 'Pérez',
        tipoDocumento: 'DNI',
        numeroDocumento: '45678912',
        empresa: {
          id: 'empresa',
          razonSocial: 'Empresa Demo SAC',
          logoUrl: null,
          colorPrimario: null,
          colorAcento: null,
          firmantesCertificado: [],
        },
      }),
    },
    // HU-57: al aprobar se emite el certificado.
    certificado: { create: jest.fn().mockResolvedValue({ codigo: 'nuevo-codigo' }) },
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

  const cierre = tx.eventoAprendizaje.create.mock.calls[0][0].data;
  expect(cierre).toMatchObject({
    tipo: 'CURSO_CALIFICADO',
    datos: {
      aportes: [{ preguntaId: PREGUNTA, opcionesElegidas: ['b'], aciertos: [false] }],
    },
  });
  expect(recalcularNotaDesdeEvento(cierre.datos)).toBe(0);

  // Acertó al primer intento: 20/20.
  upsert.mockClear();
  eventos.mockResolvedValue([{ preguntaId: PREGUNTA, opcionesElegidas: ['a'] }]);
  await expect(
    servicio.finalizar(trabajador, 'curso', { ...cuerpo, respuestas: {} }),
  ).resolves.toEqual(expect.objectContaining({ nota: 20, aprobada: true }));
  const aprobado = tx.eventoAprendizaje.create.mock.calls.at(-1)![0].data;
  expect(aprobado.datos.aprobacionHistorica).toMatchObject({
    nota: 20,
    version: '1:1',
    aprobadoEn: expect.any(String),
    completadoEn: expect.any(String),
    intentosUsados: expect.any(Number),
  });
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
        redondeoNota: 'DOS_DECIMALES',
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
    eventoAprendizaje: { create: jest.fn(), findMany: eventos },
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

describe('HU-52: la nota usa los pesos de cada actividad', () => {
  const VIDEO = '6f1c2a3b-4d5e-4f60-8a71-829304a5b6c7';
  const DEL_VIDEO = '7a2b3c4d-5e6f-4a70-8b81-92a3b4c5d6e7';
  const SUELTA_1 = '8b3c4d5e-6f70-4b81-8c92-a3b4c5d6e7f8';
  const SUELTA_2 = '9c4d5e6f-7081-4c92-8da3-b4c5d6e7f809';
  const opciones = [
    { id: 'a', texto: 'Casco', correcta: true },
    { id: 'b', texto: 'Gorra', correcta: false },
  ];
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  // Falla la pregunta del video y acierta las dos de la evaluación final.
  const cuerpo = {
    version: '1:1',
    secciones: [VIDEO],
    respuestas: { [SUELTA_1]: ['a'], [SUELTA_2]: ['a'] },
  };

  function finalizar(curso: Record<string, unknown>) {
    const tx = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
      capacitacion: {
        findFirst: jest.fn().mockResolvedValue({
          titulo: 'Uso de EPP',
          versionCapsulas: 1,
          versionPreguntas: 1,
          redondeoNota: 'DOS_DECIMALES',
          notaMinima: 11,
          intentos: 3,
          capsulas: [{ id: VIDEO, tipo: 'VIDEO', contenido: {} }],
          preguntas: [
            { id: DEL_VIDEO, capsulaId: VIDEO, tipo: 'OPCION_UNICA', opciones },
            { id: SUELTA_1, capsulaId: null, tipo: 'OPCION_UNICA', opciones },
            { id: SUELTA_2, capsulaId: null, tipo: 'OPCION_UNICA', opciones },
          ],
          ...curso,
        }),
      },
      avanceCapacitacion: {
        // HU-53: las dos sueltas salieron en la evaluación final sorteada.
        findUnique: jest.fn().mockResolvedValue({
          examen: {
            intento: null,
            version: 1,
            preguntas: [
              { id: SUELTA_1, opciones: ['a', 'b'] },
              { id: SUELTA_2, opciones: ['b', 'a'] },
            ],
          },
        }),
        upsert: jest.fn(),
      },
      avanceCapsula: { findMany: jest.fn().mockResolvedValue([{ capsulaId: VIDEO }]) },
      pregunta: { findMany: jest.fn().mockResolvedValue([{ id: DEL_VIDEO, capsulaId: VIDEO }]) },
      eventoAprendizaje: {
        create: jest.fn(),
        findMany: jest.fn().mockResolvedValue([{ preguntaId: DEL_VIDEO, opcionesElegidas: ['b'] }]),
      },
      usuario: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          nombres: 'Juan',
          apellidos: 'Pérez',
          tipoDocumento: 'DNI',
          numeroDocumento: '45678912',
          empresa: {
            id: 'empresa',
            razonSocial: 'Empresa Demo SAC',
            logoUrl: null,
            colorPrimario: null,
            colorAcento: null,
            firmantesCertificado: [],
          },
        }),
      },
      certificado: { create: jest.fn().mockResolvedValue({ codigo: 'nuevo-codigo' }) },
      // HU-62: el certificado se emite solo con identidad aprobada.
      envioIdentidad: { findFirst: jest.fn().mockResolvedValue(envioAprobado) },
      verificacionIdentidad: verificacionIdentidad(),
      firmaCapacitacion: { findMany: jest.fn().mockResolvedValue([]) },
    };
    const db = {
      usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
      historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    } as unknown as PrismaService;
    return new CierreCursoService(db).finalizar(trabajador, 'curso', cuerpo);
  }

  test('sin pesos, cada pregunta pesa igual (fórmula anterior)', async () => {
    await expect(finalizar({ pesosNota: null })).resolves.toEqual(
      expect.objectContaining({ nota: 13.33, aprobada: true }),
    );
  });

  test('CA2 y CA3: con más peso en el video, la misma respuesta desaprueba', async () => {
    await expect(finalizar({ pesosNota: { [VIDEO]: 70, EVALUACION: 30 } })).resolves.toEqual(
      expect.objectContaining({ nota: 6, aprobada: false }),
    );
  });

  test('CA2 y CA3: con más peso en la evaluación final, aprueba', async () => {
    await expect(finalizar({ pesosNota: { [VIDEO]: 10, EVALUACION: 90 } })).resolves.toEqual(
      expect.objectContaining({ nota: 18, aprobada: true }),
    );
  });

  test('conserva los decimales de la nota ponderada de la evaluación sorteada', async () => {
    await expect(finalizar({ pesosNota: { [VIDEO]: 24, EVALUACION: 76 } })).resolves.toMatchObject({
      nota: 15.2,
      aprobada: true,
    });
  });

  test('aplica el redondeo configurado antes de comparar con la mínima', async () => {
    // 47.5 % de 20 = 9.5 → 10 redondeando, 9 truncando.
    const pesosNota = { [VIDEO]: 52.5, EVALUACION: 47.5 };
    await expect(
      finalizar({ pesosNota, redondeoNota: 'ENTERO_MEDIO_ARRIBA', notaMinima: 10 }),
    ).resolves.toEqual(expect.objectContaining({ nota: 10, aprobada: true }));
    await expect(
      finalizar({ pesosNota, redondeoNota: 'ENTERO_TRUNCADO', notaMinima: 10 }),
    ).resolves.toEqual(expect.objectContaining({ nota: 9, aprobada: false }));
  });
});

test('reemite solo con firmas distintas y enlaza el certificado anterior', async () => {
  const anterior = {
    codigo: 'anterior',
    empresaId: 'empresa',
    usuarioId: 'trabajador',
    capacitacionId: 'curso',
    nombreCompleto: 'Trabajador Demo',
    tipoDocumento: 'DNI',
    numeroDocumento: '45678912',
    capacitacionTitulo: 'Bloqueo',
    aprobadoEn: new Date('2026-12-11T18:00:00.000Z'),
    nota: 18,
    empresaRazonSocial: 'Empresa Demo',
    plantillaVersion: 1,
    firmas: [{ nombre: 'Firmante', cargo: 'Instructor', imagenUrl }],
  };
  const findMany = jest
    .fn()
    .mockResolvedValueOnce([
      { firma: { nombre: 'Firmante', cargo: 'Instructor', imagen: imagenFirma } },
    ])
    .mockResolvedValue([
      { firma: { nombre: 'Firmante nuevo', cargo: 'Instructor', imagen: imagenFirma } },
    ]);
  const create = jest.fn().mockResolvedValue({ codigo: 'nuevo' });
  const update = jest.fn();
  const tx = {
    $executeRaw: jest.fn(),
    $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
    capacitacion: { findFirst: jest.fn().mockResolvedValue({ id: 'curso' }) },
    avanceCapacitacion: {
      findFirst: jest.fn().mockResolvedValue({ id: 'avance', certificado: anterior }),
      update,
    },
    firmaCapacitacion: { findMany },
    envioIdentidad: {
      findFirst: jest.fn().mockResolvedValueOnce(null).mockResolvedValue(envioAprobado),
    },
    verificacionIdentidad: {
      findUnique: jest
        .fn()
        .mockResolvedValue({ ...datosVerificados, nombreVerificado: 'Trabajador Demo' }),
    },
    certificado: { create },
  };
  const db = {
    $transaction: (fn: (client: typeof tx) => unknown) => fn(tx),
  } as unknown as PrismaService;
  const servicio = new CierreCursoService(db);
  const admin = {
    id: 'admin',
    empresaId: 'empresa',
    rol: 'ADMINISTRADOR_EMPRESA',
  } as UsuarioSesion;
  await expect(servicio.reemitir(admin, 'curso', 'trabajador')).resolves.toEqual({
    codigo: 'anterior',
    reemitido: false,
  });
  await expect(servicio.reemitir(admin, 'curso', 'trabajador')).rejects.toThrow(
    'Verifica la identidad del trabajador antes de reemitir el certificado.',
  );
  expect(create).not.toHaveBeenCalled();
  await expect(servicio.reemitir(admin, 'curso', 'trabajador')).resolves.toEqual({
    codigo: 'nuevo',
    reemitido: true,
  });
  expect(create).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({
        reemplazaCodigo: 'anterior',
        nota: 18,
        firmas: [
          {
            nombre: 'Firmante nuevo',
            cargo: 'Instructor',
            imagenUrl,
          },
        ],
      }),
    }),
  );
  expect(update).toHaveBeenCalledWith({
    where: { id: 'avance' },
    data: { certificadoCodigo: 'nuevo' },
  });
});

describe('HU-53: evaluación final con preguntas al azar', () => {
  const trabajador = {
    id: 'trabajador',
    rol: 'TRABAJADOR' as const,
    empresaId: 'empresa',
    email: null,
    usuario: 'qa',
  };
  const VIDEO = '6f1c2a3b-4d5e-4f60-8a71-829304a5b6c7';
  const intento = new Date('2026-12-15T10:00:00.000Z');
  const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
  const banco = Array.from({ length: 6 }, (_, i) => ({
    id: id(i + 1),
    capsulaId: null as string | null,
    enunciado: `Pregunta ${i + 1}`,
    tipo: 'OPCION_UNICA',
    opciones: [
      { id: 'si', texto: 'Sí', correcta: true },
      { id: 'no', texto: 'No', correcta: false },
    ],
  }));

  function preparar(
    avance: Record<string, unknown> | null,
    videosVistos = [VIDEO],
    capsulas = [{ id: VIDEO, tipo: 'VIDEO', contenido: {} }],
  ) {
    const upsert = jest.fn();
    const tx = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
      capacitacion: {
        findFirst: jest.fn().mockResolvedValue({
          titulo: 'Trabajo en altura',
          versionCapsulas: 2,
          versionPreguntas: 7,
          notaMinima: 11,
          intentos: 3,
          preguntasEvaluacion: 3,
          pesosNota: null,
          redondeoNota: 'DOS_DECIMALES',
          capsulas,
          preguntas: banco,
        }),
      },
      avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(avance), upsert },
      avanceCapsula: {
        findMany: jest.fn().mockResolvedValue(videosVistos.map((capsulaId) => ({ capsulaId }))),
      },
      intentoJuego: { findMany: jest.fn().mockResolvedValue([]) },
      pregunta: { findMany: jest.fn().mockResolvedValue([]) },
      eventoAprendizaje: { findMany: jest.fn().mockResolvedValue([]), create: jest.fn() },
    };
    const db = {
      usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
      historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
      $transaction: (fn: (t: typeof tx) => unknown) => fn(tx),
    } as unknown as PrismaService;
    return { tx, upsert, servicio: new CierreCursoService(db) };
  }

  test('CA1: no se abre hasta completar todas las cápsulas', async () => {
    const { servicio, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0 }, []);
    await expect(servicio.abrirExamen(trabajador, 'curso')).rejects.toThrow(MSJ_VIDEOS_PENDIENTES);
    expect(upsert).not.toHaveBeenCalled();
  });

  test('exige diapositivas completas y respuestas de pantalla en el avance de este intento', async () => {
    const diapositivas = id(7);
    const pantalla = id(8);
    const pregunta = { ...banco[0], id: id(9), capsulaId: pantalla };
    const punto = {
      version: '2:7',
      intento: intento.toISOString(),
      completadas: [diapositivas, pantalla],
      posiciones: {},
      respuestas: { [pantalla]: { [pregunta.id]: { ids: ['no'] } } },
    };
    const avance = { reiniciadoEn: intento, puntoGuardado: punto };
    const { servicio, tx, upsert } = preparar(
      avance,
      [],
      [
        { id: diapositivas, tipo: 'DIAPOSITIVAS', contenido: {} },
        { id: pantalla, tipo: 'DIAPOSITIVAS', contenido: {} },
      ],
    );
    tx.pregunta.findMany.mockResolvedValue([pregunta]);
    for (const cambio of [
      { completadas: [pantalla] },
      { intento: undefined },
      { version: '1:7' },
      { respuestas: {} },
      { respuestas: { [pantalla]: { [pregunta.id]: { ids: ['opción inexistente'] } } } },
    ]) {
      tx.avanceCapacitacion.findUnique.mockResolvedValueOnce({
        ...avance,
        puntoGuardado: { ...punto, ...cambio },
      });
      await expect(servicio.abrirExamen(trabajador, 'curso')).rejects.toMatchObject({
        status: 409,
      });
    }
    expect(upsert).not.toHaveBeenCalled();
    await expect(servicio.abrirExamen(trabajador, 'curso')).resolves.toMatchObject({
      preguntas: expect.any(Array),
    });
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  test('CA1: sortea del banco publicado, lo guarda y no envía las respuestas correctas', async () => {
    const { servicio, tx, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0 });
    const { preguntas } = await servicio.abrirExamen(trabajador, 'curso');
    expect(preguntas).toHaveLength(3);
    expect(JSON.stringify(preguntas)).not.toContain('correcta');
    expect(preguntas[0]).toEqual({
      id: expect.any(String),
      enunciado: expect.stringMatching(/^Pregunta \d$/),
      tipo: 'OPCION_UNICA',
      opciones: expect.arrayContaining([
        { id: 'si', texto: 'Sí' },
        { id: 'no', texto: 'No' },
      ]),
    });
    // Solo el banco del curso publicado y asignado; solo preguntas sueltas.
    expect(tx.capacitacion.findFirst.mock.calls[0][0].where).toMatchObject({
      id: 'curso',
      empresaId: 'empresa',
      estado: 'PUBLISHED',
    });
    expect(tx.capacitacion.findFirst.mock.calls[0][0].select.preguntas.where).toEqual({
      capsulaId: null,
    });
    const { update } = upsert.mock.calls[0][0];
    expect(update.examen).toEqual({
      intento: intento.toISOString(),
      version: 7,
      preguntas: preguntas.map((p) => ({ id: p.id, opciones: p.opciones.map((o) => o.id) })),
    });
  });

  test('al volver a abrirla en el mismo intento entrega las mismas preguntas', async () => {
    const examen = {
      intento: intento.toISOString(),
      version: 7,
      preguntas: [
        { id: id(5), opciones: ['no', 'si'] },
        { id: id(2), opciones: ['si', 'no'] },
      ],
    };
    const { servicio, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0, examen });
    const { preguntas } = await servicio.abrirExamen(trabajador, 'curso');
    expect(preguntas.map((p) => [p.id, p.opciones.map((o) => o.id)])).toEqual([
      [id(5), ['no', 'si']],
      [id(2), ['si', 'no']],
    ]);
    expect(upsert).not.toHaveBeenCalled();
  });

  test('el examen cronometrado conserva el vencimiento al volver a abrirlo', async () => {
    const examen = {
      intento: intento.toISOString(),
      version: 7,
      preguntas: [{ id: id(1), opciones: ['si', 'no'] }],
      venceEn: '2026-12-17T15:00:00.000Z',
    };
    const { servicio, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0, examen });
    await expect(servicio.abrirExamen(trabajador, 'curso')).resolves.toMatchObject({
      venceEn: examen.venceEn,
      horaServidor: expect.any(String),
    });
    expect(upsert).not.toHaveBeenCalled();
  });

  test('al vencer califica lo guardado y rechaza las respuestas nuevas aunque sean correctas', async () => {
    const examen = {
      intento: intento.toISOString(),
      version: 7,
      preguntas: [
        { id: id(1), opciones: ['si', 'no'] },
        { id: id(2), opciones: ['si', 'no'] },
      ],
      venceEn: new Date(Date.now() - 1_000).toISOString(),
    };
    const { servicio, tx, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0, examen });
    tx.eventoAprendizaje.findMany.mockImplementation(async ({ where }) =>
      where.tipo === 'RESPUESTA_PREGUNTA'
        ? [
            {
              id: 'guardada',
              preguntaId: id(1),
              opcionesElegidas: ['si'],
              correcta: true,
              versionPreguntas: 7,
              datos: { version: '2:7' },
            },
          ]
        : [],
    );
    await expect(
      servicio.finalizar(trabajador, 'curso', {
        version: '2:7',
        intento: intento.toISOString(),
        secciones: [VIDEO],
        respuestas: { [id(2)]: ['si'] },
      }),
    ).resolves.toMatchObject({ nota: 10, aprobada: false, vencido: true, puedeReintentar: true });
    expect(upsert.mock.calls[0][0].update).toMatchObject({
      examen: { vencido: true },
      intentosUsados: 1,
      completadoEn: expect.any(Date),
    });
  });

  test('CA2: el intento nuevo evita las preguntas del intento anterior', async () => {
    const examenAnterior = [id(1), id(2), id(3)];
    const { servicio, upsert } = preparar({
      reiniciadoEn: intento,
      intentosUsados: 1,
      examenAnterior,
    });
    const { preguntas } = await servicio.abrirExamen(trabajador, 'curso');
    expect(preguntas.map((p) => p.id).sort()).toEqual([id(4), id(5), id(6)]);
    expect(upsert).toHaveBeenCalled();
  });

  test('no se abre si el intento ya terminó o no quedan intentos', async () => {
    let { servicio } = preparar({
      reiniciadoEn: intento,
      intentosUsados: 1,
      completadoEn: new Date(),
    });
    await expect(servicio.abrirExamen(trabajador, 'curso')).rejects.toThrow('Ya rendiste');
    ({ servicio } = preparar({ reiniciadoEn: intento, intentosUsados: 3 }));
    await expect(servicio.abrirExamen(trabajador, 'curso')).rejects.toThrow('intentos');
  });

  test('finalizar corrige solo las preguntas sorteadas y exige haber abierto la evaluación', async () => {
    const examen = {
      intento: intento.toISOString(),
      version: 7,
      preguntas: [
        { id: id(4), opciones: ['si', 'no'] },
        { id: id(1), opciones: ['no', 'si'] },
      ],
    };
    const cuerpo = (respuestas: Record<string, string[]>) => ({
      version: '2:7',
      intento: intento.toISOString(),
      secciones: [VIDEO],
      respuestas,
    });
    let { servicio, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0 });
    await expect(
      servicio.finalizar(trabajador, 'curso', cuerpo({ [id(4)]: ['si'] })),
    ).rejects.toThrow(MSJ_EXAMEN_PENDIENTE);
    ({ servicio, upsert } = preparar({ reiniciadoEn: intento, intentosUsados: 0, examen }));
    // Las preguntas que no salieron no se piden; una de dos correcta: 10 de 20.
    await expect(
      servicio.finalizar(trabajador, 'curso', cuerpo({ [id(4)]: ['si'], [id(1)]: ['no'] })),
    ).resolves.toMatchObject({ nota: 10, aprobada: false });
    expect(upsert).toHaveBeenCalled();
    await expect(
      servicio.finalizar(trabajador, 'curso', cuerpo({ [id(4)]: ['si'] })),
    ).rejects.toThrow('Responde todas las preguntas');
  });

  test('la última respuesta del servidor prevalece sobre la copia de la pestaña al finalizar', async () => {
    const { servicio, tx } = preparar({
      reiniciadoEn: intento,
      intentosUsados: 0,
      examen: {
        intento: intento.toISOString(),
        version: 7,
        preguntas: [{ id: id(1), opciones: ['si', 'no'] }],
      },
    });
    tx.eventoAprendizaje.findMany.mockImplementation(async ({ where }) =>
      where.tipo === 'RESPUESTA_PREGUNTA'
        ? [
            {
              id: 'reciente',
              preguntaId: id(1),
              opcionesElegidas: ['no'],
              correcta: false,
              versionPreguntas: 7,
              datos: { version: '2:7' },
            },
            {
              id: 'anterior',
              preguntaId: id(1),
              opcionesElegidas: ['si'],
              correcta: true,
              versionPreguntas: 7,
              datos: { version: '2:7' },
            },
          ]
        : [],
    );
    await expect(
      servicio.finalizar(trabajador, 'curso', {
        version: '2:7',
        intento: intento.toISOString(),
        secciones: [VIDEO],
        respuestas: { [id(1)]: ['si'] },
      }),
    ).resolves.toMatchObject({ nota: 0, aprobada: false });
    expect(tx.eventoAprendizaje.create).toHaveBeenCalledTimes(1);
    expect(tx.eventoAprendizaje.create).toHaveBeenCalledWith({
      data: expect.objectContaining({
        tipo: 'CURSO_CALIFICADO',
        datos: expect.objectContaining({
          notaRegistrada: 0,
          aportes: [
            {
              preguntaId: id(1),
              opcionesElegidas: ['no'],
              aciertos: [false],
              eventoId: 'reciente',
            },
          ],
        }),
      }),
    });
  });

  test('un reenvío del cierre conserva la espera de HU-54 sin registrar otra calificación', async () => {
    const completadoEn = new Date();
    const { servicio, tx } = preparar({
      reiniciadoEn: intento,
      completadoEn,
      intentosUsados: 1,
      mejorNota: 8,
      firmaCierre: 'guardada',
    });
    tx.capacitacion.findFirst.mockResolvedValueOnce({
      versionCapsulas: 2,
      versionPreguntas: 7,
      intentos: 3,
      esperaIntentosHoras: 2,
    });
    await expect(
      servicio.finalizar(trabajador, 'curso', {
        version: '2:7',
        intento: intento.toISOString(),
        secciones: [VIDEO],
        respuestas: {},
      }),
    ).resolves.toMatchObject({
      nota: 8,
      puedeReintentar: true,
      reintentarDesde: new Date(completadoEn.getTime() + 2 * 3_600_000).toISOString(),
    });
    expect(tx.eventoAprendizaje.create).not.toHaveBeenCalled();
  });

  test('al reintentar, las preguntas del examen pasan a ser las del intento anterior', async () => {
    const upsert = jest.fn();
    const tx = {
      $executeRaw: jest.fn(),
      $queryRaw: jest.fn().mockResolvedValue([{ id: 'curso' }]),
      usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
      capacitacion: { findFirst: jest.fn().mockResolvedValue({ intentos: 3, notaMinima: 14 }) },
      avanceCapacitacion: {
        findUnique: jest.fn().mockResolvedValue({
          intentosUsados: 1,
          mejorNota: 8,
          completadoEn: new Date(),
          examen: {
            intento: null,
            version: 7,
            preguntas: [
              { id: id(2), opciones: ['si', 'no'] },
              { id: id(6), opciones: ['no', 'si'] },
            ],
          },
        }),
        upsert,
      },
      avanceCapsula: { deleteMany: jest.fn() },
    };
    const servicio = new CierreCursoService({
      $transaction: (fn: (db: typeof tx) => unknown) => fn(tx),
    } as unknown as PrismaService);
    await servicio.reintentar(trabajador, 'curso');
    expect(upsert.mock.calls[0][0].update).toMatchObject({
      examen: Prisma.DbNull,
      examenAnterior: [id(2), id(6)],
    });
  });
});
