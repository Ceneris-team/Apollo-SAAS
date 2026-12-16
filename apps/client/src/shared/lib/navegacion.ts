import { useEffect, useSyncExternalStore, type MouseEvent } from 'react'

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

/** Pantallas con cambios sin guardar: cada una devuelve el aviso que hay que confirmar. */
const avisosDeSalida = new Set<() => string>()
// El `popstate` que dispara `navegarEnAplicacion` ya pasó por la confirmación.
let navegandoEnAplicacion = false

function confirmarSalida() {
  return [...avisosDeSalida].every((aviso) => window.confirm(aviso()))
}

export function navegarEnAplicacion(destino: string) {
  if (destino === window.location.pathname + window.location.search + window.location.hash) return
  if (!confirmarSalida()) return
  window.history.pushState(null, '', destino)
  navegandoEnAplicacion = true
  try {
    window.dispatchEvent(new PopStateEvent('popstate'))
  } finally {
    navegandoEnAplicacion = false
  }
}

export function abrirEnAplicacion(evento: MouseEvent<HTMLAnchorElement>) {
  if (evento.button !== 0 || evento.metaKey || evento.ctrlKey || evento.shiftKey || evento.altKey)
    return
  evento.preventDefault()
  const { pathname, search, hash } = evento.currentTarget
  navegarEnAplicacion(pathname + search + hash)
}

/**
 * Mientras `activo`, pide confirmar antes de dejar la pantalla: al cerrar o recargar la pestaña,
 * al usar los enlaces de la aplicación (menú, migas, pestañas) y con «Atrás» del navegador.
 */
export function useAvisoAlSalir(activo: boolean, mensaje: string) {
  useEffect(() => {
    if (!activo) return
    const aqui = window.location.pathname + window.location.search + window.location.hash
    const aviso = () => mensaje
    const alDescargar = (evento: BeforeUnloadEvent) => evento.preventDefault()
    // «Atrás» ya cambió la URL: si no confirma, se vuelve a la pantalla antes de que el
    // enrutador la lea (sus actualizaciones se aplican después de este evento).
    const alVolver = () => {
      if (navegandoEnAplicacion || window.confirm(mensaje)) return
      window.history.pushState(null, '', aqui)
    }
    avisosDeSalida.add(aviso)
    window.addEventListener('beforeunload', alDescargar)
    window.addEventListener('popstate', alVolver)
    return () => {
      avisosDeSalida.delete(aviso)
      window.removeEventListener('beforeunload', alDescargar)
      window.removeEventListener('popstate', alVolver)
    }
  }, [activo, mensaje])
}
