import type { ConsumoPlataformaDto } from '@apollo/shared/src/dtos/consumo-plataforma.dto'
import { apiFetch } from '../../../shared/lib/sesion'

export const SIN_CONEXION_CONSUMO =
  'Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.'

function mensajeSinConexion() {
  return navigator.onLine
    ? 'No se pudo conectar con el servicio de consumo. Vuelve a intentarlo.'
    : SIN_CONEXION_CONSUMO
}

async function solicitarConsumo(ruta: string, init: RequestInit = {}) {
  let response: Response
  try {
    response = await apiFetch(ruta, init)
  } catch (error) {
    if (init.signal?.aborted) throw error
    if (error instanceof TypeError) throw new Error(mensajeSinConexion())
    throw error
  }
  return response
}

export async function consultarConsumo(mes: string): Promise<ConsumoPlataformaDto> {
  const response = await solicitarConsumo(`/api/consumo/empresas?mes=${encodeURIComponent(mes)}`)
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      typeof body?.message === 'string' ? body.message : 'No se pudo cargar el consumo.',
    )
  }
  return body as ConsumoPlataformaDto
}

export async function descargarConsumoExcel(mes: string) {
  const response = await solicitarConsumo(
    `/api/consumo/empresas/exportar?mes=${encodeURIComponent(mes)}`,
  )
  if (!response.ok) {
    const body = await response.json().catch(() => null)
    throw new Error(
      typeof body?.message === 'string' ? body.message : 'No se pudo exportar el consumo.',
    )
  }
  const url = URL.createObjectURL(await response.blob())
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `consumo-ia-${mes}.xlsx`
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 0)
}
