// HT-25: el reporte de errores se prepara antes que cualquier otro módulo.
import { reportarError } from './instrument'
import { Component, StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppProviders } from './app/providers'
import { obtenerUsuarioSesion } from './shared/lib/sesion'
import { aplicarTema } from './shared/lib/tema'
import { ErrorInesperado } from './shared/components/ErrorInesperado'
// Fuentes servidas desde el propio bundle (sin dependencias remotas): Plus Jakarta Sans
// (variable) para toda la interfaz e Inter como respaldo.
// DEF-183: de Inter solo el subconjunto latino. Los de cirílico, griego y vietnamita no
// se usan en la interfaz y sus @font-face engordaban el CSS que bloquea el primer pintado.
import '@fontsource-variable/plus-jakarta-sans'
import '@fontsource/inter/latin-400.css'
import '@fontsource/inter/latin-500.css'
import '@fontsource/inter/latin-600.css'
import './index.css'

// HT-08: el tema de la empresa se aplica antes del primer render (sin parpadeo).
aplicarTema(obtenerUsuarioSesion()?.empresa)

/**
 * HT-25: muestra un aviso en vez de una página en blanco y reporta el error.
 * DEF-183: no depende del SDK de Sentry, que se carga cuando el navegador queda libre.
 */
class LimiteDeError extends Component<{ children: ReactNode }, { fallo: boolean }> {
  state = { fallo: false }
  static getDerivedStateFromError() {
    return { fallo: true }
  }
  componentDidCatch(error: unknown) {
    reportarError(error)
  }
  render() {
    return this.state.fallo ? <ErrorInesperado /> : this.props.children
  }
}

// HT-25: estos manejadores cubren los errores que React no deja llegar a ningún boundary.
createRoot(document.getElementById('root')!, {
  onUncaughtError: (error) => reportarError(error),
  onRecoverableError: (error) => reportarError(error),
}).render(
  <StrictMode>
    <LimiteDeError>
      <AppProviders>
        <App />
      </AppProviders>
    </LimiteDeError>
  </StrictMode>,
)
