import type {
  ImagenBancoDto,
  RespuestaSoloTextoImagenJuegoDto,
  RespuestaSubidaImagenJuegoDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { ErrorApi } from './subidaMaterial'

export const MAX_IMAGEN_JUEGO_BYTES = 10 * 1024 * 1024
export const ACCEPT_IMAGEN_JUEGO = 'image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp'
export const AVISO_ROSTROS_IMAGEN =
  'Se recomienda no subir fotos con rostros reconocibles sin autorización.'

const TIPOS_PERMITIDOS = new Set(['image/jpeg', 'image/png', 'image/webp'])
const EXTENSION_PERMITIDA = /\.(?:jpe?g|png|webp)$/i

export interface RecorteImagenJuego {
  x: number
  y: number
  ancho: number
  alto: number
}

export function validarArchivoImagenJuego(archivo: File): string | null {
  if (archivo.size === 0) return 'La imagen seleccionada está vacía.'
  if (archivo.size > MAX_IMAGEN_JUEGO_BYTES) return 'La imagen no puede superar los 10 MB.'

  const tipo = archivo.type.toLowerCase().trim()
  if (tipo) {
    if (!TIPOS_PERMITIDOS.has(tipo)) return 'Selecciona una imagen JPG, PNG o WebP.'
  } else if (!EXTENSION_PERMITIDA.test(archivo.name)) {
    return 'Selecciona una imagen JPG, PNG o WebP.'
  }

  return null
}

export async function subirImagenEspacioApi({
  cursoId,
  juegoId,
  espacioId,
  archivo,
  recorte,
  signal,
}: {
  cursoId: string
  juegoId: string
  espacioId: string
  archivo: File
  recorte?: RecorteImagenJuego
  signal?: AbortSignal
}): Promise<RespuestaSubidaImagenJuegoDto> {
  const formData = new FormData()
  formData.append('imagen', archivo)
  if (recorte) {
    formData.append('x', String(recorte.x))
    formData.append('y', String(recorte.y))
    formData.append('ancho', String(recorte.ancho))
    formData.append('alto', String(recorte.alto))
  }

  const response = await apiFetch(
    `/api/capacitaciones/${cursoId}/imagenes-juegos/${juegoId}/${espacioId}`,
    {
      method: 'POST',
      body: formData,
      signal,
    },
  )

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ErrorApi(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudo subir la imagen.',
      response.status,
      data?.code ?? data?.codigo,
      data,
    )
  }

  return data as RespuestaSubidaImagenJuegoDto
}

export async function marcarEspacioSoloTextoApi({
  cursoId,
  juegoId,
  espacioId,
  signal,
}: {
  cursoId: string
  juegoId: string
  espacioId: string
  signal?: AbortSignal
}): Promise<RespuestaSoloTextoImagenJuegoDto> {
  const response = await apiFetch(
    `/api/capacitaciones/${cursoId}/imagenes-juegos/${juegoId}/${espacioId}/solo-texto`,
    {
      method: 'POST',
      signal,
    },
  )

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ErrorApi(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudo marcar el espacio como solo texto.',
      response.status,
      data?.code ?? data?.codigo,
      data,
    )
  }

  return data as RespuestaSoloTextoImagenJuegoDto
}

export async function buscarImagenesBancoApi({
  consulta,
  limite = 6,
  signal,
}: {
  consulta?: string
  limite?: number
  signal?: AbortSignal
}): Promise<ImagenBancoDto[]> {
  const params = new URLSearchParams()
  if (consulta?.trim()) params.set('q', consulta.trim())
  if (limite > 0) params.set('limite', String(limite))
  const qs = params.toString()
  const response = await apiFetch(`/api/imagenes-banco${qs ? `?${qs}` : ''}`, {
    method: 'GET',
    signal,
  })

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ErrorApi(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudieron consultar las imágenes del banco.',
      response.status,
      data?.code ?? data?.codigo,
      data,
    )
  }

  return data as ImagenBancoDto[]
}

export async function asignarImagenBancoApi({
  cursoId,
  juegoId,
  espacioId,
  imagenId,
  signal,
}: {
  cursoId: string
  juegoId: string
  espacioId: string
  imagenId: string
  signal?: AbortSignal
}): Promise<RespuestaSubidaImagenJuegoDto> {
  const response = await apiFetch(
    `/api/capacitaciones/${cursoId}/imagenes-juegos/${juegoId}/${espacioId}/banco`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imagenId }),
      signal,
    },
  )

  const data = await response.json().catch(() => null)
  if (!response.ok) {
    throw new ErrorApi(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudo asignar la imagen del banco.',
      response.status,
      data?.code ?? data?.codigo,
      data,
    )
  }

  return data as RespuestaSubidaImagenJuegoDto
}
