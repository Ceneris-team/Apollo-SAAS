import type { UsuarioSesion } from '../auth/decoradores';
import {
  BadGatewayException,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import sharp from 'sharp';
import type { PrismaService } from '../prisma/prisma.service';
import { JuegosService } from './juegos.service';
import { cursoDemoBloqueo } from '../scripts/curso-demo-bloqueo.fixture';
import { validarJuegoAutor, publicEvaluationContent, evaluateGame } from '@apollo/schemas';
import { elementosJuego } from '../capacitaciones/pesos-nota';

const revisionId = '69af8e4b-ed35-4f44-8711-7723767a0e95';
const clave = '8d98d8cf-15b5-4131-a6ba-f34f00e0d53c';
const sesion: UsuarioSesion = {
  id: 'trabajador',
  email: null,
  usuario: 'trabajador',
  rol: 'TRABAJADOR',
  empresaId: 'empresa',
};
const contenido = {
  templateId: 'drag_drop_blocks',
  version: '1.0',
  config: { pointsPerHit: 2, passingScore: 4, requireCompletion: true },
  data: {
    steps: [
      { id: 'a', texto: 'Cortar', explanation: 'Evita descargas.' },
      { id: 'b', texto: 'Bloquear', explanation: 'Evita reconexiones.' },
      { id: 'c', texto: 'Verificar', explanation: 'Confirma el corte.' },
    ],
  },
};

function servicio(ai?: { completar: jest.Mock }) {
  let intento: { id: string; resultado: unknown } | undefined;
  const intentoJuego = {
    findFirst: jest.fn(),
    findMany: jest.fn().mockResolvedValue([]),
    findUnique: jest.fn().mockResolvedValue(null),
    createMany: jest.fn(async ({ data }: { data: { resultado: unknown } }) => {
      if (intento) return { count: 0 };
      intento = { id: 'intento', resultado: data.resultado };
      return { count: 1 };
    }),
    findUniqueOrThrow: jest.fn(async () => intento),
  };
  const delegates = {
    sesionJuegoTemporizado: {
      findFirst: jest.fn().mockResolvedValue(null),
      create: jest.fn(),
      update: jest.fn(),
    },
    eventoAprendizaje: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ estado: 'DRAFT' }]),
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(null) },
    capacitacion: {
      findFirst: jest.fn().mockResolvedValue({
        id: 'curso',
        titulo: 'Seguridad',
        descripcion: 'Control de riesgos',
        categoria: 'SST',
        capsulas: [{ id: 'capsula', tipo: 'JUEGO' }],
        avances: [],
      }),
    },
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    capsula: {
      findFirst: jest.fn().mockResolvedValue({
        empresaId: 'empresa',
        titulo: 'Ordenar',
        capacitacion: { permitirRepetirJuegos: true },
      }),
    },
    juegoRevision: {
      findFirst: jest.fn().mockResolvedValue({ id: revisionId, contenido }),
      update: jest.fn(),
      create: jest.fn(),
      updateManyAndReturn: jest
        .fn()
        .mockResolvedValueOnce([{ id: revisionId }])
        .mockResolvedValueOnce([]),
    },
    imagenBanco: {
      create: jest.fn(),
      createMany: jest.fn().mockResolvedValue({ count: 1 }),
      update: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      findFirstOrThrow: jest.fn(),
    },
  };
  const ejecutarSql = jest.fn();
  const db = {
    ...delegates,
    intentoJuego,
    $executeRaw: ejecutarSql,
    $transaction: async (
      run: (
        tx: typeof delegates & { intentoJuego: typeof intentoJuego; $executeRaw: jest.Mock },
      ) => unknown,
    ) => run({ ...delegates, intentoJuego, $executeRaw: ejecutarSql }),
  };
  return {
    servicio: new JuegosService(db as unknown as PrismaService, ai as never),
    db,
    intentoJuego,
  };
}

test('DEF-5004: impide abrir y calificar un juego mientras el anterior esté pendiente', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  db.capacitacion.findFirst.mockResolvedValue({
    id: 'curso',
    titulo: 'Seguridad',
    descripcion: 'Control de riesgos',
    categoria: 'SST',
    capsulas: [
      { id: 'anterior', tipo: 'JUEGO' },
      { id: 'capsula', tipo: 'JUEGO' },
    ],
    avances: [],
  });
  await expect(juegos.jugar(sesion, 'curso', 'capsula')).rejects.toMatchObject({ status: 409 });
  await expect(
    juegos.terminar(sesion, 'curso', 'capsula', { revisionId, clave, answer: ['a', 'b', 'c'] }),
  ).rejects.toMatchObject({ status: 409 });
  expect(intentoJuego.createMany).not.toHaveBeenCalled();
  intentoJuego.findMany.mockResolvedValue([{ revision: { capsulaId: 'anterior' } }]);
  await expect(juegos.jugar(sesion, 'curso', 'capsula')).resolves.toMatchObject({ revisionId });
});

const contenidoTemporizado = {
  templateId: 'true_false',
  version: '1.0',
  config: contenido.config,
  data: {
    segundos: 20,
    opciones: [
      { id: 'v', texto: 'Verdadero' },
      { id: 'f', texto: 'Falso' },
    ],
    items: Array.from({ length: 5 }, (_, i) => ({
      id: `p${i}`,
      texto: `Afirmación ${i}`,
      correctaId: 'v',
      explanation: 'Motivo',
      opcionesIds: ['v', 'f'],
    })),
  },
};

test('HU-39: recargar conserva la misma sesión, orden y plazo; el envío directo no califica', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  db.juegoRevision.findFirst.mockResolvedValue({ id: revisionId, contenido: contenidoTemporizado });
  const venceEn = new Date(Date.now() + 15_000);
  const publico = {
    ...contenidoTemporizado,
    data: {
      ...contenidoTemporizado.data,
      items: contenidoTemporizado.data.items.map(({ correctaId, explanation, ...item }) => item),
    },
  };
  const activa = { id: clave, revisionId, payload: publico, respuestas: [], venceEn };
  db.sesionJuegoTemporizado.findFirst.mockResolvedValue(activa);
  const primero = await juegos.jugar(sesion, 'curso', 'capsula');
  const segundo = await juegos.jugar(sesion, 'curso', 'capsula');
  expect(primero).toMatchObject({
    payload: publico,
    temporizador: { id: clave, venceEn: venceEn.toISOString() },
  });
  expect(segundo).toMatchObject({ temporizador: { id: clave, venceEn: venceEn.toISOString() } });
  expect(db.sesionJuegoTemporizado.create).not.toHaveBeenCalled();
  await expect(
    juegos.terminar(sesion, 'curso', 'capsula', {
      clave,
      revisionId,
      answer: contenidoTemporizado.data.items.map(({ id }) => ({ itemId: id, opcionId: 'v' })),
    }),
  ).rejects.toMatchObject({ status: 409 });
  expect(intentoJuego.createMany).not.toHaveBeenCalled();
});

