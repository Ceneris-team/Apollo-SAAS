// HT-25: Sentry se inicializa antes que cualquier otro módulo.
import './instrument'
import * as Sentry from '@sentry/react'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppProviders } from './app/providers'
import { obtenerUsuarioSesion } from './shared/lib/sesion'
import { aplicarTema } from './shared/lib/tema'
import { ErrorInesperado } from './shared/components/ErrorInesperado'
// Fuentes servidas desde el propio bundle (sin dependencias remotas): Plus Jakarta Sans
// (variable) para toda la interfaz e Inter como respaldo.
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import './index.css'

// HT-08: el tema de la empresa se aplica antes del primer render (sin parpadeo).
aplicarTema(obtenerUsuarioSesion()?.empresa)

// HT-25: los errores de render los reporta el ErrorBoundary (y muestra un aviso en vez de una
// página en blanco); estos manejadores cubren los que React no deja llegar a ningún boundary.
createRoot(document.getElementById('root')!, {
  onUncaughtError: Sentry.reactErrorHandler(),
  onRecoverableError: Sentry.reactErrorHandler(),
}).render(
  <StrictMode>
    <Sentry.ErrorBoundary fallback={<ErrorInesperado />}>
      <AppProviders>
        <App />
      </AppProviders>
    </Sentry.ErrorBoundary>
  </StrictMode>,
)
