import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { AvanceVideoDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import {
  destinoBusqueda,
  INTERVALO_REPORTE_MS,
  maximoTrasLectura,
  posicionInicial,
  TOLERANCIA_BUSQUEDA,
  type Fragmento,
  type Lectura,
} from './bloqueoAdelanto'

export interface AvanceInicial extends AvanceVideoDto {
  registra: boolean
}

export type Aviso = 'adelanto' | 'resincronizado' | null

const redondear = (s: number) => Math.round(s * 1000) / 1000

/**
 * HU-45: reproductor del trabajador. CA1: solo deja retroceder; cualquier
 * búsqueda más allá de lo visto (barra, teclado, controles del sistema o la
 * consola) vuelve al máximo visto. CA2: informa el avance al servidor, que es
 * quien lo valida; si lo rechaza, el reproductor vuelve a lo validado.
 */
export function useReproductorTrabajador({
  ref,
  url,
  fragmento,
  inicial,
  rutaAvance,
}: {
  ref: RefObject<HTMLVideoElement | null>
  url: string | null
  fragmento: Fragmento | null
  inicial: AvanceInicial | null
  rutaAvance: string
}) {
  const [maximo, setMaximo] = useState(0)
  const [completada, setCompletada] = useState(false)
  const [registra, setRegistra] = useState(true)
  const [mensajeRegistro, setMensajeRegistro] = useState('')
  const [aviso, setAviso] = useState<Aviso>(null)

  // Estado que leen los manejadores de eventos sin volver a suscribirse.
  const maximoRef = useRef(0)
  const completadaRef = useRef(false)
  const registraRef = useRef(true)
  const lecturaRef = useRef<Lectura>({ t: 0, reloj: 0 })
  const enviadoRef = useRef(0)
  const ultimoEnvioRef = useRef(0)
  const enVueloRef = useRef(false)
  const pendienteRef = useRef(false)
  const restaurarRef = useRef<{ t: number; reproducir: boolean } | null>(null)
  const iniciadoRef = useRef(false)

  const fijarMaximo = useCallback((valor: number) => {
    maximoRef.current = valor
    setMaximo(valor)
  }, [])

  // Avance guardado al abrir: se aplica una sola vez por cápsula.
  useEffect(() => {
    if (!inicial || !fragmento || iniciadoRef.current) return
    iniciadoRef.current = true
    const max = inicial.completada ? fragmento.finSeg : inicial.segundoMaximo
    fijarMaximo(max)
    enviadoRef.current = max
    completadaRef.current = inicial.completada
    setCompletada(inicial.completada)
    registraRef.current = inicial.registra
    setRegistra(inicial.registra)
  }, [inicial, fragmento, fijarMaximo])

  const enviar = useCallback(
    async (salida = false) => {
      if (!registraRef.current || completadaRef.current || !fragmento) return
      const segundo = redondear(Math.min(maximoRef.current, fragmento.finSeg))
      if (segundo <= enviadoRef.current) return
      // Al salir de la página se envía igual: después ya no habrá otra oportunidad.
      if (enVueloRef.current && !salida) {
        pendienteRef.current = true
        return
      }
      enVueloRef.current = true
      ultimoEnvioRef.current = performance.now()
      try {
        const r = await apiFetch(rutaAvance, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ segundo }),
          keepalive: salida,
        })
        const cuerpo = await r.json().catch(() => null)
        if (r.ok && cuerpo) {
          const validado = Number(cuerpo.segundoMaximo)
          enviadoRef.current = Math.max(enviadoRef.current, validado)
          if (cuerpo.completada) {
            completadaRef.current = true
            setCompletada(true)
            fijarMaximo(fragmento.finSeg)
          }
        } else if (r.status === 422 && cuerpo && Number.isFinite(Number(cuerpo.segundoMaximo))) {
          // CA2: el servidor solo reconoce hasta aquí; el reproductor se alinea.
          const validado = Number(cuerpo.segundoMaximo)
          enviadoRef.current = validado
          fijarMaximo(validado)
          const v = ref.current
          if (v && v.currentTime > validado + TOLERANCIA_BUSQUEDA) v.currentTime = validado
          setAviso('resincronizado')
        } else if (r.status === 403) {
          registraRef.current = false
          setRegistra(false)
          setMensajeRegistro(cuerpo?.message || 'Tu avance en este video ya no se registra.')
        }
        // Otros errores (red, 5xx): se reintenta en el siguiente reporte.
      } catch {
        // Sin conexión: el siguiente reporte lo vuelve a intentar.
      } finally {
        enVueloRef.current = false
        if (pendienteRef.current && !salida) {
          pendienteRef.current = false
          void enviar()
        }
      }
    },
    [fragmento, rutaAvance, ref, fijarMaximo],
  )

  // Fuente del video: se cambia a mano para conservar la posición al renovar la firma.
  useEffect(() => {
    const v = ref.current
    if (!v || !url) return
    if (v.currentSrc) restaurarRef.current = { t: v.currentTime, reproducir: !v.paused }
    v.src = url
  }, [ref, url])

  useEffect(() => {
    const v = ref.current
    if (!v || !fragmento) return
    v.disablePictureInPicture = true
    v.disableRemotePlayback = true
    v.setAttribute('controlslist', 'nodownload noplaybackrate noremoteplayback')

    const leer = () => ({ t: v.currentTime, reloj: performance.now() })

    const alCargar = () => {
      const restaurar = restaurarRef.current
      restaurarRef.current = null
      const destino = restaurar
        ? Math.min(restaurar.t, maximoRef.current)
        : posicionInicial(maximoRef.current, completadaRef.current, fragmento)
      v.currentTime = destino
      lecturaRef.current = { t: destino, reloj: performance.now() }
      if (restaurar?.reproducir) void v.play().catch(() => undefined)
    }

    const alBuscar = () => {
      const destino = destinoBusqueda(v.currentTime, maximoRef.current, fragmento)
      if (destino !== null) {
        if (v.currentTime > maximoRef.current) setAviso('adelanto')
        v.currentTime = destino
      }
      lecturaRef.current = { t: destino ?? v.currentTime, reloj: performance.now() }
    }

    const alAvanzar = () => {
      if (v.seeking) return
      const actual = leer()
      const nuevo = maximoTrasLectura(lecturaRef.current, actual, maximoRef.current, fragmento)
      lecturaRef.current = actual
      if (nuevo > maximoRef.current) fijarMaximo(nuevo)
      if (actual.t < fragmento.inicioSeg - 0.05) {
        v.currentTime = fragmento.inicioSeg
        return
      }
      if (actual.t >= fragmento.finSeg - 0.05) {
        // Fin del fragmento: el material puede seguir, la cápsula no.
        v.pause()
        if (actual.t > fragmento.finSeg) v.currentTime = fragmento.finSeg
        void enviar()
        return
      }
      if (performance.now() - ultimoEnvioRef.current >= INTERVALO_REPORTE_MS) void enviar()
    }

    const alTerminar = () => {
      // El archivo terminó antes del fin declarado (redondeos): cuenta como final.
      if (maximoRef.current >= v.currentTime - TOLERANCIA_BUSQUEDA)
        fijarMaximo(Math.max(maximoRef.current, fragmento.finSeg))
      void enviar()
    }

    const alPausar = () => void enviar()
    const alCambiarVelocidad = () => {
      if (v.playbackRate !== 1) v.playbackRate = 1
      if (v.defaultPlaybackRate !== 1) v.defaultPlaybackRate = 1
    }
    const alReproducir = () => {
      lecturaRef.current = leer()
      if (v.currentTime >= fragmento.finSeg - 0.05) v.currentTime = fragmento.inicioSeg
    }
    const sinMenu = (e: Event) => e.preventDefault()
    const alSalir = () => void enviar(true)
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') void enviar(true)
    }

    v.addEventListener('loadedmetadata', alCargar)
    v.addEventListener('seeking', alBuscar)
    v.addEventListener('timeupdate', alAvanzar)
    v.addEventListener('ended', alTerminar)
    v.addEventListener('pause', alPausar)
    v.addEventListener('ratechange', alCambiarVelocidad)
    v.addEventListener('play', alReproducir)
    v.addEventListener('contextmenu', sinMenu)
    window.addEventListener('pagehide', alSalir)
    document.addEventListener('visibilitychange', alOcultar)
    return () => {
      v.removeEventListener('loadedmetadata', alCargar)
      v.removeEventListener('seeking', alBuscar)
      v.removeEventListener('timeupdate', alAvanzar)
      v.removeEventListener('ended', alTerminar)
      v.removeEventListener('pause', alPausar)
      v.removeEventListener('ratechange', alCambiarVelocidad)
      v.removeEventListener('play', alReproducir)
      v.removeEventListener('contextmenu', sinMenu)
      window.removeEventListener('pagehide', alSalir)
      document.removeEventListener('visibilitychange', alOcultar)
    }
  }, [ref, fragmento, enviar, fijarMaximo])

  return {
    maximo,
    completada,
    registra,
    mensajeRegistro,
    aviso,
    cerrarAviso: useCallback(() => setAviso(null), []),
  }
}