test('entrega solo la proyección pública de una revisión publicada y asignada', async () => {
  const { servicio: juegos, db } = servicio();
  const respuesta = await juegos.jugar(sesion, 'curso', 'capsula');
  expect(respuesta.revisionId).toBe(revisionId);
  expect(JSON.stringify(respuesta)).not.toContain('explanation');
  expect(db.capsula.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({
        capacitacion: expect.objectContaining({ empresaId: 'empresa', estado: 'PUBLISHED' }),
      }),
    }),
  );
  expect(db.juegoRevision.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { capsulaId: 'capsula', empresaId: 'empresa', estado: 'PUBLISHED' },
    }),
  );
});

test('DEF-5013: abre y califica el escenario publicado 1.0 sin consecuencias, con su explicación original', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  const historico = {
    templateId: 'decision_scenario',
    version: '1.0',
    config: { pointsPerHit: 2, passingScore: 2, requireCompletion: true },
    data: {
      opciones: [
        { id: 'a', texto: 'Avisar' },
        { id: 'b', texto: 'Ignorar' },
      ],
      items: [
        {
          id: 'i',
          texto: 'Salida bloqueada',
          opcionesIds: ['a', 'b'],
          correctaId: 'a',
          explanation: 'Avisa al responsable.',
        },
      ],
    },
  };
  db.juegoRevision.findFirst.mockResolvedValue({ id: revisionId, contenido: historico });
  const abierto = await juegos.jugar(sesion, 'curso', 'capsula');
  expect(abierto.payload).toMatchObject({ version: '1.0' });
  expect(JSON.stringify(abierto.payload)).not.toContain('correctaId');
  const intento = await juegos.terminar(sesion, 'curso', 'capsula', {
    revisionId,
    clave,
    answer: [{ itemId: 'i', opcionId: 'b' }],
  });
  expect(intento.resultado).toMatchObject({
    score: 0,
    maxScore: 2,
    review: [{ explanation: 'Avisa al responsable.' }],
  });
  expect(intentoJuego.createMany).toHaveBeenCalledTimes(1);
  expect(elementosJuego(historico)).toBe(1);
  db.juegoRevision.findFirst.mockResolvedValue({
    id: revisionId,
    contenido: { ...historico, version: '1.1' },
  });
  await expect(juegos.jugar(sesion, 'curso', 'capsula')).rejects.toMatchObject({
    status: 400,
    message: expect.stringContaining('Informa a tu administrador o supervisor'),
  });
});

test('DEF-5013: todos los juegos del seed cumplen la autoría y se pueden abrir y calificar', () => {
  for (const capsula of cursoDemoBloqueo.capsulas) {
    if (!('juego' in capsula) || !capsula.juego) continue;
    const juego = validarJuegoAutor(capsula.juego);
    expect(publicEvaluationContent(juego)).toBeDefined();
    if (juego.templateId === 'decision_scenario') {
      expect(juego.version).toBe('1.1');
      expect(
        evaluateGame(
          juego,
          juego.data.items.map((item) => ({ itemId: item.id, opcionId: item.correctaId })),
        ).passed,
      ).toBe(true);
    }
  }
});

test.each([2, 11])(
  'DEF-80: guardar %i pasos devuelve 400 en español sin persistir',
  async (total) => {
    const { servicio: juegos, db } = servicio();
    const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
    const steps = Array.from({ length: total }, (_, i) => ({
      id: `p${i}`,
      texto: `Paso ${i + 1}`,
      explanation: 'Motivo',
    }));
    await expect(
      juegos.guardar(autor, 'curso', 'capsula', { ...contenido, data: { steps } }),
    ).rejects.toMatchObject({
      message: expect.stringContaining(total < 3 ? 'al menos 3 pasos' : 'como máximo 10 pasos'),
      status: 400,
    });
    expect(db.$queryRaw).not.toHaveBeenCalled();
    expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
  },
);

test('rechaza antes de persistir una clasificación sin cobertura y parejas con piezas repetidas', async () => {
  const { servicio: juegos, db } = servicio();
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  const base = {
    version: '1.0',
    config: contenido.config,
    data: {
      opciones: [
        { id: 'a', texto: 'Casco' },
        { id: 'b', texto: 'Guantes' },
      ],
      items: [
        {
          id: 'i1',
          texto: 'Cabeza',
          opcionesIds: ['a', 'b'],
          correctaId: 'a',
          explanation: 'Motivo',
        },
        {
          id: 'i2',
          texto: 'Manos',
          opcionesIds: ['a', 'b'],
          correctaId: 'b',
          explanation: 'Motivo',
        },
      ],
    },
  };
  await expect(
    juegos.guardar(autor, 'curso', 'capsula', {
      ...base,
      templateId: 'classify_blocks',
      data: { ...base.data, items: base.data.items.map((item) => ({ ...item, correctaId: 'a' })) },
    }),
  ).rejects.toBeInstanceOf(BadRequestException);
  const duplicado = {
    ...base,
    templateId: 'match_pairs',
    data: { ...base.data, opciones: [base.data.opciones[0], { id: 'b', texto: ' casco ' }] },
  };
  await expect(juegos.guardar(autor, 'curso', 'capsula', duplicado)).rejects.toBeInstanceOf(
    BadRequestException,
  );
  expect(db.$queryRaw).not.toHaveBeenCalled();
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
  db.juegoRevision.findFirst.mockResolvedValueOnce({ id: revisionId, contenido: duplicado });
  await expect(juegos.jugar(sesion, 'curso', 'capsula')).rejects.toBeInstanceOf(
    BadRequestException,
  );
});

