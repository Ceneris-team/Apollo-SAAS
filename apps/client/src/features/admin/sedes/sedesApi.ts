import type { GuardarSedeRequestDto, SedeDto } from '@apollo/shared/src/dtos/sede.dto'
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

export async function listarSedes() {
  return leer<SedeDto[]>(await apiFetch('/api/sedes'))
}

export async function crearSede(datos: GuardarSedeRequestDto) {
  return leer<SedeDto>(await apiFetch('/api/sedes', conCuerpo('POST', datos)))
}

export async function actualizarSede(id: string, datos: GuardarSedeRequestDto) {
  return leer<SedeDto>(await apiFetch(`/api/sedes/${id}`, conCuerpo('PATCH', datos)))
}

export async function cambiarActivaSede(id: string, activa: boolean) {
  return leer<SedeDto>(
    await apiFetch(`/api/sedes/${id}/${activa ? 'reactivar' : 'desactivar'}`, { method: 'PATCH' }),
  )
}
