/** HU-46: reglas puras de las preguntas que pausan el video del trabajador. */
import type { Prisma } from '../generated/prisma/client';

export interface OpcionGuardada {
  id: string;
  texto: string;
  correcta: boolean;
}

/**
 * Cuánto puede pasar el avance validado del segundo de una pregunta sin responder.
 * El reproductor se detiene en el segundo exacto; el margen cubre los redondeos
 * del reloj del video.
 */
export const MARGEN_PREGUNTA_SEG = 0.5;

/**
 * APO-410 (DEF-155): la pregunta solo se responde si el avance validado por el
 * servidor llegó a su segundo, con el mismo margen de redondeo del reproductor.
 */
export function llegoAPregunta(segundoMaximo: number, segundoPregunta: number) {
  return segundoMaximo + MARGEN_PREGUNTA_SEG >= segundoPregunta;
}

/** true si las opciones elegidas son válidas para el tipo de pregunta. */
export function eleccionValida(tipo: string, opciones: readonly { id: string }[], ids: string[]) {
  return (
    ids.length > 0 &&
    new Set(ids).size === ids.length &&
    ids.every((id) => opciones.some((o) => o.id === id)) &&
    (tipo === 'OPCION_MULTIPLE' || ids.length === 1)
  );
}

/** Acierta solo si marcó exactamente las correctas (en varias correctas, todas y ninguna más). */
export function esCorrecta(
  opciones: readonly Pick<OpcionGuardada, 'id' | 'correcta'>[],
  ids: string[],
) {
  const correctas = opciones.filter((o) => o.correcta).map((o) => o.id);
  return correctas.length === ids.length && correctas.every((id) => ids.includes(id));
}

/**
 * Hasta dónde puede llegar el avance validado de un video con preguntas: no más
 * allá de la primera pregunta sin resolver (CA1, también en el servidor). Si hay
 * una pendiente, la cápsula no puede completarse.
 */
export function limitarPorPregunta(
  avance: { segundoMaximo: number; completada: boolean; cambio: boolean },
  previo: number,
  pendiente: number | null,
) {
  if (pendiente === null) return avance;
  const tope = pendiente + MARGEN_PREGUNTA_SEG;
  const segundoMaximo = avance.segundoMaximo > tope ? Math.max(previo, tope) : avance.segundoMaximo;
  return { segundoMaximo, completada: false, cambio: segundoMaximo > previo };
}

/** Desde cuándo cuentan los eventos: el intento vigente del curso (HU-42). */
export const filtroIntento = (desde: Date | null | undefined) =>
  desde ? { ocurridoEn: { gte: desde } } : {};

/**
 * Segundo de la primera pregunta del video que el trabajador aún no respondió
 * bien en este intento, o null si no queda ninguna.
 */
export async function segundoPrimeraPendiente(
  db: Pick<Prisma.TransactionClient, 'pregunta' | 'eventoAprendizaje'>,
  usuarioId: string,
  capsulaId: string,
  desde: Date | null | undefined,
) {
  const [preguntas, resueltas] = await Promise.all([
    db.pregunta.findMany({
      where: { capsulaId, segundo: { not: null } },
      orderBy: [{ segundo: 'asc' }, { id: 'asc' }],
      select: { id: true, segundo: true },
    }),
    preguntasResueltas(db, usuarioId, capsulaId, desde),
  ]);
  return preguntas.find(({ id }) => !resueltas.has(id))?.segundo ?? null;
}

/** Preguntas del video respondidas bien al menos una vez en el intento vigente. */
export async function preguntasResueltas(
  db: Pick<Prisma.TransactionClient, 'eventoAprendizaje'>,
  usuarioId: string,
  capsulaId: string,
  desde: Date | null | undefined,
) {
  const filas = await db.eventoAprendizaje.findMany({
    where: {
      usuarioId,
      capsulaId,
      tipo: 'RESPUESTA_PREGUNTA_VIDEO',
      correcta: true,
      ...filtroIntento(desde),
    },
    select: { preguntaId: true },
  });
  return new Set(filas.flatMap(({ preguntaId }) => (preguntaId ? [preguntaId] : [])));
}

/**
 * Cápsulas de video del curso con alguna pregunta que el trabajador aún no
 * respondió bien en el intento vigente: no cuentan como completas aunque las
 * haya visto hasta el final (p. ej. preguntas agregadas al republicar).
 */
export async function videosConPreguntasPendientes(
  db: Pick<Prisma.TransactionClient, 'pregunta' | 'eventoAprendizaje'>,
  usuarioId: string,
  capacitacionId: string,
  desde: Date | null | undefined,
) {
  const [preguntas, aciertos] = await Promise.all([
    db.pregunta.findMany({
      where: { capacitacionId, segundo: { not: null }, capsula: { tipo: 'VIDEO' } },
      select: { id: true, capsulaId: true },
    }),
    db.eventoAprendizaje.findMany({
      where: {
        usuarioId,
        capacitacionId,
        tipo: 'RESPUESTA_PREGUNTA_VIDEO',
        correcta: true,
        ...filtroIntento(desde),
      },
      select: { preguntaId: true },
    }),
  ]);
  const resueltas = new Set(aciertos.map(({ preguntaId }) => preguntaId));
  return new Set(
    preguntas.flatMap(({ id, capsulaId }) => (capsulaId && !resueltas.has(id) ? [capsulaId] : [])),
  );
}