test('APO-632: los errores de autoría explican el campo y enumeran las seis plantillas', async () => {
  const { servicio: juegos, db } = servicio();
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await expect(
    juegos.guardar(autor, 'curso', 'capsula', {
      ...contenido,
      config: { ...contenido.config, pointsPerHit: 0.005 },
    }),
  ).rejects.toThrow(/config.pointsPerHit.*múltiplo de 0.01/);
  await expect(
    juegos.guardar(autor, 'curso', 'capsula', { ...contenido, config: undefined }),
  ).rejects.toThrow(/config.*campo es obligatorio/);
  await expect(
    juegos.guardar(autor, 'curso', 'capsula', { ...contenido, templateId: 'plantilla_nueva' }),
  ).rejects.toThrow(
    /plantilla_nueva.*drag_drop_blocks.*document_viewer.*classify_blocks.*match_pairs.*true_false.*decision_scenario/,
  );
  expect(db.$queryRaw).not.toHaveBeenCalled();
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
});

test('rechaza guardar y publicar un juego con puntaje mínimo imposible', async () => {
  const { servicio: juegos, db } = servicio();
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  const imposible = { ...contenido, config: { ...contenido.config, passingScore: 15 } };
  await expect(juegos.guardar(autor, 'curso', 'capsula', imposible)).rejects.toThrow(
    /config.passingScore.*15.*6/,
  );
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
  db.juegoRevision.findFirst.mockResolvedValueOnce({ id: revisionId, contenido: imposible });
  await expect(
    juegos.cambiarEstado(autor, 'curso', 'capsula', revisionId, 'publicar'),
  ).rejects.toThrow(/máximo alcanzable es 6/);
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
});

test('la vista previa del autor proyecta y corrige sin abrir una transacción de escritura', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  const autor = { ...sesion, rol: 'SUPERVISOR' as const };
  const publicacion = await juegos.vistaPrevia(autor, 'curso', 'capsula', revisionId);
  expect(JSON.stringify(publicacion)).not.toContain('explanation');
  const { resultado } = await juegos.corregirVistaPrevia(autor, 'curso', 'capsula', revisionId, [
    'a',
    'c',
    'b',
  ]);
  expect(resultado.review.map(({ itemId }) => itemId)).toEqual(['b', 'c']);
  expect(intentoJuego.createMany).not.toHaveBeenCalled();
  expect(db.juegoRevision.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ estado: { in: ['DRAFT', 'IN_REVIEW', 'PUBLISHED'] } }),
    }),
  );
});

test('HU-27: la vista previa solo devuelve consecuencias después de confirmar respuestas', async () => {
  const escenario = {
    templateId: 'decision_scenario',
    version: '1.1',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones: [
        { id: 'detener', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
        { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
      ],
      items: [
        {
          id: 'situacion',
          texto: 'Hay un peligro activo.',
          opcionesIds: ['detener', 'continuar'],
          correctaId: 'detener',
          explanation: 'Primero se controla el peligro.',
        },
      ],
    },
  };
  const { servicio: juegos, db } = servicio();
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  db.juegoRevision.findFirst.mockResolvedValue({ id: revisionId, contenido: escenario } as never);

  const vistaPrevia = await juegos.vistaPrevia(autor, 'curso', 'capsula', revisionId);
  expect(JSON.stringify(vistaPrevia)).not.toContain('consecuencia');

  const { resultado } = await juegos.corregirVistaPrevia(autor, 'curso', 'capsula', revisionId, [
    { itemId: 'situacion', opcionId: 'continuar' },
  ]);
  expect(resultado.consequences).toEqual([
    {
      itemId: 'situacion',
      item: 'Hay un peligro activo.',
      userAnswer: 'Continuar',
      consequence: 'Aumenta el riesgo.',
    },
  ]);
});

const escenarioValido = {
  templateId: 'decision_scenario',
  version: '1.0',
  espaciosImagen: [
    { id: 'foto-1', descripcion: 'Foto de un enchufe dañado para ilustrar la situación.' },
  ],
  config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
  data: {
    opciones: [
      { id: 'detener', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
      { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
    ],
    items: [
      {
        id: 'situacion',
        texto: 'Hay un peligro activo.',
        opcionesIds: ['detener', 'continuar'],
        correctaId: 'detener',
        explanation: 'Primero se controla el peligro.',
      },
    ],
  },
};

test.each([
  [
    'config.passingScore',
    { ...escenarioValido, config: { ...escenarioValido.config, passingScore: 70 } },
  ],
  ['templateId', contenidoTemporizado],
] as const)('DEF-5021: corrige %s antes de guardar el escenario', async (campo, invalido) => {
  const completar = jest
    .fn()
    .mockResolvedValueOnce(JSON.stringify(invalido))
    .mockResolvedValueOnce(JSON.stringify(escenarioValido));
  const { servicio: juegos, db } = servicio({ completar });
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await juegos.generarEscenario(autor, 'curso', 'capsula', 'Enchufe dañado');
  expect(completar).toHaveBeenCalledTimes(2);
  expect(completar.mock.calls[1][0].messages.at(-1).content).toContain(campo);
  expect(db.juegoRevision.updateManyAndReturn).toHaveBeenCalledTimes(1);
  expect(db.juegoRevision.updateManyAndReturn.mock.calls[0][0].data.contenido).toMatchObject({
    templateId: 'decision_scenario',
    config: { passingScore: 1 },
  });
});

test.each([
  [
    'puntaje imposible',
    { ...escenarioValido, config: { ...escenarioValido.config, passingScore: 70 } },
  ],
  ['plantilla incorrecta', contenidoTemporizado],
] as const)(
  'DEF-5021: tras dos respuestas con %s devuelve 502 sin guardar',
  async (_, invalido) => {
    const completar = jest.fn().mockResolvedValue(JSON.stringify(invalido));
    const { servicio: juegos, db } = servicio({ completar });
    const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
    await expect(
      juegos.generarEscenario(autor, 'curso', 'capsula', 'Enchufe dañado'),
    ).rejects.toMatchObject({ status: 502, message: expect.stringContaining('dos intentos') });
    expect(completar).toHaveBeenCalledTimes(2);
    expect(db.juegoRevision.create).not.toHaveBeenCalled();
    expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
  },
);

test('HU-27: genera, valida y guarda un escenario de decisión', async () => {
  const ai = { completar: jest.fn().mockResolvedValue(JSON.stringify(escenarioValido)) };
  const { servicio: juegos, db } = servicio(ai);
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    contenido: {
      espaciosImagen: [{ id: 'foto-1', descripcion: 'Foto anterior de una escalera.' }],
      assets: { 'foto-1': '/api/imagenes-banco/imagen-anterior' },
    },
  } as never);
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };

  await expect(
    juegos.generarEscenario(autor, 'curso', 'capsula', 'Enchufe dañado antes de iniciar'),
  ).resolves.toBeDefined();

  expect(ai.completar).toHaveBeenCalledTimes(1);
  expect(ai.completar).toHaveBeenCalledWith(
    expect.objectContaining({
      operacion: 'GENERAR_ESCENARIO',
      capacitacionId: 'curso',
    }),
  );
  expect(db.juegoRevision.updateManyAndReturn).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        contenido: expect.objectContaining({
          espaciosImagen: [
            { id: 'foto-1', descripcion: 'Foto de un enchufe dañado para ilustrar la situación.' },
          ],
        }),
      },
    }),
  );
  const contenidoGuardado = db.juegoRevision.updateManyAndReturn.mock.calls[0][0].data.contenido;
  expect(contenidoGuardado.assets).toEqual({});
  expect(contenidoGuardado.espaciosImagen).toEqual([
    { id: 'foto-1', descripcion: 'Foto de un enchufe dañado para ilustrar la situación.' },
  ]);
});

