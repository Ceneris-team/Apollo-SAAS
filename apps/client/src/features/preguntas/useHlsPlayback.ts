import { useEffect, useState, type RefObject } from 'react'
import type Hls from 'hls.js'

/** Reproduce HLS de forma nativa cuando existe y con hls.js en otros navegadores. */
export function useHlsPlayback(
  ref: RefObject<HTMLVideoElement | null>,
  url: string | null,
  tipo: string | null,
) {
  const [error, setError] = useState('')

  useEffect(() => {
    const video = ref.current
    setError('')
    if (!video || !url || !tipo) return

    if (tipo !== 'application/vnd.apple.mpegurl') {
      video.src = url
      return () => {
        video.removeAttribute('src')
        video.load()
      }
    }

    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = url
      const recuperar = () => {
        if (!activo || !navigator.onLine) return
        video.src = url
        void video.play().catch(() => undefined)
      }
      const esperando = () => {
        if (navigator.onLine) window.setTimeout(recuperar, 8_000)
      }
      video.addEventListener('online', recuperar)
      video.addEventListener('waiting', esperando)
      window.addEventListener('online', recuperar)
      return () => {
        video.removeEventListener('online', recuperar)
        video.removeEventListener('waiting', esperando)
        window.removeEventListener('online', recuperar)
        video.removeAttribute('src')
        video.load()
      }
    }

    let activo = true
    let hls: Hls | undefined
    let recuperarConexion: (() => void) | undefined
    void import('hls.js')
      .then(({ default: HlsPlayer }) => {
        if (!activo) return
        if (!HlsPlayer.isSupported()) {
          setError('Este navegador no admite la reproducción HLS.')
          return
        }
        hls = new HlsPlayer({
          startLevel: 0,
          abrEwmaDefaultEstimate: 400_000,
          abrEwmaFastLive: 3,
          abrEwmaSlowLive: 9,
          maxBufferLength: 30,
          backBufferLength: 30,
          maxLoadingDelay: 4,
        })
        hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) {
              setError('')
              hls?.startLoad()
              window.setTimeout(() => {
                if (activo && hls) hls.startLoad(-1)
              }, 8_000)
              return
            }
            if (data.type === HlsPlayer.ErrorTypes.MEDIA_ERROR) {
              setError('')
              hls?.recoverMediaError()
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
      })
      .catch(() => {
        if (activo) setError('No se pudo cargar el reproductor HLS.')
      })
    return () => {
      activo = false
      if (recuperarConexion) window.removeEventListener('online', recuperarConexion)
      hls?.destroy()
    }
  }, [ref, url, tipo])

  return error
}
