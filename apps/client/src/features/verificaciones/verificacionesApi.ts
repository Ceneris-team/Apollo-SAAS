import { MSJ_LIMITE_MOTIVO_RECHAZO_IDENTIDAD } from '@apollo/schemas'
import { apiFetch } from '../../shared/lib/sesion'
import { ErrorApi, leerRespuesta } from '../../shared/lib/respuestaApi'
import type { EnvioIdentidad } from '../perfil/perfilApi'

export type Estado = EnvioIdentidad['estado']
export type Decision = { estado: 'APROBADA' } | { estado: 'RECHAZADA'; motivoRechazo: string }
export interface Solicitud {
  usuarioId: string
  version: string
  enviadoEn: string
  nombres: string
  apellidos: string
  tipoDocumento: 'DNI' | 'CE' | null
  numeroDocumento: string | null
  sede: { id: string; nombre: string } | null
  estado: Estado
  requiereNuevoEnvio?: boolean
}

export interface Detalle extends Solicitud {
  motivoRechazo: string | null
  verificacion: {
    verificadoPor: { id: string; nombres: string; apellidos: string }
    verificadoEn: string
  } | null
}

interface Bandeja {
  items: Solicitud[]
  total: number
  pagina: number
  tamano: number
  paginas: number
}

const base = '/api/verificaciones-identidad'
const fotos = [
  { campo: 'anverso', titulo: 'Anverso' },
  { campo: 'reverso', titulo: 'Reverso' },
  { campo: 'selfie', titulo: 'Selfie' },
] as const

export async function listarVerificaciones(
  q: string,
  estado: Estado | '',
  pagina: number,
  signal: AbortSignal,
) {
  const params = new URLSearchParams({ pagina: String(pagina), tamano: '10' })
  if (q) params.set('q', q)
  if (estado) params.set('estado', estado)
  return leerRespuesta<Bandeja>(await apiFetch(base + '?' + params, { signal }))
}

// Mantener la misma referencia para el detalle, las tres imágenes y la decisión.
function referencia({ version, enviadoEn }: Solicitud) {
  return { version, enviadoEn }
}

export async function cargarRevision(solicitud: Solicitud, signal: AbortSignal) {
  const ruta = base + '/' + solicitud.usuarioId
  const consulta = '?' + new URLSearchParams(referencia(solicitud))
  const detalle = await leerRespuesta<Detalle>(await apiFetch(ruta + consulta, { signal }))
  const imagenes = await Promise.all(
    fotos.map(async ({ campo, titulo }) => {
      const { url } = await leerRespuesta<{ url: string }>(
        await apiFetch(ruta + '/fotos/' + campo + '/enlace' + consulta, { signal }),
      )
      const respuesta = await apiFetch(url, { signal })
      if (!respuesta.ok) return leerRespuesta<never>(respuesta)
      return { titulo, blob: await respuesta.blob() }
    }),
  )
  return { detalle, imagenes }
}

export async function guardarDecision(solicitud: Solicitud, decision: Decision) {
  const respuesta = await apiFetch(base + '/' + solicitud.usuarioId + '/decision', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...referencia(solicitud), ...decision }),
  })
  if (respuesta.status === 413 && decision.estado === 'RECHAZADA') {
    throw new ErrorApi(413, MSJ_LIMITE_MOTIVO_RECHAZO_IDENTIDAD)
  }
  await leerRespuesta(respuesta)
}

export function mensajeError(error: unknown) {
  return error instanceof ErrorApi
    ? error.message
    : 'No se pudo conectar con Apollo. Inténtalo de nuevo.'
}