test('el contexto de autor conserva el estado del curso aunque no haya una revisión de juego', async () => {
  const { servicio: juegos, db } = servicio();
  db.capsula.findFirst.mockResolvedValue({
    empresaId: 'empresa',
    titulo: 'Juego',
    capacitacion: { estado: 'IN_REVIEW', permitirRepetirJuegos: false },
  } as never);
  db.juegoRevision.findFirst.mockResolvedValue(null);
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await expect(juegos.contextoAutor(autor, 'curso', 'capsula')).resolves.toEqual({
    estadoCurso: 'IN_REVIEW',
    revision: null,
  });
});

test('DEF-187: convierte una salida inválida o fallo del proveedor en error controlado', async () => {
  const ai = {
    completar: jest.fn().mockResolvedValue(
      JSON.stringify({
        templateId: 'decision_scenario',
        version: '1.1',
        config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
        data: {
          opciones: [{ id: 'a', texto: 'A' }],
          items: [
            {
              id: 'i',
              texto: 'Situación',
              opcionesIds: ['a'],
              correctaId: 'a',
              explanation: 'Motivo',
            },
          ],
        },
      }),
    ),
  };
  const { servicio: juegos } = servicio(ai);
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await expect(
    juegos.generarEscenario(autor, 'curso', 'capsula', 'Enchufe dañado'),
  ).rejects.toBeInstanceOf(BadGatewayException);

  ai.completar.mockRejectedValueOnce(new ServiceUnavailableException('Bedrock no disponible'));
  await expect(
    juegos.generarEscenario(autor, 'curso', 'capsula', 'Enchufe dañado'),
  ).rejects.toMatchObject({
    status: 502,
  });
});

test('DEF-190: restringe generación y guardado de SUPERADMIN antes de cobrar o escribir', async () => {
  const ai = {
    completar: jest.fn(),
  };
  const { servicio: juegos, db } = servicio(ai);
  await expect(
    juegos.generarEscenario({ ...sesion, rol: 'SUPERADMIN' }, 'curso', 'capsula', 'Peligro'),
  ).rejects.toMatchObject({ status: 403 });
  await expect(
    juegos.guardar({ ...sesion, rol: 'SUPERADMIN' }, 'curso', 'capsula', null),
  ).rejects.toMatchObject({ status: 403 });
  expect(ai.completar).not.toHaveBeenCalled();
  expect(db.juegoRevision.create).not.toHaveBeenCalled();
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
});

test('abre en vista previa una revisión publicada cuando no queda un borrador activo', async () => {
  const { servicio: juegos, db } = servicio();
  db.juegoRevision.findFirst.mockResolvedValueOnce(null);
  const autor = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  const previa = await juegos.vistaPreviaActual(autor, 'curso', 'capsula');
  expect(previa.revisionId).toBe(revisionId);
  expect(JSON.stringify(previa.payload)).not.toContain('explanation');
  expect(db.juegoRevision.findFirst).toHaveBeenLastCalledWith(
    expect.objectContaining({
      where: { capsulaId: 'capsula', empresaId: 'empresa', estado: 'PUBLISHED' },
    }),
  );
});

test('rechaza un intento inválido y registra el válido una sola vez por clave y revisión', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  await expect(
    juegos.terminar(sesion, 'curso', 'capsula', { revisionId, clave, answer: ['a', 'a', 'c'] }),
  ).rejects.toThrow();
  expect(intentoJuego.createMany).not.toHaveBeenCalled();
  const answer = ['a', 'c', 'b'];
  const resultado = await juegos.terminar(sesion, 'curso', 'capsula', {
    revisionId,
    clave,
    answer,
  });
  expect(resultado).toMatchObject({
    intentoId: 'intento',
    revisionId,
    resultado: { score: 2, maxScore: 6, review: [{ itemId: 'b' }, { itemId: 'c' }] },
  });
  expect(intentoJuego.createMany).toHaveBeenCalledWith(
    expect.objectContaining({
      data: expect.objectContaining({ clave, revisionId, usuarioId: sesion.id }),
      skipDuplicates: true,
    }),
  );
  await expect(
    juegos.terminar(sesion, 'curso', 'capsula', { revisionId, clave, answer }),
  ).resolves.toEqual(resultado);
  expect(db.eventoAprendizaje.create).toHaveBeenCalledTimes(1);
});

