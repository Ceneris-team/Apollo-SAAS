/**
 * HU-47: restaura asignaciones origen → destino guardadas, solo las que siguen
 * siendo válidas (el origen existe y el destino está permitido para él).
 */
export function asignacionesGuardadas(
  borrador: unknown,
  origenes: { id: string; opcionesIds?: string[] }[],
  destinos: string[],
): Partial<Record<string, string>> {
  if (!borrador || typeof borrador !== 'object' || Array.isArray(borrador)) return {}
  const validos = new Set(destinos)
  return Object.fromEntries(
    origenes.flatMap(({ id, opcionesIds }) => {
      const destino = (borrador as Record<string, unknown>)[id]
      return typeof destino === 'string' &&
        validos.has(destino) &&
        (!opcionesIds || opcionesIds.includes(destino))
        ? [[id, destino]]
        : []
    }),
  )
}
