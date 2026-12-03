import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react'
import {
  CLAVE_MODO_TEMA,
  ContextoModoTema,
  normalizarModo,
  PREFERENCIA_OSCURA,
  type ModoTema,
} from '../../shared/lib/modoTema'

function leerPreferencia(): ModoTema {
  try {
    return normalizarModo(window.localStorage.getItem(CLAVE_MODO_TEMA))
  } catch {
    return 'system'
  }
}

export function ModoTemaProvider({ children }: { children: ReactNode }) {
  const [modo, setModo] = useState(leerPreferencia)
  const [sistemaOscuro, setSistemaOscuro] = useState(
    () => window.matchMedia(PREFERENCIA_OSCURA).matches,
  )
  const resuelto = modo === 'system' ? (sistemaOscuro ? 'dark' : 'light') : modo

  useEffect(() => {
    const consulta = window.matchMedia(PREFERENCIA_OSCURA)
    const sincronizarSistema = () => setSistemaOscuro(consulta.matches)
    const sincronizarPestanas = (evento: StorageEvent) => {
      if (evento.key === CLAVE_MODO_TEMA || evento.key === null) setModo(leerPreferencia())
    }
    consulta.addEventListener('change', sincronizarSistema)
    window.addEventListener('storage', sincronizarPestanas)
    sincronizarSistema()
    return () => {
      consulta.removeEventListener('change', sincronizarSistema)
      window.removeEventListener('storage', sincronizarPestanas)
    }
  }, [])

  useLayoutEffect(() => {
    const raiz = document.documentElement
    raiz.classList.toggle('light', resuelto === 'light')
    raiz.classList.toggle('dark', resuelto === 'dark')
  }, [resuelto])

  function cambiarModo(nuevoModo: ModoTema) {
    setModo(nuevoModo)
    try {
      window.localStorage.setItem(CLAVE_MODO_TEMA, nuevoModo)
    } catch {
      // La preferencia sigue activa en esta pestaña.
    }
  }

  return (
    <ContextoModoTema.Provider value={{ modo, resuelto, cambiarModo }}>
      {children}
    </ContextoModoTema.Provider>
  )
}