test('devuelve el intento previo y evita que una nueva clave repita un juego bloqueado', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  db.capsula.findFirst.mockResolvedValue({
    empresaId: 'empresa',
    titulo: 'Ordenar',
    capacitacion: { permitirRepetirJuegos: false },
  });
  const anterior = {
    ...contenido,
    data: {
      steps: contenido.data.steps.map((paso) => ({ ...paso, texto: `Anterior: ${paso.texto}` })),
    },
  };
  intentoJuego.findFirst.mockResolvedValue({
    id: 'guardado',
    revisionId,
    resultado: { score: 2 },
    revision: { contenido: anterior },
  });
  const previo = await juegos.jugar(sesion, 'curso', 'capsula');
  const pasos = anterior.data.steps.map(({ id, texto }) => ({ id, texto }));
  expect((previo as { resultadoAnterior?: unknown }).resultadoAnterior).toEqual({
    score: 2,
    pasos,
  });
  await expect(
    juegos.terminar(sesion, 'curso', 'capsula', {
      clave,
      revisionId,
      answer: ['a', 'b', 'c'],
    }),
  ).resolves.toMatchObject({ intentoId: 'guardado', resultado: { score: 2, pasos } });
  expect(db.$executeRaw).toHaveBeenCalledTimes(1);
  expect(intentoJuego.createMany).not.toHaveBeenCalled();
});

test('usa el inicio del intento actual y rechaza el envío desde un intento anterior', async () => {
  const { servicio: juegos, db, intentoJuego } = servicio();
  const reiniciadoEn = new Date('2026-12-11T18:00:00Z');
  db.capsula.findFirst.mockResolvedValue({
    empresaId: 'empresa',
    titulo: 'Ordenar',
    capacitacion: { permitirRepetirJuegos: false, avances: [{ reiniciadoEn }] },
  });
  db.avanceCapacitacion.findUnique.mockResolvedValue({ reiniciadoEn, completadoEn: null });
  await expect(juegos.jugar(sesion, 'curso', 'capsula')).resolves.toMatchObject({
    intento: reiniciadoEn.toISOString(),
  });
  expect(intentoJuego.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ completadoEn: { gte: reiniciadoEn } }),
    }),
  );
  const datos = { clave, revisionId, answer: ['a', 'b', 'c'] };
  await expect(juegos.terminar(sesion, 'curso', 'capsula', datos)).rejects.toThrow('intento');
  expect(intentoJuego.createMany).not.toHaveBeenCalled();
  await expect(
    juegos.terminar(sesion, 'curso', 'capsula', {
      ...datos,
      intento: reiniciadoEn.toISOString(),
    }),
  ).resolves.toMatchObject({ resultado: { score: 6 } });
});

test('solo un administrador puede publicar y la transición exige revisión pendiente', async () => {
  const { servicio: juegos, db } = servicio();
  await expect(
    juegos.cambiarEstado(
      { ...sesion, rol: 'SUPERVISOR' },
      'curso',
      'capsula',
      revisionId,
      'publicar',
    ),
  ).rejects.toThrow();
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
  const admin = { ...sesion, rol: 'ADMINISTRADOR_EMPRESA' as const };
  await juegos.cambiarEstado(admin, 'curso', 'capsula', revisionId, 'publicar');
  expect(db.juegoRevision.updateManyAndReturn).toHaveBeenCalledWith(
    expect.objectContaining({
      where: expect.objectContaining({ id: revisionId, estado: 'IN_REVIEW' }),
      data: expect.objectContaining({ publicadoPorId: admin.id, estado: 'PUBLISHED' }),
    }),
  );
  await expect(
    juegos.cambiarEstado(admin, 'curso', 'capsula', revisionId, 'publicar'),
  ).rejects.toThrow('ya cambió de estado');
});

test('HU-12: el supervisor no puede modificar el juego de una capacitación publicada', async () => {
  const { servicio: juegos, db } = servicio();
  db.$queryRaw.mockResolvedValueOnce([{ estado: 'PUBLISHED' }]);
  await expect(
    juegos.guardar({ ...sesion, rol: 'SUPERVISOR' }, 'curso', 'capsula', contenido),
  ).rejects.toThrow('capacitación publicada');
  expect(db.juegoRevision.findFirst).not.toHaveBeenCalled();
  expect(db.juegoRevision.updateManyAndReturn).not.toHaveBeenCalled();
});

test('HU-31: sube una imagen a un espacio, la optimiza a WebP, la guarda en el banco y la asigna al borrador', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const contenidoConEspacio = {
    ...contenido,
    espaciosImagen: [{ id: 'foto-tablero', descripcion: 'Tablero eléctrico bloqueado' }],
  };
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: contenidoConEspacio,
  });
  const creadoEn = new Date('2026-12-22T15:00:00Z');
  const imagenId = '11111111-1111-4111-8111-111111111111';
  db.imagenBanco.createMany.mockResolvedValueOnce({ count: 1 });
  db.imagenBanco.findFirstOrThrow.mockResolvedValueOnce({
    id: imagenId,
    nombreOriginal: 'tablero.png',
    descripcion: 'Tablero eléctrico bloqueado',
    etiquetas: ['tablero', 'electrico', 'bloqueado'],
    ancho: 960,
    alto: 720,
    bytes: 1234,
    anchoMovil: 480,
    altoMovil: 360,
    bytesMovil: 456,
    creadoEn,
  });

  const buffer = await sharp({
    create: { width: 800, height: 600, channels: 3, background: { r: 20, g: 80, b: 140 } },
  })
    .png()
    .toBuffer();

  const respuesta = await juegos.subirImagenEspacio(
    admin,
    'curso',
    'capsula',
    'foto-tablero',
    { buffer, originalname: 'tablero.png' } as Express.Multer.File,
    {},
  );

  expect(respuesta).toEqual({
    espacioId: 'foto-tablero',
    juegoId: 'capsula',
    completada: true,
    imagen: {
      id: imagenId,
      url: `/api/imagenes-banco/${imagenId}`,
      urlMovil: `/api/imagenes-banco/${imagenId}?tamano=movil`,
      nombreOriginal: 'tablero.png',
      descripcion: 'Tablero eléctrico bloqueado',
      etiquetas: ['tablero', 'electrico', 'bloqueado'],
      formato: 'webp',
      ancho: 960,
      alto: 720,
      bytes: 1234,
      anchoMovil: 480,
      altoMovil: 360,
      bytesMovil: 456,
      creadoEn: creadoEn.toISOString(),
    },
  });
  expect(db.imagenBanco.createMany).toHaveBeenCalledWith(
    expect.objectContaining({
      skipDuplicates: true,
      data: [
        expect.objectContaining({
          empresaId: 'empresa',
          subidoPorId: 'admin-1',
          formato: 'webp',
          ancho: 960,
          alto: 720,
          anchoMovil: 480,
          altoMovil: 360,
          bytesMovil: expect.any(Number),
          contenidoMovil: expect.any(Uint8Array),
          contenido: expect.any(Uint8Array),
        }),
      ],
    }),
  );
  expect(db.juegoRevision.update).toHaveBeenCalledWith({
    where: { id: revisionId },
    data: {
      contenido: expect.objectContaining({
        assets: { 'foto-tablero': `/api/imagenes-banco/${imagenId}` },
      }),
    },
  });
});

