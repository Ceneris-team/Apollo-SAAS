import type { RespuestaBitacoraDto, TipoAccionBitacora } from '@apollo/shared/src/dtos/bitacora.dto'
import { leerRespuesta } from '../../shared/lib/respuestaApi'

export interface FiltrosBitacoraCliente {
  desde?: string
  hasta?: string
  actor?: string
  accion?: TipoAccionBitacora | ''
  empresaId?: string
  pagina?: number
  tamano?: number
  signal?: AbortSignal
}

export async function consultarBitacoraApi(
  filtros: FiltrosBitacoraCliente = {},
): Promise<RespuestaBitacoraDto> {
  const params = new URLSearchParams()
  if (filtros.desde?.trim()) params.set('desde', filtros.desde.trim())
  if (filtros.hasta?.trim()) params.set('hasta', filtros.hasta.trim())
  if (filtros.actor?.trim()) params.set('actor', filtros.actor.trim())
  if (filtros.accion) params.set('accion', filtros.accion)
  if (filtros.empresaId?.trim()) params.set('empresaId', filtros.empresaId.trim())
  if (filtros.pagina && filtros.pagina > 1) params.set('pagina', String(filtros.pagina))
  if (filtros.tamano) params.set('tamano', String(filtros.tamano))

  const qs = params.toString()
  const url = qs ? `/api/bitacora?${qs}` : '/api/bitacora'
  const respuesta = await fetch(url, {
    credentials: 'include',
    signal: filtros.signal,
  })
  return leerRespuesta<RespuestaBitacoraDto>(respuesta)
}
