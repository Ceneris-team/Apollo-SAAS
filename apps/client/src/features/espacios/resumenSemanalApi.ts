import type { RespuestaHistorialResumenSemanalDto } from '@apollo/shared/src/dtos/resumen-semanal.dto'
import { leerRespuesta } from '../../shared/lib/respuestaApi'
import { apiFetch } from '../../shared/lib/sesion'

export async function obtenerResumenSemanalApi(
  signal?: AbortSignal,
): Promise<RespuestaHistorialResumenSemanalDto> {
  const respuesta = await apiFetch('/api/resumen-semanal/historial', { signal })
  return leerRespuesta<RespuestaHistorialResumenSemanalDto>(respuesta)
}
