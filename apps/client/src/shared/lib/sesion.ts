const CLAVE_TOKEN = 'accessToken'
const CLAVE_USUARIO = 'usuario'
const CLAVE_AVISO = 'avisoLogin'

export interface UsuarioSesion {
  id: string
  email: string
  role: string
  tenantId: string | null
  companySubdomain: string | null
  debeCambiarPassword: boolean
}

function leer(clave: string, almacen: Storage = localStorage) {
  try { return almacen.getItem(clave) } catch { return null }
}

export function guardarSesion(accessToken: string, usuario: UsuarioSesion) {
  localStorage.setItem(CLAVE_TOKEN, accessToken)
  localStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario))
}

export function obtenerToken() {
  return leer(CLAVE_TOKEN)
}

export function cerrarSesion(aviso?: string) {
  try {
    localStorage.removeItem(CLAVE_TOKEN)
    localStorage.removeItem(CLAVE_USUARIO)
    localStorage.removeItem('refreshToken')
    if (aviso) sessionStorage.setItem(CLAVE_AVISO, aviso)
  } catch { /* almacenamiento no disponible */ }
  window.location.assign('/login')
}

/** Mensaje que dejó un cierre de sesión forzado (p. ej. empresa suspendida). Se lee una vez. */
export function tomarAvisoLogin() {
  const aviso = leer(CLAVE_AVISO, sessionStorage)
  try { sessionStorage.removeItem(CLAVE_AVISO) } catch { /* nada */ }
  return aviso
}

/**
 * fetch con el token de sesión. Si la API responde 401 (sesión inválida) o 403
 * por empresa suspendida/usuario desactivado, se cierra la sesión y se vuelve
 * al login mostrando el motivo.
 */
export async function apiFetch(url: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers)
  const token = obtenerToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  const respuesta = await fetch(url, { ...init, headers })

  if (respuesta.status === 401 || respuesta.status === 403) {
    const cuerpo = await respuesta.clone().json().catch(() => null)
    const mensaje: string = typeof cuerpo?.message === 'string' ? cuerpo.message : ''
    const bloqueado = /suspendida|desactivado/i.test(mensaje)
    if (respuesta.status === 401 || bloqueado) cerrarSesion(mensaje || undefined)
  }
  return respuesta
}

/** Usuario de la sesión actual (o null si no hay o no se puede leer). */
export function obtenerUsuarioSesion(): UsuarioSesion | null {
  try { return JSON.parse(leer(CLAVE_USUARIO) ?? 'null') } catch { return null }
}
