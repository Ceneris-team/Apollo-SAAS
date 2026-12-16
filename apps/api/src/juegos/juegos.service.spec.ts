import type { UsuarioSesion } from '../auth/decoradores';
import type { PrismaService } from '../prisma/prisma.service';
import { JuegosService } from './juegos.service';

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

function servicio() {
  let intento: { id: string; resultado: unknown } | undefined;
  const intentoJuego = {
    findFirst: jest.fn(),
    createMany: jest.fn(async ({ data }: { data: { resultado: unknown } }) => {
      if (intento) return { count: 0 };
      intento = { id: 'intento', resultado: data.resultado };
      return { count: 1 };
    }),
    findUniqueOrThrow: jest.fn(async () => intento),
  };
  const delegates = {
    eventoAprendizaje: { create: jest.fn() },
    $queryRaw: jest.fn().mockResolvedValue([{ estado: 'DRAFT' }]),
    avanceCapacitacion: { findUnique: jest.fn().mockResolvedValue(null) },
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
      updateManyAndReturn: jest
        .fn()
        .mockResolvedValueOnce([{ id: revisionId }])
        .mockResolvedValueOnce([]),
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
  return { servicio: new JuegosService(db as unknown as PrismaService), db, intentoJuego };
}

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
  expect(previo.resultadoAnterior).toEqual({ score: 2, pasos });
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
