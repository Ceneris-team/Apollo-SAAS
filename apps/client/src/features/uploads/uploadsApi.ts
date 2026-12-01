import type { EstadoSubidaArchivoDto, SubidaArchivoDto } from '@apollo/shared/src/dtos/upload.dto'
import { apiFetch } from '../../shared/lib/sesion'

const BASE = '/api/uploads/multipart'

export class ErrorApiSubida extends Error {
  readonly status: number

  constructor(message: string, status: number) {
    super(message)
    this.status = status
    this.name = 'ErrorApiSubida'
  }
}

async function leer<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = Array.isArray(cuerpo?.message) ? cuerpo.message.join('. ') : cuerpo?.message
    throw new ErrorApiSubida(
      typeof mensaje === 'string' ? mensaje : 'No se pudo completar la carga.',
      respuesta.status,
    )
  }
  return cuerpo as T
}

export function iniciarSubida(archivo: File) {
  return apiFetch(BASE, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      nombreArchivo: archivo.name,
      tipoContenido: archivo.type || 'application/octet-stream',
      tamanoBytes: archivo.size,
    }),
  }).then((respuesta) => leer<SubidaArchivoDto>(respuesta))
}

export function obtenerSubida(id: string) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}`).then((respuesta) =>
    leer<EstadoSubidaArchivoDto>(respuesta),
  )
}

export function firmarParte(id: string, numero: number) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}/parts/${numero}/url`, {
    method: 'POST',
  }).then((respuesta) => leer<{ url: string; expiraEn: string }>(respuesta))
}

export function completarSubida(id: string) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}/complete`, {
    method: 'POST',
  }).then((respuesta) => leer<SubidaArchivoDto>(respuesta))
}

export function cancelarSubida(id: string) {
  return apiFetch(`${BASE}/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  }).then((respuesta) => leer<SubidaArchivoDto>(respuesta))
}
