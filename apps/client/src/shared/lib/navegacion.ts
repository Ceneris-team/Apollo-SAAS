import { useSyncExternalStore, type MouseEvent } from 'react'

function suscribir(notificar: () => void) {
  window.addEventListener('popstate', notificar)
  return () => window.removeEventListener('popstate', notificar)
}

function rutaActual() {
  return window.location.pathname.replace(/\/+$/, '') || '/'
}

export function useRutaActual() {
  return useSyncExternalStore(suscribir, rutaActual)
}

export function navegarEnAplicacion(destino: string) {
  if (destino === window.location.pathname + window.location.search + window.location.hash) return
  window.history.pushState(null, '', destino)
  window.dispatchEvent(new PopStateEvent('popstate'))
}

export function abrirEnAplicacion(evento: MouseEvent<HTMLAnchorElement>) {
  if (evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey)
    return
  evento.preventDefault()
  const { pathname, search, hash } = evento.currentTarget
  navegarEnAplicacion(pathname + search + hash)
}
