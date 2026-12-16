import { apiFetch } from '../../shared/lib/sesion'

export type RegionPerfil = 'ES_PE' | 'ES_ES' | 'EN_US'

export const REGIONES: Record<RegionPerfil, { etiqueta: string; idioma: string; zona: string }> = {
  ES_PE: { etiqueta: 'Español (Perú) · Lima', idioma: 'es-PE', zona: 'America/Lima' },
  ES_ES: { etiqueta: 'Español (España) · Madrid', idioma: 'es-ES', zona: 'Europe/Madrid' },
  EN_US: { etiqueta: 'English (US) · New York', idioma: 'en-US', zona: 'America/New_York' },
}

export interface Perfil {
  id: string
  nombres: string
  apellidos: string
  usuario: string
  email: string | null
  tipoDocumento: 'DNI' | 'CE' | null
  numeroDocumento: string | null
  telefono: string | null
  regionPerfil: RegionPerfil
  rol: 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR' | 'TRABAJADOR'
  activo: boolean
  creadoEn: string
  empresa: { id: string; razonSocial: string; subdominio: string } | null
  sede: { id: string; nombre: string } | null
  area: { id: string; nombre: string } | null
  puesto: { id: string; nombre: string } | null
  perfilActualizadoEn: string | null
  passwordCambiadoEn: string | null
  fotoUrl: string | null
}

export type DatosPerfil = Pick<
  Perfil,
  'nombres' | 'apellidos' | 'email' | 'telefono' | 'regionPerfil'
>
export type FrecuenciaResumen = 'DIARIA' | 'SEMANAL' | 'MENSUAL' | 'DESACTIVADA'

export interface PreferenciasPerfil {
  frecuencia: FrecuenciaResumen
  nuevosAccesos: boolean
  intentosFallidos: boolean
  cambiosSeguridad: boolean
  nuevasEmpresas: boolean
  estadoEmpresas: boolean
  facturacion: boolean
}

export interface SesionPerfil {
  id: string
  actual: boolean
  agente: string | null
  ultimaActividad: string
}

async function consultar<T>(ruta: string, init?: RequestInit): Promise<T> {
  const respuesta = await apiFetch(`/api/perfil${ruta}`, init)
  if (!respuesta.ok) {
    const datos = await respuesta.json().catch(() => null)
    const mensaje = Array.isArray(datos?.message) ? datos.message.join(' ') : datos?.message
    throw new Error(typeof mensaje === 'string' ? mensaje : 'No se pudo completar la solicitud.')
  }
  return respuesta.status === 204 ? (undefined as T) : respuesta.json()
}

function json(method: 'PATCH' | 'PUT', body: object): RequestInit {
  return { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
}

export interface EnvioIdentidad {
  estado: 'PENDIENTE' | 'APROBADA' | 'RECHAZADA'
  requiereNuevoEnvio?: boolean
  enviadoEn: string
  motivoRechazo: string | null
}

export interface Consentimiento {
  texto: string
  version: string
  aceptadoEn: string | null
  envio: EnvioIdentidad | null
}

export type FotosIdentidad = Record<'anverso' | 'reverso' | 'selfie', File>

export const perfilApi = {
  consentimiento: (signal: AbortSignal) =>
    consultar<Consentimiento>('/consentimiento-biometrico', { signal }),
  aceptarConsentimiento: (version: string) =>
    consultar<Consentimiento>('/consentimiento-biometrico', json('PUT', { acepto: true, version })),
  enviarIdentidad: ({ anverso, reverso, selfie }: FotosIdentidad) => {
    const body = new FormData()
    body.append('anverso', anverso)
    body.append('reverso', reverso)
    body.append('selfie', selfie)
    return consultar<Consentimiento>('/identidad', { method: 'POST', body })
  },
  obtener: (signal?: AbortSignal) => consultar<Perfil>('', { signal }),
  actualizar: (datos: Partial<DatosPerfil> & { passwordActual?: string }) =>
    consultar<Perfil>('', json('PATCH', datos)),
  guardarFoto: (foto: File) => {
    const body = new FormData()
    body.append('foto', foto)
    return consultar<Perfil>('/foto', { method: 'PUT', body })
  },
  quitarFoto: () => consultar<Perfil>('/foto', { method: 'DELETE' }),
  preferencias: (signal?: AbortSignal) =>
    consultar<PreferenciasPerfil>('/preferencias', { signal }),
  guardarPreferencias: (datos: PreferenciasPerfil) =>
    consultar<PreferenciasPerfil>('/preferencias', json('PUT', datos)),
  cambiarPassword: (passwordActual: string, passwordNueva: string, passwordConfirmacion: string) =>
    consultar<Perfil>(
      '/seguridad/password',
      json('PATCH', { passwordActual, passwordNueva, passwordConfirmacion }),
    ),
  sesiones: (signal?: AbortSignal) => consultar<SesionPerfil[]>('/seguridad/sesiones', { signal }),
  revocarSesiones: (id?: string) =>
    consultar<void>(`/seguridad/sesiones${id ? `/${encodeURIComponent(id)}` : ''}`, {
      method: 'DELETE',
    }),
}

export function fechaPerfil(fecha: string, region: RegionPerfil) {
  const { idioma, zona } = REGIONES[region]
  return new Intl.DateTimeFormat(idioma, {
    dateStyle: 'medium',
    timeStyle: 'short',
    timeZone: zona,
  }).format(new Date(fecha))
}

export function mensajePerfil(error: unknown) {
  return error instanceof Error && !(error instanceof TypeError)
    ? error.message
    : 'No se pudo conectar con Apollo.'
}
