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
      return () => {
        video.removeAttribute('src')
        video.load()
      }
    }

    let activo = true
    let hls: Hls | undefined
    void import('hls.js')
      .then(({ default: HlsPlayer }) => {
        if (!activo) return
        if (!HlsPlayer.isSupported()) {
          setError('Este navegador no admite la reproducción HLS.')
          return
        }
        hls = new HlsPlayer({ startLevel: -1, abrEwmaDefaultEstimate: 500_000 })
        hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            setError('No se pudo reproducir el video. Comprueba tu conexión.')
            hls?.destroy()
          }
        })
        hls.loadSource(url)
        hls.attachMedia(video)
      })
      .catch(() => {
        if (activo) setError('No se pudo cargar el reproductor HLS.')
      })
    return () => {
      activo = false
      hls?.destroy()
    }
  }, [ref, url, tipo])

  return error
}
