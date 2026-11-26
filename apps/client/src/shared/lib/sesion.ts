const CLAVE_AVISO = 'avisoLogin'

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
    if (aviso) sessionStorage.setItem(CLAVE_AVISO, aviso)
  } catch { /* almacenamiento no disponible */ }
  void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    .catch(() => undefined)
    .finally(() => window.location.assign('/login'))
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

  if (respuesta.status === 401 || respuesta.status === 403) {
    const cuerpo = await respuesta.clone().json().catch(() => null)
    const mensaje: string = typeof cuerpo?.message === 'string' ? cuerpo.message : ''
    const bloqueo = /suspendida|desactivado/i.test(mensaje)
    if (respuesta.status === 401 || bloqueo) cerrarSesion(mensaje || undefined)
  }
  return respuesta
}
