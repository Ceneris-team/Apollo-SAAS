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
  }

  if (respuesta.status === 401 || respuesta.status === 403) {
    const cuerpo = await respuesta.clone().json().catch(() => null)
    const mensaje: string = typeof cuerpo?.message === 'string' ? cuerpo.message : ''
    const bloqueo = /suspendida|desactivado/i.test(mensaje)
    // «Tu sesión expiró» solo tiene sentido si en esta pestaña hubo una sesión;
    // en la primera visita (sin sesión) se va al login sin aviso. La suspensión o
    // desactivación se avisa siempre.
    if (bloqueo) cerrarSesion(mensaje)
    else if (respuesta.status === 401) cerrarSesion(obtenerUsuarioSesion() ? mensaje || undefined : undefined)
  }
  return respuesta
}

/** Usuario de la sesión actual (o null si no hay o no se puede leer). */
export function obtenerUsuarioSesion(): UsuarioSesion | null {
  try { return JSON.parse(sessionStorage.getItem(CLAVE_USUARIO) ?? 'null') } catch { return null }
}
