import type {
  ConfiguracionCertificadoCursoDto,
  FirmaCertificadoDto,
} from '@apollo/shared/src/dtos/firmas.dto'
import type { EmpresaListadoDto } from '@apollo/shared/src/dtos/empresa.dto'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import type { GuardarFirma } from './firmas.types'

function conEmpresa(ruta: string, empresaId?: string) {
  return empresaId ? `${ruta}?empresaId=${encodeURIComponent(empresaId)}` : ruta
}

const SERVICIO_FIRMAS = 'El servicio de firmas no está disponible en este momento.'
const RUTA_NO_DISPONIBLE =
  'El servidor no tiene disponible esta función de firmas. Si el problema continúa, avisa a soporte.'

export class ErrorFirmas extends Error {
  readonly temporal: boolean

  constructor(mensaje: string, temporal = false) {
    super(mensaje)
    this.temporal = temporal
  }
}

function mensajeApi(cuerpo: { message?: unknown } | null) {
  const mensaje = cuerpo?.message
  if (typeof mensaje === 'string') return mensaje
  return Array.isArray(mensaje) ? mensaje.filter((item) => typeof item === 'string').join(' ') : ''
}

async function solicitarFirmas<T>(ruta: string, init: RequestInit = {}, esperaJson = true) {
  let respuesta: Response
  try {
    respuesta = await apiFetch(ruta, { cache: 'no-store', ...init })
  } catch (error) {
    if (init.signal?.aborted || !(error instanceof TypeError)) throw error
    const mensaje = navigator.onLine
      ? 'No se pudo conectar con el servicio de firmas. Vuelve a intentarlo.'
      : 'Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.'
    throw new ErrorFirmas(mensaje, true)
  }

  const esJson = respuesta.headers.get('content-type')?.includes('application/json')
  const cuerpo = esJson ? await respuesta.json().catch(() => null) : null
  if (respuesta.ok) {
    if (esperaJson && (!cuerpo || typeof cuerpo !== 'object'))
      throw new ErrorFirmas(RUTA_NO_DISPONIBLE)
    if (!esperaJson && respuesta.status !== 204) throw new ErrorFirmas(RUTA_NO_DISPONIBLE)
    return cuerpo as T
  }

  if (respuesta.status >= 500) throw new ErrorFirmas(SERVICIO_FIRMAS, true)
  if (respuesta.status === 401) throw new ErrorFirmas('Tu sesión venció. Vuelve a iniciar sesión.')
  if (respuesta.status === 403)
    throw new ErrorFirmas('No tienes permiso para gestionar firmas en esta empresa.')
  if (respuesta.status === 413) throw new ErrorFirmas('La imagen no puede superar los 2 MB.')

  const mensaje = mensajeApi(cuerpo)
  if (respuesta.status === 404 && (!mensaje || /^Cannot\s/i.test(mensaje)))
    throw new ErrorFirmas(RUTA_NO_DISPONIBLE)
  throw new ErrorFirmas(mensaje || 'No se pudo completar la operación de firmas.')
}

export function reintentarFirmas(intentos: number, error: Error) {
  return intentos === 0 && navigator.onLine && error instanceof ErrorFirmas && error.temporal
}

const recuperacionConsulta = {
  networkMode: 'always',
  refetchOnReconnect: true,
  retry: reintentarFirmas,
} as const

export function imagenFirmaUrl(id: string, empresaId?: string, version?: number) {
  const params = new URLSearchParams()
  if (empresaId) params.set('empresaId', empresaId)
  if (version) params.set('v', String(version))
  const consulta = params.toString()
  return `/api/firmas/${id}/imagen${consulta ? `?${consulta}` : ''}`
}

export function firmasConsulta(empresaId?: string) {
  const usuario = obtenerUsuarioSesion()
  return {
    queryKey: ['firmas', usuario?.id, empresaId ?? usuario?.tenantId] as const,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const firmas = await solicitarFirmas<FirmaCertificadoDto[]>(
        conEmpresa('/api/firmas', empresaId),
        { signal },
      )
      if (!Array.isArray(firmas)) throw new ErrorFirmas(RUTA_NO_DISPONIBLE)
      return firmas
    },
    ...recuperacionConsulta,
  }
}

export function configuracionCertificadoConsulta(cursoId: string, empresaId?: string) {
  const usuario = obtenerUsuarioSesion()
  return {
    queryKey: [
      'configuracion-certificado',
      usuario?.id,
      empresaId ?? usuario?.tenantId,
      cursoId,
    ] as const,
    queryFn: ({ signal }: { signal: AbortSignal }) =>
      configuracionCertificado(cursoId, empresaId, undefined, signal),
    ...recuperacionConsulta,
  }
}

export function empresasParaFirmasConsulta() {
  return {
    queryKey: ['empresas-firmas', obtenerUsuarioSesion()?.id] as const,
    queryFn: async ({ signal }: { signal: AbortSignal }) => {
      const empresas = await solicitarFirmas<EmpresaListadoDto[]>('/api/empresas', { signal })
      if (!Array.isArray(empresas)) throw new ErrorFirmas(RUTA_NO_DISPONIBLE)
      return empresas
    },
    ...recuperacionConsulta,
  }
}

export async function guardarFirma(datos: GuardarFirma, empresaId?: string) {
  const body = new FormData()
  body.set('nombre', datos.nombre)
  body.set('cargo', datos.cargo)
  if (datos.imagen) body.set('imagen', datos.imagen)

  const ruta = datos.modo === 'editar' ? `/api/firmas/${datos.id}` : '/api/firmas'
  const method = datos.modo === 'editar' ? 'PATCH' : 'POST'
  return solicitarFirmas<{ id: string }>(conEmpresa(ruta, empresaId), { method, body })
}

export async function eliminarFirma(id: string, empresaId?: string) {
  await solicitarFirmas<null>(
    conEmpresa(`/api/firmas/${id}`, empresaId),
    { method: 'DELETE' },
    false,
  )
}

export async function configuracionCertificado(
  cursoId: string,
  empresaId?: string,
  datos?: ConfiguracionCertificadoCursoDto,
  signal?: AbortSignal,
) {
  const configuracion = await solicitarFirmas<ConfiguracionCertificadoCursoDto>(
    conEmpresa(`/api/capacitaciones/${cursoId}/configuracion-certificado`, empresaId),
    datos
      ? {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(datos),
        }
      : { signal },
  )
  if (!Array.isArray(configuracion.firmaIds)) throw new ErrorFirmas(RUTA_NO_DISPONIBLE)
  return configuracion
}
