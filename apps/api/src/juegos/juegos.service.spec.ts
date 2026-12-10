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
    createMany: jest.fn(async ({ data }: { data: { resultado: unknown } }) => {
      intento ??= { id: 'intento', resultado: data.resultado };
      return { count: 1 };
    }),
    findUniqueOrThrow: jest.fn(async () => intento),
  };
  const db = {
    usuario: { findFirst: jest.fn().mockResolvedValue({ puestoId: 'puesto' }) },
    historialPuesto: { findMany: jest.fn().mockResolvedValue([]) },
    capsula: {
      findFirst: jest.fn().mockResolvedValue({ empresaId: 'empresa', titulo: 'Ordenar' }),
    },
    juegoRevision: {
      findFirst: jest.fn().mockResolvedValue({ id: revisionId, contenido }),
      updateManyAndReturn: jest
        .fn()
        .mockResolvedValueOnce([{ id: revisionId }])
        .mockResolvedValueOnce([]),
    },
    $transaction: async (run: (tx: { intentoJuego: typeof intentoJuego }) => unknown) =>
      run({ intentoJuego }),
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

test('rechaza un intento inválido y registra el válido una sola vez por clave y revisión', async () => {
  const { servicio: juegos, intentoJuego } = servicio();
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
