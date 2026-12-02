import type {
  ActualizarLimitesRequestDto,
  LimitesEmpresaDto,
  UsoEmpresaDto,
} from '@apollo/shared/src/dtos/limites.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { leer } from './empresasApi'

/** HU-03: uso de todas las empresas para la columna del listado. */
export async function usoEmpresas() {
  return leer<UsoEmpresaDto[]>(await apiFetch('/api/empresas/uso'))
}

export async function obtenerLimites(empresaId: string) {
  return leer<LimitesEmpresaDto>(await apiFetch(`/api/empresas/${empresaId}/limites`))
}

export async function actualizarLimites(empresaId: string, datos: ActualizarLimitesRequestDto) {
  return leer<LimitesEmpresaDto>(
    await apiFetch(`/api/empresas/${empresaId}/limites`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(datos),
    }),
  )
}
