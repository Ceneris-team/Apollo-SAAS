import { useEffect, useState, type RefObject } from 'react'
import type Hls from 'hls.js'

export type HlsPlaybackState = {
  error: string
  reintentar: () => void
}

/** Prioriza hls.js para aplicar ABR bajo demanda y usa HLS nativo solo como fallback. */
export function useHlsPlayback(
  ref: RefObject<HTMLVideoElement | null>,
  url: string | null,
  tipo: string | null,
): HlsPlaybackState {
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    const video = ref.current
    let activo = true
    setError('')
    if (!video || !url || !tipo) return

    if (tipo !== 'application/vnd.apple.mpegurl') {
      video.src = url
      return () => {
        video.removeAttribute('src')
        video.load()
      }
    }

    let hls: Hls | undefined
    let recuperarConexion: (() => void) | undefined
    let corteRecuperacion: number | undefined
    let reconexion: number | undefined

    const intentarRecuperarNativo = () => {
      if (!activo || !navigator.onLine) return
      video.load()
      void video.play().catch(() => undefined)
    }

    const recuperarDespuesDeCorte = () => {
      if (!activo || !navigator.onLine) return
      window.clearTimeout(corteRecuperacion)
      corteRecuperacion = window.setTimeout(() => {
        if (!activo || !navigator.onLine) return
        if (hls) hls.startLoad(-1)
        else intentarRecuperarNativo()
        corteRecuperacion = window.setTimeout(() => {
          if (activo && video.readyState < 2)
            setError('La reproducción se detuvo. Reintenta cargar el video.')
        }, 10_000)
      }, 8_000)
    }

    void import('hls.js')
      .then(({ default: HlsPlayer }) => {
        if (!activo) return
        if (!HlsPlayer.isSupported()) {
          if (!video.canPlayType('application/vnd.apple.mpegurl')) {
            setError('Este navegador no admite la reproducción HLS.')
            return
          }
          video.src = url
          video.addEventListener('waiting', recuperarDespuesDeCorte)
          video.addEventListener('stalled', recuperarDespuesDeCorte)
          video.addEventListener('online', intentarRecuperarNativo)
          window.addEventListener('online', intentarRecuperarNativo)
          recuperarConexion = intentarRecuperarNativo
          return
        }
        hls = new HlsPlayer({
          startLevel: 0,
          startPosition: -1,
          autoStartLoad: true,
          capLevelToPlayerSize: true,
          abrEwmaDefaultEstimate: 400_000,
          abrEwmaFastLive: 3,
          abrEwmaSlowLive: 9,
          abrBandWidthFactor: 0.6,
          abrBandWidthUpFactor: 0.15,
          maxStarvationDelay: 4,
          maxBufferLength: 30,
          backBufferLength: 30,
          maxLoadingDelay: 4,
        })
        hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) {
              setError('')
              hls?.startLoad(-1)
              window.clearTimeout(reconexion)
              reconexion = window.setTimeout(() => {
                if (!activo || !hls) return
                hls.startLoad(-1)
                if (data.details) setError('')
              }, 8_000)
              return
            }
            if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR) {
              setError('')
              try {
                hls?.recoverMediaError()
              } catch {
                setError('No se pudo recuperar la reproducción. Reintenta cargar el video.')
              }
              return
            }
            setError('No se pudo reproducir el video. Comprueba tu conexión y vuelve a intentarlo.')
          }
        })
        recuperarConexion = () => {
          if (!activo || !hls || !navigator.onLine) return
          hls.startLoad(-1)
        }
        window.addEventListener('online', recuperarConexion)
        hls.loadSource(url)
        hls.attachMedia(video)
        video.addEventListener('waiting', recuperarDespuesDeCorte)
        video.addEventListener('stalled', recuperarDespuesDeCorte)
      })
      .catch(() => {
        if (activo) setError('No se pudo cargar el reproductor HLS.')
      })
    return () => {
      activo = false
      window.clearTimeout(corteRecuperacion)
      window.clearTimeout(reconexion)
      if (recuperarConexion) window.removeEventListener('online', recuperarConexion)
      video.removeEventListener('waiting', recuperarDespuesDeCorte)
      video.removeEventListener('stalled', recuperarDespuesDeCorte)
      video.removeEventListener('online', intentarRecuperarNativo)
      hls?.destroy()
    }
  }, [ref, url, tipo, intento])

  return { error, reintentar: () => setIntento((valor) => valor + 1) }
}