test('HU-31: rechaza subir imagen si el espacio no existe o la revisión está en revisión', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const buffer = await sharp({
    create: { width: 200, height: 200, channels: 3, background: { r: 10, g: 10, b: 10 } },
  })
    .jpeg()
    .toBuffer();
  const archivo = { buffer, originalname: 'foto.jpg' } as Express.Multer.File;

  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'IN_REVIEW',
    contenido,
  });
  await expect(
    juegos.subirImagenEspacio(admin, 'curso', 'capsula', 'foto-tablero', archivo, {}),
  ).rejects.toMatchObject({ status: 409 });

  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: { ...contenido, espaciosImagen: [{ id: 'foto-otro', descripcion: 'Otro' }] },
  });
  await expect(
    juegos.subirImagenEspacio(admin, 'curso', 'capsula', 'foto-tablero', archivo, {}),
  ).rejects.toMatchObject({ status: 404 });

  expect(db.imagenBanco.createMany).not.toHaveBeenCalled();
});

test('HT-21: sirve la variante móvil del banco y conserva compatibilidad con imágenes antiguas', async () => {
  const { servicio: juegos, db } = servicio();
  const pc = Buffer.from('imagen-pc');
  const movil = Buffer.from('imagen-movil');
  db.imagenBanco.findFirst.mockResolvedValueOnce({ contenido: pc, contenidoMovil: movil });
  await expect(juegos.obtenerImagenBanco(sesion, clave, 'movil')).resolves.toEqual(movil);

  db.imagenBanco.findFirst.mockResolvedValueOnce({ contenido: pc, contenidoMovil: null });
  await expect(juegos.obtenerImagenBanco(sesion, clave, 'movil')).resolves.toEqual(pc);
});

test('HU-34: marca un espacio como solo texto, lo quita de pendientes y permite revertirlo subiendo imagen', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const contenidoConEspacio = {
    ...contenido,
    espaciosImagen: [{ id: 'foto-tablero', descripcion: 'Tablero eléctrico bloqueado' }],
    assets: { 'foto-tablero': '/api/imagenes-banco/anterior' },
  };
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: contenidoConEspacio,
  });

  const marcado = await juegos.marcarEspacioSoloTexto(admin, 'curso', 'capsula', 'foto-tablero');
  expect(marcado).toEqual({
    espacioId: 'foto-tablero',
    juegoId: 'capsula',
    completada: true,
    soloTexto: true,
  });
  expect(db.juegoRevision.update).toHaveBeenCalledWith({
    where: { id: revisionId },
    data: {
      contenido: expect.objectContaining({
        espaciosImagen: [
          { id: 'foto-tablero', descripcion: 'Tablero eléctrico bloqueado', soloTexto: true },
        ],
      }),
    },
  });
  const contenidoGuardado = db.juegoRevision.update.mock.calls[0][0].data.contenido;
  expect(contenidoGuardado.assets).toBeUndefined();

  // Al consultar imagenesDelCurso, el espacio solo texto aparece completado y con soloTexto: true.
  db.capacitacion.findFirst.mockResolvedValueOnce({
    titulo: 'Seguridad',
    capsulas: [
      {
        id: 'capsula',
        titulo: 'Ordenar',
        revisionesJuego: [{ contenido: contenidoGuardado }],
      },
    ],
  });
  await expect(juegos.imagenesDelCurso(admin, 'curso')).resolves.toEqual({
    titulo: 'Seguridad',
    imagenes: [
      {
        id: 'foto-tablero',
        descripcion: 'Tablero eléctrico bloqueado',
        juegoId: 'capsula',
        juegoTitulo: 'Ordenar',
        completada: true,
        soloTexto: true,
      },
    ],
  });

  // Al subir una imagen después, se revierte soloTexto y se asigna assets[espacioId].
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: contenidoGuardado,
  });
  const imagenId = '22222222-2222-4222-8222-222222222222';
  db.imagenBanco.createMany.mockResolvedValueOnce({ count: 1 });
  db.imagenBanco.findFirstOrThrow.mockResolvedValueOnce({
    id: imagenId,
    nombreOriginal: 'nueva.png',
    descripcion: 'Tablero eléctrico bloqueado',
    etiquetas: ['tablero', 'electrico', 'bloqueado'],
    ancho: 960,
    alto: 720,
    bytes: 512,
    creadoEn: new Date('2026-12-22T17:00:00Z'),
  });
  const png = await sharp({
    create: { width: 200, height: 150, channels: 3, background: { r: 30, g: 120, b: 60 } },
  })
    .png()
    .toBuffer();

  await juegos.subirImagenEspacio(
    admin,
    'curso',
    'capsula',
    'foto-tablero',
    { buffer: png, originalname: 'nueva.png' } as Express.Multer.File,
    {},
  );
  const contenidoRevertido = db.juegoRevision.update.mock.calls[1][0].data.contenido;
  expect(contenidoRevertido.espaciosImagen).toEqual([
    { id: 'foto-tablero', descripcion: 'Tablero eléctrico bloqueado' },
  ]);
  expect(contenidoRevertido.assets).toEqual({
    'foto-tablero': `/api/imagenes-banco/${imagenId}`,
  });
});

