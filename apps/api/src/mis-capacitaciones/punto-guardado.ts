/** HU-47: forma y vigencia del punto guardado del recorrido. */
import { z } from '@apollo/schemas';
import { eventosRecorridoSchema } from './eventos-recorrido';

/** Tamaño máximo del punto guardado (JSON) de un trabajador en un curso. */
// Por debajo del límite de 100 KB del body parser de Nest: así se responde 400, no 413.
export const MAX_BYTES_PUNTO = 96 * 1024;

const seccionId = z.union([z.string().uuid(), z.literal('preguntas')]);
const texto = z.string().max(4000);

const respuestaSchema = z
  .object({
    ids: z.array(z.string().min(1).max(80)).max(24),
    // HU-53: la evaluación final guarda solo `ids`; se corrige al finalizar.
    correcta: z.boolean().optional(),
    respuestas: z.array(texto).max(24).optional(),
    opcionesCorrectas: z.array(texto).max(24).optional(),
    explicacion: texto.optional(),
  })
  .strict();

const posicionSchema = z
  .object({
    /** Video: segundo donde quedó. */
    segundo: z.number().min(0).max(86_400).optional(),
    /** Video: preguntas ancladas ya respondidas (para no volver a detenerse en ellas). */
    respondidas: z.array(z.string().uuid()).max(500).optional(),
    /** Diapositivas: número de la diapositiva abierta (desde 1). */
    diapositiva: z.number().int().min(1).max(10_000).optional(),
    /** Minijuego a medio jugar: lo que llevaba armado, atado a la revisión publicada. */
    juego: z.object({ revisionId: z.string().uuid(), estado: z.unknown() }).strict().optional(),
  })
  .strict();

/**
 * HU-47: último punto del recorrido. Va atado a la versión del recorrido y al
 * intento: si el creador republica o el trabajador empieza otro intento, ya no
 * sirve y el curso arranca según lo que el servidor sabe (juegos calificados).
 */
export const puntoSchema = z
  .object({
    version: z.string().regex(/^\d+:\d+$/),
    intento: z.string().datetime().optional(),
    /** Pestaña que guardó y orden de sus envíos: descarta un envío viejo que llega tarde. */
    origen: z.string().uuid().optional(),
    secuencia: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER).optional(),
    seccionId: seccionId.optional(),
    completadas: z.array(seccionId).max(1500),
    respuestas: z.record(seccionId, z.record(z.string().uuid(), respuestaSchema)),
    posiciones: z.record(seccionId, posicionSchema),
  })
  .strict();

export type PuntoGuardado = z.infer<typeof puntoSchema>;

export const guardadoAvanceSchema = puntoSchema.extend({
  eventos: eventosRecorridoSchema.optional(),
});

/** El punto guardado solo vale para la misma versión del recorrido y el mismo intento. */
export function puntoVigente(
  guardado: unknown,
  version: string | undefined,
  intento: string | undefined,
): PuntoGuardado | null {
  const punto = puntoSchema.safeParse(guardado);
  if (!punto.success || !version) return null;
  if (punto.data.version !== version || punto.data.intento !== intento) return null;
  return punto.data;
}

/**
 * HU-47: une el punto que llega con el guardado (mismo intento y versión). Lo
 * completado y lo respondido nunca se pierde aunque otro dispositivo abierto
 * desde antes guarde después; la sección y las posiciones son las más recientes.
 */
export function unirConGuardado(nuevo: PuntoGuardado, guardado: PuntoGuardado | null) {
  if (!guardado) return nuevo;
  const respuestas = { ...guardado.respuestas };
  for (const [seccion, porPregunta] of Object.entries(nuevo.respuestas))
    respuestas[seccion] = { ...respuestas[seccion], ...porPregunta };
  return {
    ...nuevo,
    completadas: [...new Set([...guardado.completadas, ...nuevo.completadas])],
    respuestas,
    posiciones: { ...guardado.posiciones, ...nuevo.posiciones },
  };
}

/** Un envío de la misma pestaña con una secuencia menor o igual a la guardada llegó tarde. */
export function esEnvioViejo(nuevo: PuntoGuardado, guardado: PuntoGuardado | null) {
  return (
    !!guardado &&
    nuevo.origen !== undefined &&
    nuevo.origen === guardado.origen &&
    (nuevo.secuencia ?? 0) <= (guardado.secuencia ?? 0)
  );
}
