import type { ConsumoPlataformaDto } from '@apollo/shared/src/dtos/consumo-plataforma.dto'
import { apiFetch } from '../../../shared/lib/sesion'

export async function consultarConsumo(mes: string): Promise<ConsumoPlataformaDto> {
  const response = await apiFetch(`/api/consumo/empresas?mes=${encodeURIComponent(mes)}`)
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      typeof body?.message === 'string' ? body.message : 'No se pudo cargar el consumo.',
    )
  }
  return body as ConsumoPlataformaDto
}

export async function descargarConsumoExcel(mes: string) {
  const response = await apiFetch(`/api/consumo/empresas/exportar?mes=${encodeURIComponent(mes)}`)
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
