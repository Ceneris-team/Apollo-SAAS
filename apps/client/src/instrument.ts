import { obtenerUsuarioSesion } from './shared/lib/sesion'

/**
 * HT-25: reporte de errores a Sentry.
 *
 * DEF-183 (HU-20 · CA1): el SDK son unos 30 KB comprimidos del paquete inicial y su
 * arranque ocupa el procesador justo cuando el trabajador espera la primera
 * diapositiva, así que se carga en cuanto el navegador queda libre, no antes.
 * Mientras tanto no se pierde nada: los errores de arranque se guardan aquí y se
 * envían en cuanto el SDK está listo.
 */
const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim()
const pendientes: unknown[] = []
let sdk: Promise<typeof import('@sentry/react')> | undefined

const alError = (e: ErrorEvent) => guardar(e.error ?? e.message)
const alRechazo = (e: PromiseRejectionEvent) => guardar(e.reason)
window.addEventListener('error', alError)
window.addEventListener('unhandledrejection', alRechazo)

function guardar(error: unknown) {
  // Suficiente para un arranque; si algo falla en bucle no se acumula sin límite.
  if (pendientes.length < 20) pendientes.push(error)
}

/** Carga el SDK (una sola vez), lo configura y envía lo que haya quedado pendiente. */
export function cargarSentry() {
  sdk ??= import('@sentry/react').then((Sentry) => {
    Sentry.init({
      dsn,
      // Sin DSN (desarrollo local) el SDK queda apagado y no envía nada.
      enabled: Boolean(dsn),
      environment:
        (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined)?.trim() || 'local',
      // Solo errores: sin tracing ni session replay (la HU no los pide y consumen cuota).
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
      },
      beforeSend(event) {
        // El contexto se lee al enviar: así siempre corresponde a la sesión vigente.
        const usuario = obtenerUsuarioSesion()
        if (usuario) {
          event.user = { id: usuario.id }
          event.tags = {
            ...event.tags,
            empresa_id: usuario.tenantId ?? 'plataforma',
            rol: usuario.role,
          }
        }
        // La query puede llevar términos de búsqueda con nombres de personas.
        if (event.request?.url) event.request.url = event.request.url.split('?')[0]
        return event
      },
    })
    window.removeEventListener('error', alError)
    window.removeEventListener('unhandledrejection', alRechazo)
    for (const error of pendientes.splice(0)) Sentry.captureException(error)
    return Sentry
  })
  return sdk
}

/** Reporta un error que React atrapó (ErrorBoundary o raíz). */
export function reportarError(error: unknown) {
  guardar(error)
  void cargarSentry()
}

/*
 * DEF-183: después de que la página termine de cargar, nunca antes: con 4G lento los
 * 30 KB del SDK le quitarían ancho de banda a la primera diapositiva, que es lo que
 * mide el CA1. Si para entonces ya hubo un error, `reportarError` lo adelanta.
 */
const ventana = window as Window & {
  requestIdleCallback?: (cb: () => void, opciones?: { timeout: number }) => number
}
const programarSentry = () => {
  if (ventana.requestIdleCallback)
    ventana.requestIdleCallback(() => void cargarSentry(), { timeout: 10_000 })
  else window.setTimeout(() => void cargarSentry(), 3000)
}
if (document.readyState === 'complete') programarSentry()
else window.addEventListener('load', programarSentry, { once: true })
