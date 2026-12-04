// HT-25: Sentry arranca antes que el resto de la app para capturar también los errores de inicio.
import * as Sentry from '@sentry/react'
import { obtenerUsuarioSesion } from './shared/lib/sesion'

const dsn = (import.meta.env.VITE_SENTRY_DSN as string | undefined)?.trim()

Sentry.init({
  dsn,
  // Sin DSN (desarrollo local) el SDK queda apagado y no envía nada.
  enabled: Boolean(dsn),
  environment: (import.meta.env.VITE_SENTRY_ENVIRONMENT as string | undefined)?.trim() || 'local',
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
