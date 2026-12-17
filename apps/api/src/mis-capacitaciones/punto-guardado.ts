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
    /**
     * HU-47 (DEF-163): última secuencia aceptada por cada pestaña/dispositivo. Lo
     * mantiene el servidor; permite descartar un envío viejo de A aunque entre A y
     * su llegada haya guardado otra pestaña B (que cambia `origen`/`secuencia`).
     */
    secuencias: z.record(z.string().uuid(), z.number().int().min(0)).optional(),
    seccionId: seccionId.optional(),
    completadas: z.array(seccionId).max(1500),
    respuestas: z.record(seccionId, z.record(z.string().uuid(), respuestaSchema)),
    posiciones: z.record(seccionId, posicionSchema),
  })
  .strict();

/** Cuántas pestañas/dispositivos se recuerdan para descartar envíos tardíos. */
export const MAX_ORIGENES = 50;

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
 * Mapa «origen → última secuencia» del punto guardado, migrando el formato
 * anterior (un solo `origen`/`secuencia`) al mapa por pestaña.
 */
function secuenciasGuardadas(guardado: PuntoGuardado | null): Record<string, number> {
  if (!guardado) return {};
  const mapa = { ...(guardado.secuencias ?? {}) };
  if (guardado.origen !== undefined && !(guardado.origen in mapa))
    mapa[guardado.origen] = guardado.secuencia ?? 0;
  return mapa;
}

/** Deja solo los últimos `MAX_ORIGENES` para que el mapa no crezca sin límite. */
function recortarOrigenes(mapa: Record<string, number>): Record<string, number> {
  const claves = Object.keys(mapa);
  if (claves.length <= MAX_ORIGENES) return mapa;
  return Object.fromEntries(claves.slice(-MAX_ORIGENES).map((k) => [k, mapa[k]]));
}

/**
 * HU-47: une el punto que llega con el guardado (mismo intento y versión). Lo
 * completado y lo respondido nunca se pierde aunque otro dispositivo abierto
 * desde antes guarde después; la sección y las posiciones son las más recientes.
 * Mantiene la secuencia de cada pestaña para descartar envíos tardíos (DEF-163).
 */
export function unirConGuardado(nuevo: PuntoGuardado, guardado: PuntoGuardado | null) {
  const mapa = secuenciasGuardadas(guardado);
  if (nuevo.origen !== undefined) {
    // El origen actual queda al final (el más reciente) y con su mayor secuencia.
    const previo = mapa[nuevo.origen] ?? 0;
    delete mapa[nuevo.origen];
    mapa[nuevo.origen] = Math.max(previo, nuevo.secuencia ?? 0);
  }
  const secuencias = recortarOrigenes(mapa);
  const conSecuencias = <T extends object>(punto: T) =>
    Object.keys(secuencias).length ? { ...punto, secuencias } : punto;
  // Los campos de una sola pestaña ya no se guardan: manda el mapa por origen.
  const { origen: _origen, secuencia: _secuencia, secuencias: _viejas, ...base } = nuevo;
  void _origen;
  void _secuencia;
  void _viejas;
  if (!guardado) return conSecuencias(base);
  const respuestas = { ...guardado.respuestas };
  for (const [seccion, porPregunta] of Object.entries(nuevo.respuestas))
    respuestas[seccion] = { ...respuestas[seccion], ...porPregunta };
  return conSecuencias({
    ...base,
    completadas: [...new Set([...guardado.completadas, ...nuevo.completadas])],
    respuestas,
    posiciones: { ...guardado.posiciones, ...nuevo.posiciones },
  });
}

/**
 * Un envío de una pestaña con una secuencia menor o igual a la última que el
 * servidor ya aceptó de esa misma pestaña llegó tarde, aunque entretanto haya
 * guardado otra pestaña (DEF-163).
 */
export function esEnvioViejo(nuevo: PuntoGuardado, guardado: PuntoGuardado | null) {
  if (!guardado || nuevo.origen === undefined) return false;
  const mapa = secuenciasGuardadas(guardado);
  if (!(nuevo.origen in mapa)) return false;
  return (nuevo.secuencia ?? 0) <= mapa[nuevo.origen];
}
