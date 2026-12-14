import type {
  PosicionSeccionDto,
  PuntoGuardadoDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import type { RespuestasPantalla } from '../admin/capacitaciones/PantallaCursoPage'

export type Progreso = { completadas: string[]; respuestas: Record<string, RespuestasPantalla> }
/** Copia local (respaldo si no hay conexión al salir). */
export type ProgresoLocal = Progreso & {
  seccionId?: string
  posiciones?: Record<string, PosicionSeccionDto>
}
/**
 * HU-47 CA2: une el punto guardado en el servidor (desde cualquier dispositivo)
 * con la copia local. Lo completado se suma; en lo demás manda el servidor.
 */
export function unirPuntos(
  local: ProgresoLocal,
  servidor: PuntoGuardadoDto | undefined,
): ProgresoLocal & { posiciones: Record<string, PosicionSeccionDto> } {
  if (!servidor) return { ...local, posiciones: local.posiciones ?? {} }
  const respuestas = { ...local.respuestas }
  for (const [seccion, porPregunta] of Object.entries(servidor.respuestas))
    respuestas[seccion] = { ...respuestas[seccion], ...porPregunta }
  return {
    completadas: [...new Set([...servidor.completadas, ...local.completadas])],
    respuestas,
    posiciones: { ...local.posiciones, ...servidor.posiciones },
    seccionId: servidor.seccionId ?? local.seccionId,
  }
}
