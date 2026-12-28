import { aplicarTema } from './tema'
import { esRol, INICIO } from './espacios'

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

let refreshEnCurso: Promise<Response> | null = null
let versionSesion = 0
const respuestasConRedireccion = new WeakSet<Response>()

export function seInicioRedireccionSesion(respuesta: Response) {
  return respuestasConRedireccion.has(respuesta)
}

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

/**
 * DEF-183 (HU-20 · CA1): consultas GET que la app lanza al arrancar, antes de que
 * exista la pantalla que las necesita. Con 4G lento cada ida y vuelta eran cientos
 * de milisegundos en fila; así viajan en paralelo con la descarga de la app. Quien
 * las necesita las recoge sin enterarse: lo hace `apiFetch` por la dirección.
 */
/*
 * Diez segundos: lo que tarda la app en arrancar y montar la pantalla. Dentro de esa
 * ventana la respuesta sirve a quien pida la misma dirección —la ventana del curso
 * repite la consulta de su pantalla—, y después se descarta para no dar datos viejos.
 */
const VIDA_PRECARGA_MS = 10_000
const precargas = new Map<string, { respuesta: Promise<Response>; en: number }>()

/*
 * index.html pide las consultas del visor antes de que exista este módulo (así viajan
 * con la descarga de la app, no después). Se recogen aquí al arrancar.
 */
const delArranque = (window as Window & { __apolloPrecargas?: Record<string, Promise<Response>> })
  .__apolloPrecargas
if (delArranque)
  for (const [url, respuesta] of Object.entries(delArranque))
    precargas.set(url, { respuesta, en: Date.now() })

export function precargarApi(url: string, init: RequestInit = {}) {
  const previa = precargas.get(url)
  if (previa) return previa.respuesta
  // Un fallo aquí no es un error de la pantalla: se descarta y se pide de nuevo.
  const respuesta = apiFetch(url, init, { sinPrecarga: true })
  respuesta.catch(() => precargas.delete(url))
  precargas.set(url, { respuesta, en: Date.now() })
  return respuesta
}

function tomarPrecarga(url: string, init: RequestInit, sinPrecarga: boolean) {
  if (sinPrecarga || init.body || (init.method ?? 'GET') !== 'GET') return undefined
  const previa = precargas.get(url)
  if (!previa) return undefined
  if (Date.now() - previa.en > VIDA_PRECARGA_MS) {
    precargas.delete(url)
    return undefined
  }
  // La sesión se recoge una sola vez: las siguientes revisiones son para saber si sigue viva.
  if (url === '/api/auth/me') precargas.delete(url)
  // Siempre una copia: el cuerpo original queda intacto para el siguiente que la pida.
  // Una respuesta con error (p. ej. la sesión caducó) se descarta: la pide apiFetch,
  // que sabe renovar la sesión y avisar.
  return previa.respuesta.then((r) => {
    if (!r.ok) {
      precargas.delete(url)
      return undefined
    }
    return r.clone()
  })
}

/** Todas las peticiones protegidas usan la cookie HttpOnly emitida por el API. */
export async function apiFetch(
  url: string,
  init: RequestInit = {},
  { sinPrecarga = false, redirigirSesion = true } = {},
) {
  // DEF-230: una escritura (p. ej. guardar el avance) deja viejo lo precargado al abrir.
  if ((init.method ?? 'GET').toUpperCase() !== 'GET') precargas.clear()
  const precargada = await tomarPrecarga(url, init, sinPrecarga)?.catch(() => undefined)
  // La sesión precargada sigue el flujo normal: abajo se guarda el usuario que trae.
  if (precargada && url !== '/api/auth/me') return precargada
  const versionSolicitud = versionSesion
  let respuesta = precargada ?? (await fetch(url, { ...init, credentials: 'include' }))

  if (respuesta.status === 401 && respuesta.headers.get('X-Auth-Refresh') === 'required') {
    const renovacion = versionSolicitud < versionSesion ? undefined : await renovarSesion()
    if (versionSolicitud < versionSesion) {
      respuesta = await fetch(url, { ...init, credentials: 'include' })
    } else if (renovacion && renovacion.status !== 401) {
      // Un error del servidor al renovar no invalida la sesión.
      respuesta = renovacion
    }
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

  if (respuesta.status === 403 || (redirigirSesion && respuesta.status === 401)) {
    const cuerpo = await respuesta
      .clone()
      .json()
      .catch(() => null)
    const mensaje: string = typeof cuerpo?.message === 'string' ? cuerpo.message : ''
    if (respuesta.status === 403 && /debes cambiar tu contraseña temporal/i.test(mensaje)) {
      respuestasConRedireccion.add(respuesta)
      irACambiarPassword()
      return respuesta
    }
    const bloqueo = /suspendida|desactivado/i.test(mensaje)
    if (respuesta.status === 401 || bloqueo) {
      // «Tu sesión expiró» solo tiene sentido si esta pestaña tenía una sesión;
      // quien entra por primera vez va al login sin aviso. Los bloqueos
      // (empresa suspendida, usuario desactivado) se avisan siempre.
      const teniaSesion = obtenerUsuarioSesion() !== null
      respuestasConRedireccion.add(respuesta)
      cerrarSesion(bloqueo || teniaSesion ? mensaje || undefined : undefined)
    }
  }
  return respuesta
}

function renovarSesion() {
  if (!refreshEnCurso) {
    const renovar = () => fetch('/api/auth/refresh', { method: 'POST', credentials: 'include' })
    const coordinada = navigator.locks
      ? navigator.locks.request('apollo-renovar-sesion', async () => {
          // Una pestaña que ya obtuvo el turno pudo haber actualizado la cookie compartida.
          const sesion = await fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
          return sesion.status === 401 ? renovar() : sesion
        })
      : renovar()
    refreshEnCurso = coordinada
      .then((respuesta) => {
        if (respuesta.ok) versionSesion += 1
        return respuesta
      })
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
  return esRol(rol) ? INICIO[rol] : '/login'
}

function irACambiarPassword() {
  if (window.location.pathname !== RUTA_CAMBIAR_PASSWORD) {
    window.location.assign(RUTA_CAMBIAR_PASSWORD)
  }
}
