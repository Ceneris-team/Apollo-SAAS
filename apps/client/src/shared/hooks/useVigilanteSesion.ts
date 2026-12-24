import { useEffect, useState } from 'react'
import {
  apiFetch,
  destinoPorRol,
  obtenerUsuarioSesion,
  RUTA_CAMBIAR_PASSWORD,
  type UsuarioSesion,
} from '../lib/sesion'

/** No renovar la sesión varias veces por un solo gesto o evento de teclado. */
const ESPERA_MINIMA_MS = 15_000

/**
 * Valida la cookie de sesión al entrar en una pantalla protegida y al volver
 * a usarla. Solo consulta ante actividad real: el chequeo no debe impedir que
 * la sesión expire después de 30 minutos sin actividad.
 */
export function useVigilanteSesion() {
  const [estadoInicial, setEstadoInicial] = useState<'verificando' | 'lista' | 'error'>(
    'verificando',
  )
  const [usuario, setUsuario] = useState<UsuarioSesion | null>(null)

  useEffect(() => {
    let ultimaRevision = 0
    let enCurso = false
    let verificada = false
    let activa = true

    const revisar = async () => {
      if (enCurso) return
      enCurso = true
      ultimaRevision = Date.now()
      try {
        const respuesta = await apiFetch('/api/auth/me')
        // apiFetch ya inició el cierre y la redirección al login.
        if (respuesta.status === 401) return
        if (!respuesta.ok) {
          if (!verificada && activa) setEstadoInicial('error')
          return
        }

        const usuario = obtenerUsuarioSesion()
        if (!usuario) {
          if (!verificada && activa) setEstadoInicial('error')
          return
        }
        if (usuario.debeCambiarPassword && window.location.pathname !== RUTA_CAMBIAR_PASSWORD) {
          window.location.assign(RUTA_CAMBIAR_PASSWORD)
          return
        }
        if (!usuario.debeCambiarPassword && window.location.pathname === RUTA_CAMBIAR_PASSWORD) {
          window.location.assign(destinoPorRol(usuario.role))
          return
        }

        verificada = true
        if (activa) {
          setUsuario(usuario)
          setEstadoInicial('lista')
        }
      } catch {
        if (!verificada && activa) setEstadoInicial('error')
      } finally {
        enCurso = false
      }
    }

    const alInteractuar = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - ultimaRevision >= ESPERA_MINIMA_MS
      ) {
        void revisar()
      }
    }

    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'visible') void revisar()
    }

    void revisar()
    window.addEventListener('pointerdown', alInteractuar, { passive: true })
    window.addEventListener('keydown', alInteractuar)
    window.addEventListener('touchstart', alInteractuar, { passive: true })
    window.addEventListener('scroll', alInteractuar, { passive: true })
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    return () => {
      activa = false
      window.removeEventListener('pointerdown', alInteractuar)
      window.removeEventListener('keydown', alInteractuar)
      window.removeEventListener('touchstart', alInteractuar)
      window.removeEventListener('scroll', alInteractuar)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    }
  }, [])

  return { estado: estadoInicial, usuario }
}
