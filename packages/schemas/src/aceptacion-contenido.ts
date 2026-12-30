/** Calidad de autoría. Es independiente de la nota mínima del participante. */
export const UMBRAL_ACEPTACION = 80

export function aceptacionContenido(total: number, revisadas: number, aceptadas: number) {
  const completa =
    total > 0 &&
    revisadas === total &&
    aceptadas >= 0 &&
    aceptadas <= total &&
    [total, revisadas, aceptadas].every(Number.isInteger)
  return {
    total,
    revisadas,
    aceptadas,
    porcentaje: completa ? (100 * aceptadas) / total : null,
    cumple: completa && 100 * aceptadas >= UMBRAL_ACEPTACION * total,
  }
}
