import type {
  AreaDto,
  GuardarAreaRequestDto,
  GuardarPuestoRequestDto,
  PuestoDto,
} from '@apollo/shared/src/dtos/area-puesto.dto'
import { apiFetch } from '../../../shared/lib/sesion'

async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message
    throw new Error(
      Array.isArray(mensaje)
        ? mensaje.join('. ')
        : (mensaje ?? 'No se pudo completar la operación'),
    )
  }
  return cuerpo as T
}

const conCuerpo = (method: 'POST' | 'PATCH', cuerpo: unknown): RequestInit => ({
  method,
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(cuerpo),
})

export async function listarAreas() {
  return leer<AreaDto[]>(await apiFetch('/api/areas'))
}

export async function crearArea(datos: GuardarAreaRequestDto) {
  return leer<AreaDto>(await apiFetch('/api/areas', conCuerpo('POST', datos)))
}

export async function renombrarArea(id: string, datos: GuardarAreaRequestDto) {
  return leer<AreaDto>(await apiFetch(`/api/areas/${id}`, conCuerpo('PATCH', datos)))
}

export async function cambiarActivaArea(id: string, activa: boolean) {
  return leer<AreaDto>(
    await apiFetch(`/api/areas/${id}/${activa ? 'reactivar' : 'desactivar'}`, { method: 'PATCH' }),
  )
}

export async function eliminarArea(id: string) {
  await leer<null>(await apiFetch(`/api/areas/${id}`, { method: 'DELETE' }))
}

export async function listarPuestos() {
  return leer<PuestoDto[]>(await apiFetch('/api/puestos'))
}

export async function crearPuesto(datos: GuardarPuestoRequestDto) {
  return leer<PuestoDto>(await apiFetch('/api/puestos', conCuerpo('POST', datos)))
}

export async function actualizarPuesto(id: string, datos: Partial<GuardarPuestoRequestDto>) {
  return leer<PuestoDto>(await apiFetch(`/api/puestos/${id}`, conCuerpo('PATCH', datos)))
}

export async function cambiarActivoPuesto(id: string, activo: boolean) {
  return leer<PuestoDto>(
    await apiFetch(`/api/puestos/${id}/${activo ? 'reactivar' : 'desactivar'}`, {
      method: 'PATCH',
    }),
  )
}

export async function eliminarPuesto(id: string) {
  await leer<null>(await apiFetch(`/api/puestos/${id}`, { method: 'DELETE' }))
}
