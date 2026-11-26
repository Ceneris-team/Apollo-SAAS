const CLAVE_AVISO = 'avisoLogin'
const CLAVE_USUARIO = 'apollo-usuario-sesion'

export interface UsuarioSesion {
  id: string
  email: string | null
  username: string
  role: string
  tenantId: string | null
  companySubdomain: string | null
  debeCambiarPassword: boolean
}

export function cerrarSesion(aviso?: string) {
  try {
    sessionStorage.removeItem(CLAVE_USUARIO)
    if (aviso) sessionStorage.setItem(CLAVE_AVISO, aviso)
  } catch { /* almacenamiento no disponible */ }
  void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    .catch(() => undefined)
    .finally(() => window.location.assign('/login'))
}

/** Guarda solo los datos públicos de la sesión; la credencial vive en cookie HttpOnly. */
export function guardarUsuarioSesion(usuario: UsuarioSesion) {
  try { sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario)) } catch { /* almacenamiento no disponible */ }
}

export function tomarAvisoLogin() {
  let aviso: string | null = null
  try {
    aviso = sessionStorage.getItem(CLAVE_AVISO)
    sessionStorage.removeItem(CLAVE_AVISO)
  } catch { /* nada */ }
  return aviso
}

/** Todas las peticiones protegidas usan la cookie HttpOnly emitida por el API. */
export async function apiFetch(url: string, init: RequestInit = {}) {
  const respuesta = await fetch(url, { ...init, credentials: 'include' })

  if (url === '/api/auth/me' && respuesta.ok) {
    const usuario = await respuesta.clone().json().catch(() => null)
    if (usuario?.id && usuario?.role) guardarUsuarioSesion(usuario as UsuarioSesion)
    // HU-07: con contraseña temporal no se navega a ningún otro lado.
    if (usuario?.debeCambiarPassword) irACambiarPassword()
  }

  if (respuesta.status === 401 || respuesta.status === 403) {
    const cuerpo = await respuesta.clone().json().catch(() => null)
    const mensaje: string = typeof cuerpo?.message === 'string' ? cuerpo.message : ''
    if (respuesta.status === 403 && /cambiar tu contraseña temporal/i.test(mensaje)) {
      irACambiarPassword()
      return respuesta
    }
    const bloqueo = /suspendida|desactivado/i.test(mensaje)
    if (respuesta.status === 401 || bloqueo) cerrarSesion(mensaje || undefined)
  }
  return respuesta
}

export const RUTA_CAMBIAR_PASSWORD = '/cambiar-password'

function irACambiarPassword() {
  if (window.location.pathname !== RUTA_CAMBIAR_PASSWORD) window.location.assign(RUTA_CAMBIAR_PASSWORD)
}

/** Pantalla de inicio de cada rol. */
export function destinoPorRol(rol: string | undefined) {
  if (rol === 'SUPERADMIN') return '/superadmin/empresas'
  if (rol === 'ADMINISTRADOR_EMPRESA') return '/admin/usuarios'
  return '/'
}

/** Usuario de la sesión actual (o null si no hay o no se puede leer). */
export function obtenerUsuarioSesion(): UsuarioSesion | null {
  try { return JSON.parse(sessionStorage.getItem(CLAVE_USUARIO) ?? 'null') } catch { return null }
}
