/** HU-46: reglas puras de las preguntas que pausan el video del trabajador. */

export interface PreguntaEnVideo {
  id: string
  segundo: number
}

/**
 * D3: «Volver a ver el fragmento» va desde la pregunta anterior (o desde el
 * inicio de la cápsula si es la primera) hasta la pregunta actual.
 */
export function inicioFragmento(
  preguntas: readonly PreguntaEnVideo[],
  id: string,
  inicioSeg: number,
) {
  const actual = preguntas.find((p) => p.id === id)
  if (!actual) return inicioSeg
  const anteriores = preguntas.filter((p) => p.segundo < actual.segundo).map((p) => p.segundo)
  return anteriores.length ? Math.max(inicioSeg, ...anteriores) : inicioSeg
}

/** Ids elegidos tras tocar una opción: una sola en única y V/F, varias en múltiple. */
export function alternarOpcion(elegidas: readonly string[], id: string, multiple: boolean) {
  if (!multiple) return [id]
  return elegidas.includes(id) ? elegidas.filter((x) => x !== id) : [...elegidas, id]
}

/** UUID v4 por envío (idempotencia). */
export function nuevaClave() {
  return crypto.randomUUID()
}
