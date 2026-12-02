import { useEffect } from 'react'
import { apiFetch } from '../lib/sesion'

/** No renovar la sesión varias veces por un solo gesto o evento de teclado. */
const ESPERA_MINIMA_MS = 15_000

/**
 * Valida la cookie de sesión al entrar en una pantalla protegida y al volver
 * a usarla. Solo consulta ante actividad real: el chequeo no debe impedir que
 * la sesión expire después de 30 minutos sin actividad.
 */
export function useVigilanteSesion() {
  useEffect(() => {
    let ultimaRevision = 0
    let enCurso = false

    const revisar = async () => {
      if (enCurso) return
      enCurso = true
      ultimaRevision = Date.now()
      try {
        await apiFetch('/api/auth/me')
      } catch {
        // Sin red: se vuelve a comprobar en la siguiente actividad.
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
      window.removeEventListener('pointerdown', alInteractuar)
      window.removeEventListener('keydown', alInteractuar)
      window.removeEventListener('touchstart', alInteractuar)
      window.removeEventListener('scroll', alInteractuar)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    }
  }, [])
}