test('HU-34: rechaza marcar solo texto si la revisión está en revisión o el espacio no existe', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };

  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'IN_REVIEW',
    contenido,
  });
  await expect(
    juegos.marcarEspacioSoloTexto(admin, 'curso', 'capsula', 'foto-tablero'),
  ).rejects.toMatchObject({ status: 409 });

  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: { ...contenido, espaciosImagen: [{ id: 'foto-otro', descripcion: 'Otro' }] },
  });
  await expect(
    juegos.marcarEspacioSoloTexto(admin, 'curso', 'capsula', 'foto-tablero'),
  ).rejects.toMatchObject({ status: 404 });
});

test('DEF-205: guardar borrador desde otra pestaña conserva las fotos y espacios vigentes', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const borradorActual = {
    ...contenido,
    espaciosImagen: [
      { id: 'foto-tablero', descripcion: 'Tablero bloqueado' },
      { id: 'foto-guantes', descripcion: 'Guantes dieléctricos', soloTexto: true },
    ],
    assets: { 'foto-tablero': '/api/imagenes-banco/11111111-1111-4111-8111-111111111111' },
  };
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: borradorActual,
  });

  // El editor abierto antes de subir la foto envía el juego sin assets ni espaciosImagen.
  await juegos.guardar(admin, 'curso', 'capsula', contenido);

  expect(db.juegoRevision.updateManyAndReturn).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        contenido: expect.objectContaining({
          espaciosImagen: borradorActual.espaciosImagen,
          assets: borradorActual.assets,
        }),
      },
    }),
  );
});

test('DEF-233: guardar espacios con una descripción nueva deja pendientes los identificadores reutilizados', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const foto = '/api/imagenes-banco/11111111-1111-4111-8111-111111111111';
  const espaciosImagen = [
    { id: 'foto-1', descripcion: 'Escalera sin barandas' },
    { id: 'foto-2', descripcion: 'Guantes dieléctricos' },
    { id: 'foto-3', descripcion: 'Casco de seguridad' },
    { id: 'foto-4', descripcion: 'Protección auditiva' },
  ];
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: {
      ...contenido,
      espaciosImagen: [
        { id: 'foto-1', descripcion: 'Tablero eléctrico', soloTexto: true },
        { id: 'foto-2', descripcion: 'Lentes de seguridad' },
        espaciosImagen[2],
      ],
      assets: { 'foto-2': foto, 'foto-3': foto, 'foto-4': foto },
    },
  });

  await juegos.guardar(admin, 'curso', 'capsula', {
    ...contenido,
    espaciosImagen,
    assets: { 'foto-2': foto },
  });

  expect(db.juegoRevision.updateManyAndReturn.mock.calls[0][0].data.contenido).toEqual(
    expect.objectContaining({ espaciosImagen, assets: { 'foto-3': foto } }),
  );
});

test('DEF-207: subir la misma foto en dos espacios reutiliza el registro del banco sin duplicarlo', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const existente = {
    id: '33333333-3333-4333-8333-333333333333',
    nombreOriginal: 'tablero.png',
    descripcion: 'Tablero eléctrico',
    etiquetas: ['tablero', 'electrico', 'segundo', 'espacio'],
    ancho: 960,
    alto: 720,
    bytes: 500,
    creadoEn: new Date('2026-12-23T10:00:00Z'),
  };
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: {
      ...contenido,
      espaciosImagen: [{ id: 'foto-2', descripcion: 'Segundo espacio' }],
    },
  });
  db.imagenBanco.createMany.mockResolvedValueOnce({ count: 0 });
  db.imagenBanco.findFirstOrThrow.mockResolvedValueOnce(existente);

  const png = await sharp({
    create: { width: 200, height: 150, channels: 3, background: { r: 20, g: 80, b: 140 } },
  })
    .png()
    .toBuffer();

  const respuesta = await juegos.subirImagenEspacio(
    admin,
    'curso',
    'capsula',
    'foto-2',
    { buffer: png, originalname: 'tablero.png' } as Express.Multer.File,
    {},
  );

  expect(respuesta.imagen.id).toBe(existente.id);
  expect(db.imagenBanco.createMany).toHaveBeenCalledWith(
    expect.objectContaining({ skipDuplicates: true }),
  );
  expect(db.imagenBanco.update).not.toHaveBeenCalled();
});

test('DEF-243: al volver a subir una foto guardada antes de HT-21 la reutiliza por su huella anterior sin duplicarla', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const idHistorico = '55555555-5555-4555-8555-555555555555';
  const historica = {
    id: idHistorico,
    nombreOriginal: 'tablero-viejo.jpg',
    descripcion: 'Tablero eléctrico',
    etiquetas: ['tablero', 'eléctrico'],
    ancho: 960,
    alto: 720,
    bytes: 42_000,
    anchoMovil: null,
    altoMovil: null,
    bytesMovil: null,
    creadoEn: new Date('2026-12-20T10:00:00Z'),
  };
  const actualizada = {
    ...historica,
    etiquetas: ['tablero', 'eléctrico', 'segundo', 'espacio'],
    anchoMovil: 480,
    altoMovil: 360,
    bytesMovil: 12_000,
  };

  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: {
      ...contenido,
      espaciosImagen: [{ id: 'foto-2', descripcion: 'Segundo espacio' }],
    },
  });
  db.imagenBanco.findFirst.mockResolvedValueOnce(historica);
  db.imagenBanco.update.mockResolvedValueOnce(actualizada);

  const jpg = await sharp({
    create: { width: 1200, height: 800, channels: 3, background: { r: 120, g: 60, b: 200 } },
  })
    .jpeg({ quality: 90 })
    .toBuffer();

  const respuesta = await juegos.subirImagenEspacio(
    admin,
    'curso',
    'capsula',
    'foto-2',
    { buffer: jpg, originalname: 'tablero-nuevo.jpg' } as Express.Multer.File,
    {},
  );

  expect(respuesta.imagen.id).toBe(idHistorico);
  expect(db.imagenBanco.createMany).not.toHaveBeenCalled();
  expect(db.imagenBanco.findFirst).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        empresaId: 'empresa',
        sha256: { in: expect.arrayContaining([expect.stringMatching(/^[a-f0-9]{64}$/)]) },
      },
    }),
  );
  expect(db.imagenBanco.update).toHaveBeenCalledWith(
    expect.objectContaining({
      where: { id: idHistorico },
      data: expect.objectContaining({
        anchoMovil: 480,
        altoMovil: 360,
        bytesMovil: expect.any(Number),
        contenidoMovil: expect.any(Uint8Array),
      }),
    }),
  );
});

