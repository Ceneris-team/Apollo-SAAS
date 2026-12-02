import { aplicarTema } from './tema'

const CLAVE_AVISO = 'avisoLogin'
const CLAVE_USUARIO = 'apollo-usuario-sesion'
export const RUTA_CAMBIAR_PASSWORD = '/cambiar-password'
export const RUTA_PERFIL = '/perfil'

export const NOMBRE_ROL: Record<string, string> = {
  SUPERADMIN: 'Superadministrador',
  ADMINISTRADOR_EMPRESA: 'Administrador de empresa',
  SUPERVISOR: 'Supervisor',
  TRABAJADOR: 'Trabajador',
}

let refreshEnCurso: Promise<boolean> | null = null
let versionSesion = 0

export interface UsuarioSesion {
  id: string
  email: string | null
  username: string
  role: string
  tenantId: string | null
  companySubdomain: string | null
  debeCambiarPassword: boolean
  /** HT-08: marca de la empresa del usuario (cabecera y tema); null para el superadmin. */
  empresa?: EmpresaSesion | null
}

export interface EmpresaSesion {
  razonSocial: string
  logoUrl: string | null
  colorPrimario: string | null
  colorAcento: string | null
}

export function cerrarSesion(aviso?: string) {
  try {
    sessionStorage.removeItem(CLAVE_USUARIO)
    if (aviso) sessionStorage.setItem(CLAVE_AVISO, aviso)
  } catch {
    /* almacenamiento no disponible */
  }
  aplicarTema(null)
  void fetch('/api/auth/logout', { method: 'POST', credentials: 'include' })
    .catch(() => undefined)
    .finally(() => window.location.assign('/login'))
}

/** Guarda solo los datos públicos de la sesión; la credencial vive en cookie HttpOnly. */
export function guardarUsuarioSesion(usuario: UsuarioSesion) {
  try {
    sessionStorage.setItem(CLAVE_USUARIO, JSON.stringify(usuario))
  } catch {
    /* almacenamiento no disponible */
  }
  aplicarTema(usuario.empresa)
}

export function tomarAvisoLogin() {
  let aviso: string | null = null
  try {
    aviso = sessionStorage.getItem(CLAVE_AVISO)
    sessionStorage.removeItem(CLAVE_AVISO)
  } catch {
    /* nada */
  }
  return aviso
}

/** Todas las peticiones protegidas usan la cookie HttpOnly emitida por el API. */
export async function apiFetch(url: string, init: RequestInit = {}) {
  const versionSolicitud = versionSesion
  let respuesta = await fetch(url, { ...init, credentials: 'include' })

  if (respuesta.status === 401 && respuesta.headers.get('X-Auth-Refresh') === 'required') {
    const renovada = versionSolicitud < versionSesion || (await renovarSesion())
    if (renovada) respuesta = await fetch(url, { ...init, credentials: 'include' })
  }

  if (url === '/api/auth/me' && respuesta.ok) {
    const usuario = normalizarUsuarioSesion(
      await respuesta
        .clone()
        .json()
        .catch(() => null),
    )
    if (usuario) {
      guardarUsuarioSesion(usuario)
    }
  }

  if (respuesta.status === 401 || respuesta.status === 403) {
    const cuerpo = await respuesta
      .clone()
      .json()
      .catch(() => null)
    const mensaje: string = typeof cuerpo?.message === 'string' ? cuerpo.message : ''
    if (respuesta.status === 403 && /debes cambiar tu contraseña temporal/i.test(mensaje)) {
      irACambiarPassword()
      return respuesta
    }
    const bloqueo = /suspendida|desactivado/i.test(mensaje)
    if (respuesta.status === 401 || bloqueo) {
      // «Tu sesión expiró» solo tiene sentido si esta pestaña tenía una sesión;
      // quien entra por primera vez va al login sin aviso. Los bloqueos
      // (empresa suspendida, usuario desactivado) se avisan siempre.
      const teniaSesion = obtenerUsuarioSesion() !== null
      cerrarSesion(bloqueo || teniaSesion ? mensaje || undefined : undefined)
    }
  }
  return respuesta
}

function renovarSesion() {
  if (!refreshEnCurso) {
    const renovar = () =>
      fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' }).then((respuesta) => {
        if (!respuesta.ok) return false
        versionSesion += 1
        return true
      })
    refreshEnCurso = renovar()
      .catch(() => false)
      .finally(() => {
        refreshEnCurso = null
      })
  }
  return refreshEnCurso
}

/** Usuario de la sesión actual (o null si no hay o no se puede leer). */
export function obtenerUsuarioSesion(): UsuarioSesion | null {
  try {
    return JSON.parse(sessionStorage.getItem(CLAVE_USUARIO) ?? 'null')
  } catch {
    return null
  }
}

function normalizarUsuarioSesion(valor: unknown): UsuarioSesion | null {
  if (typeof valor !== 'object' || valor === null) return null
  const usuario = valor as Record<string, unknown>
  const id = usuario.id
  const username = usuario.username ?? usuario.usuario
  const role = usuario.role ?? usuario.rol
  const tenantId = usuario.tenantId !== undefined ? usuario.tenantId : usuario.empresaId
  const debeCambiarPassword = usuario.debeCambiarPassword
  if (
    typeof id !== 'string' ||
    typeof username !== 'string' ||
    typeof role !== 'string' ||
    typeof debeCambiarPassword !== 'boolean'
  ) {
    return null
  }
  if (tenantId !== null && typeof tenantId !== 'string') return null

  return {
    id,
    email: typeof usuario.email === 'string' ? usuario.email : null,
    username,
    role,
    tenantId: typeof tenantId === 'string' ? tenantId : null,
    companySubdomain:
      typeof usuario.companySubdomain === 'string' ? usuario.companySubdomain : null,
    debeCambiarPassword,
    empresa: normalizarEmpresaSesion(usuario.empresa),
  }
}

function normalizarEmpresaSesion(valor: unknown): EmpresaSesion | null {
  if (typeof valor !== 'object' || valor === null) return null
  const empresa = valor as Record<string, unknown>
  if (typeof empresa.razonSocial !== 'string') return null
  return {
    razonSocial: empresa.razonSocial,
    logoUrl: typeof empresa.logoUrl === 'string' ? empresa.logoUrl : null,
    colorPrimario: typeof empresa.colorPrimario === 'string' ? empresa.colorPrimario : null,
    colorAcento: typeof empresa.colorAcento === 'string' ? empresa.colorAcento : null,
  }
}

export function destinoPorRol(rol: string | undefined) {
  if (rol === 'SUPERVISOR') return '/supervisor/capacitaciones'
  if (rol === 'SUPERADMIN') return '/superadmin/empresas'
  if (rol === 'ADMINISTRADOR_EMPRESA') return '/admin/usuarios'
  if (rol === 'TRABAJADOR') return '/mis-capacitaciones'
  return '/login'
}

function irACambiarPassword() {
  if (window.location.pathname !== RUTA_CAMBIAR_PASSWORD) {
    window.location.assign(RUTA_CAMBIAR_PASSWORD)
  }
}
