import { useEffect, useRef, useState, type RefObject } from 'react'
import type Hls from 'hls.js'

export type HlsPlaybackState = {
  error: string
  reintentar: () => void
}

/** Espera antes de volver a pedir un video que se quedó sin datos. */
const ESPERA_RECARGA_MS = 8_000
/** Tras recargar, lo que se espera antes de avisar y volver a probar. */
const ESPERA_AVISO_MS = 10_000
const ESPERA_MAXIMA_MS = 30_000

const finReserva = (v: HTMLVideoElement) =>
  v.buffered.length ? v.buffered.end(v.buffered.length - 1) : 0

/**
 * Prioriza hls.js para aplicar ABR bajo demanda y usa HLS nativo solo como fallback.
 *
 * El `<video>` debe seguir en pantalla aunque haya `error`: la recuperación y
 * `reintentar` trabajan sobre ese mismo elemento (DEF-210).
 */
export function useHlsPlayback(
  ref: RefObject<HTMLVideoElement | null>,
  url: string | null,
  tipo: string | null,
): HlsPlaybackState {
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)
  /** Segundo al que hay que volver cuando el video termine de recargarse. */
  const pendienteRef = useRef<{ url: string; segundo: number } | null>(null)
  /** El usuario pulsó reintentar: al cargar, el video se reproduce. */
  const reproducirRef = useRef(false)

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

    if (pendienteRef.current?.url !== url) pendienteRef.current = null
    const reproducirAlCargar = reproducirRef.current
    reproducirRef.current = false

    let hls: Hls | undefined
    let conLista = false
    let recargar: () => void = () => undefined
    let vigilancia: number | undefined
    let reconexion: number | undefined
    let recargas = 0
    /**
     * La persona lo puso a reproducir: al recuperarse sigue solo. Se anota al pulsar y no
     * se deduce de `paused` al fallar, porque el navegador pausa el video por su cuenta.
     */
    let seguir = false

    const reproducir = () => void video.play().catch(() => undefined)

    /** Sin datos para seguir. En pausa y con metadatos no espera nada: no se toca. */
    const detenido = () =>
      !!video.error || (video.readyState < 3 && !(video.paused && video.readyState >= 1))

    /**
     * Recarga solo si, al cumplirse la espera, el video sigue detenido y no avanzó ni
     * recibió datos: recargar un video que ya sigue lo devolvía al inicio (DEF-211).
     */
    const vigilar = (espera: number) => {
      window.clearTimeout(vigilancia)
      const segundo = video.currentTime
      const reserva = finReserva(video)
      vigilancia = window.setTimeout(() => {
        vigilancia = undefined
        if (!activo) return
        if (!detenido()) {
          recargas = 0
          return
        }
        if (video.currentTime !== segundo || finReserva(video) > reserva) {
          vigilar(esperaSiguiente())
          return
        }
        if (recargas > 0) setError('La reproducción se detuvo. Reintenta cargar el video.')
        recargas++
        if (navigator.onLine) recargar()
        vigilar(esperaSiguiente())
      }, espera)
    }
    /**
     * El HLS nativo no informa cuánto lleva bajado de la primera carga: con señal débil
     * tarda más de 8 s y recargarla solo la haría empezar otra vez. Ya empezado el video sí
     * conviene recargar pronto: es lo que lo devuelve a una calidad más baja.
     */
    const esperaSiguiente = () => {
      if (!hls && !video.error && video.readyState === 0) return ESPERA_MAXIMA_MS
      return recargas ? Math.min(ESPERA_AVISO_MS * recargas, ESPERA_MAXIMA_MS) : ESPERA_RECARGA_MS
    }

    const alEsperar = () => {
      if (vigilancia === undefined) vigilar(esperaSiguiente())
    }
    const alFallar = () => vigilar(esperaSiguiente())
    const alReproducir = () => {
      seguir = true
    }
    const alPausar = () => {
      if (!video.error) seguir = false
    }
    const alSeguir = () => {
      if (seguir && video.paused) reproducir()
      window.clearTimeout(vigilancia)
      vigilancia = undefined
      recargas = 0
      setError('')
    }
    const alCargarMetadatos = () => {
      const segundo = pendienteRef.current?.segundo ?? 0
      pendienteRef.current = null
      if (video.currentTime < segundo - 1) video.currentTime = segundo
    }
    const alVolverLaSenal = () => {
      const estabaDetenido = detenido()
      // hls.js deja de pedir segmentos tras un corte aunque le quede reserva; el HLS
      // nativo se recarga entero, así que solo se toca si de verdad se detuvo.
      if (!hls && !estabaDetenido) return
      recargar()
      if (estabaDetenido) vigilar(esperaSiguiente())
    }

    /** Sin reproductor no hay nada que recargar: se vuelve a descargar entero. */
    const alVolverSinReproductor = () => {
      reproducirRef.current = !video.paused
      setIntento((valor) => valor + 1)
    }

    const vigilarVideo = () => {
      video.addEventListener('waiting', alEsperar)
      video.addEventListener('stalled', alEsperar)
      video.addEventListener('error', alFallar)
      video.addEventListener('play', alReproducir)
      video.addEventListener('pause', alPausar)
      video.addEventListener('playing', alSeguir)
      video.addEventListener('canplay', alSeguir)
      video.addEventListener('loadedmetadata', alCargarMetadatos)
      window.addEventListener('online', alVolverLaSenal)
      // Pudo pulsar reproducir mientras se descargaba hls.js: su «waiting» ya pasó y, sin
      // señal, no llega otro que avise (DEF-210).
      seguir = !video.paused
      if (seguir && video.readyState < 3) alEsperar()
    }

    void import('hls.js')
      .then(({ default: HlsPlayer }) => {
        if (!activo) return
        if (!HlsPlayer.isSupported()) {
          if (!video.canPlayType('application/vnd.apple.mpegurl')) {
            setError('Este navegador no admite la reproducción HLS.')
            return
          }
          recargar = () => {
            if (video.currentTime > 0) pendienteRef.current = { url, segundo: video.currentTime }
            video.load()
            if (seguir) reproducir()
          }
          vigilarVideo()
          video.src = url
          if (reproducirAlCargar) reproducir()
          return
        }
        hls = new HlsPlayer({
          startLevel: 0,
          startPosition: pendienteRef.current?.segundo ?? -1,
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
        recargar = () => {
          // Sin la primera lista no hay nada que reanudar: startLoad no la vuelve a pedir.
          if (conLista) hls?.startLoad(-1)
          else hls?.loadSource(url)
        }
        hls.on(HlsPlayer.Events.MANIFEST_PARSED, () => {
          conLista = true
        })
        hls.on(HlsPlayer.Events.ERROR, (_event, data) => {
          if (data.fatal) {
            if (data.type === HlsPlayer.ErrorTypes.NETWORK_ERROR) {
              if (conLista) recargar()
              window.clearTimeout(reconexion)
              reconexion = window.setTimeout(() => {
                if (activo) recargar()
              }, ESPERA_RECARGA_MS)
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
        vigilarVideo()
        hls.loadSource(url)
        hls.attachMedia(video)
        if (reproducirAlCargar) reproducir()
      })
      .catch(() => {
        if (!activo) return
        setError('No se pudo cargar el reproductor HLS.')
        window.addEventListener('online', alVolverSinReproductor)
      })
    return () => {
      activo = false
      window.clearTimeout(vigilancia)
      window.clearTimeout(reconexion)
      video.removeEventListener('waiting', alEsperar)
      video.removeEventListener('stalled', alEsperar)
      video.removeEventListener('error', alFallar)
      video.removeEventListener('play', alReproducir)
      video.removeEventListener('pause', alPausar)
      video.removeEventListener('playing', alSeguir)
      video.removeEventListener('canplay', alSeguir)
      video.removeEventListener('loadedmetadata', alCargarMetadatos)
      window.removeEventListener('online', alVolverLaSenal)
      window.removeEventListener('online', alVolverSinReproductor)
      hls?.destroy()
    }
  }, [ref, url, tipo, intento])

  return {
    error,
    reintentar: () => {
      const segundo = ref.current?.currentTime ?? 0
      if (url && segundo > 0) pendienteRef.current = { url, segundo }
      reproducirRef.current = true
      setIntento((valor) => valor + 1)
    },
  }
}