test('DEF-217: guardar desde un editor viejo conserva la foto nueva y el estado Solo texto', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const borradorActual = {
    ...contenido,
    espaciosImagen: [
      { id: 'foto-1', descripcion: 'Tablero' },
      { id: 'foto-2', descripcion: 'Guantes', soloTexto: true },
    ],
    assets: { 'foto-1': '/api/imagenes-banco/foto-nueva' },
  };
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: borradorActual,
  });

  // El editor abierto antes del cambio envía las fotos viejas para ambos espacios.
  await juegos.guardar(admin, 'curso', 'capsula', {
    ...contenido,
    espaciosImagen: [
      { id: 'foto-1', descripcion: 'Tablero' },
      { id: 'foto-2', descripcion: 'Guantes' },
    ],
    assets: {
      'foto-1': '/api/imagenes-banco/foto-vieja',
      'foto-2': '/api/imagenes-banco/foto-vieja-2',
    },
  });

  expect(db.juegoRevision.updateManyAndReturn).toHaveBeenCalledWith(
    expect.objectContaining({
      data: {
        contenido: expect.objectContaining({
          espaciosImagen: [
            { id: 'foto-1', descripcion: 'Tablero' },
            { id: 'foto-2', descripcion: 'Guantes', soloTexto: true },
          ],
          assets: { 'foto-1': '/api/imagenes-banco/foto-nueva' },
        }),
      },
    }),
  );
});

test('HU-32: asigna una imagen existente del banco al espacio, revierte solo texto y rechaza ajenas', async () => {
  const { servicio: juegos, db } = servicio();
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const imagenId = '44444444-4444-4444-8444-444444444444';
  const creadoEn = new Date('2026-12-23T14:00:00Z');

  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: {
      ...contenido,
      espaciosImagen: [{ id: 'foto-tablero', descripcion: 'Tablero eléctrico', soloTexto: true }],
    },
  });
  db.imagenBanco.findFirst.mockResolvedValueOnce({
    id: imagenId,
    nombreOriginal: 'tablero.webp',
    descripcion: 'Tablero eléctrico',
    etiquetas: ['tablero', 'electrico'],
    ancho: 960,
    alto: 720,
    bytes: 900,
    creadoEn,
  });

  const respuesta = await juegos.asignarImagenBancoEspacio(
    admin,
    'curso',
    'capsula',
    'foto-tablero',
    imagenId,
  );

  expect(respuesta).toEqual({
    espacioId: 'foto-tablero',
    juegoId: 'capsula',
    completada: true,
    imagen: {
      id: imagenId,
      url: `/api/imagenes-banco/${imagenId}`,
      nombreOriginal: 'tablero.webp',
      descripcion: 'Tablero eléctrico',
      etiquetas: ['tablero', 'electrico'],
      formato: 'webp',
      ancho: 960,
      alto: 720,
      bytes: 900,
      creadoEn: creadoEn.toISOString(),
    },
  });
  expect(db.juegoRevision.update).toHaveBeenCalledWith({
    where: { id: revisionId },
    data: {
      contenido: expect.objectContaining({
        espaciosImagen: [{ id: 'foto-tablero', descripcion: 'Tablero eléctrico' }],
        assets: { 'foto-tablero': `/api/imagenes-banco/${imagenId}` },
      }),
    },
  });

  // Imagen inexistente o de otra empresa -> 404.
  db.juegoRevision.findFirst.mockResolvedValueOnce({
    id: revisionId,
    estado: 'DRAFT',
    contenido: {
      ...contenido,
      espaciosImagen: [{ id: 'foto-tablero', descripcion: 'Tablero eléctrico' }],
    },
  });
  db.imagenBanco.findFirst.mockResolvedValueOnce(null);
  await expect(
    juegos.asignarImagenBancoEspacio(admin, 'curso', 'capsula', 'foto-tablero', imagenId),
  ).rejects.toMatchObject({ status: 404 });

  // UUID inválido -> 400.
  await expect(
    juegos.asignarImagenBancoEspacio(admin, 'curso', 'capsula', 'foto-tablero', 'no-uuid'),
  ).rejects.toMatchObject({ status: 400 });
});

test('OBS-151: imagenesDelCurso informa motivoSoloLectura si el curso está publicado para supervisor o en revisión', async () => {
  const { servicio: juegos, db } = servicio();
  const supervisor: UsuarioSesion = { ...sesion, id: 'sup-1', rol: 'SUPERVISOR' };
  const admin: UsuarioSesion = { ...sesion, id: 'admin-1', rol: 'ADMINISTRADOR_EMPRESA' };
  const contenidoEspacio = {
    ...contenido,
    espaciosImagen: [{ id: 'foto-1', descripcion: 'Tablero eléctrico' }],
  };

  // Curso PUBLISHED para supervisor -> motivoSoloLectura a nivel de curso.
  db.capacitacion.findFirst.mockResolvedValueOnce({
    titulo: 'Seguridad',
    estado: 'PUBLISHED',
    capsulas: [
      {
        id: 'capsula',
        titulo: 'Ordenar',
        revisionesJuego: [{ contenido: contenidoEspacio, estado: 'PUBLISHED' }],
      },
    ],
  });
  const paraSup = await juegos.imagenesDelCurso(supervisor, 'curso');
  expect(paraSup.motivoSoloLectura).toContain('capacitación publicada');

  // Curso DRAFT con revisión del juego en IN_REVIEW para admin -> motivoSoloLectura a nivel de espacio.
  db.capacitacion.findFirst.mockResolvedValueOnce({
    titulo: 'Seguridad',
    estado: 'DRAFT',
    capsulas: [
      {
        id: 'capsula',
        titulo: 'Ordenar',
        revisionesJuego: [{ contenido: contenidoEspacio, estado: 'IN_REVIEW' }],
      },
    ],
  });
  const paraAdmin = await juegos.imagenesDelCurso(admin, 'curso');
  expect(paraAdmin.motivoSoloLectura).toBeUndefined();
  expect(paraAdmin.imagenes[0]?.motivoSoloLectura).toContain('en revisión');
});
