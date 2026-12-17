import { apiFetch } from '../../../shared/lib/sesion'

export async function juegoFetch<T>(path: string, init?: RequestInit): Promise<T> {
  let response: Response
  try {
    response = await apiFetch(path, { cache: 'no-store', ...init })
  } catch (error) {
    if (error instanceof TypeError)
      throw new Error('No se pudo conectar con el servidor. Inténtalo de nuevo.')
    throw error
  }
  const body = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      typeof body?.message === 'string' ? body.message : 'No se pudo completar la operación.',
    )
  }
  return body as T
}
