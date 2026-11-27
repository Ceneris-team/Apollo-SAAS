import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { AppProviders } from './app/providers'
import { obtenerUsuarioSesion } from './shared/lib/sesion'
import { aplicarTema } from './shared/lib/tema'
// Inter servida desde el propio bundle (sin dependencias remotas): pesos 400, 500 y 600.
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import './index.css'

// HT-08: el tema de la empresa se aplica antes del primer render (sin parpadeo).
aplicarTema(obtenerUsuarioSesion()?.empresa)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppProviders>
      <App />
    </AppProviders>
  </StrictMode>,
)
