import { apiFetch } from '../../../shared/lib/sesion'

export async function juegoFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await apiFetch(path, init)
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      typeof body?.message === 'string' ? body.message : 'No se pudo completar la operación.',
    )
  }
  return body as T
}
