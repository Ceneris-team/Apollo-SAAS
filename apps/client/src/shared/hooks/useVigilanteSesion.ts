import { useEffect } from 'react'
import { apiFetch, obtenerToken } from '../lib/sesion'

/** Cada cuánto se revisa la sesión mientras la pestaña está visible. */
const INTERVALO_MS = 60_000
/** Al volver a la pestaña, no repetir la revisión si hubo una hace menos de esto. */
const ESPERA_MINIMA_MS = 15_000

/**
 * Revisa periódicamente que la sesión siga siendo válida (`GET /api/auth/me`).
 * Si la API responde que el usuario fue desactivado, que su empresa está
 * suspendida o que la sesión ya no vale (p. ej. contraseña restablecida),
 * `apiFetch` cierra la sesión y lleva al login con el motivo.
 *
 * Para no consumir de más:
 * - solo corre si hay sesión;
 * - no consulta con la pestaña oculta (el temporizador se detiene);
 * - al volver a la pestaña revisa enseguida, salvo que lo haya hecho hace < 15 s;
 * - nunca hay dos consultas en curso a la vez.
 */
export function useVigilanteSesion() {
  useEffect(() => {
    if (!obtenerToken()) return

    let ultima = 0
    let enCurso = false
    let temporizador: number | undefined

    const revisar = async () => {
      if (enCurso || !obtenerToken()) return
      enCurso = true
      ultima = Date.now()
      try {
        await apiFetch('/api/auth/me')
      } catch {
        // Sin red: se reintenta en la próxima vuelta, sin cerrar la sesión.
      } finally {
        enCurso = false
      }
    }

    const programar = () => {
      window.clearInterval(temporizador)
      temporizador = window.setInterval(revisar, INTERVALO_MS)
    }

    const alCambiarVisibilidad = () => {
      if (document.visibilityState === 'hidden') {
        window.clearInterval(temporizador)
        temporizador = undefined
        return
      }
      if (Date.now() - ultima >= ESPERA_MINIMA_MS) void revisar()
      programar()
    }

    void revisar()
    if (document.visibilityState === 'visible') programar()
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    return () => {
      window.clearInterval(temporizador)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
    }
  }, [])
}
