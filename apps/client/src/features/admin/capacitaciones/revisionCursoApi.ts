import { apiFetch } from '../../../shared/lib/sesion'

export async function revisionCursoApi<T>(
  id: string,
  ruta: string,
  method = 'GET',
  body?: unknown,
): Promise<T> {
  const response = await apiFetch(`/api/capacitaciones/${id}/${ruta}`, {
    method,
    ...(body === undefined
      ? {}
      : { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new Error(
      Array.isArray(data?.message)
        ? data.message.join('\n')
        : data?.message || 'No se pudo completar la operación.',
    )
  }
  return data as T
}
