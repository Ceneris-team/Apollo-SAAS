import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { AvanceVideoActualDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import {
  destinoBusqueda,
  ESPERA_REPORTE_MS,
  excedeSinGuardar,
  INTERVALO_REPORTE_MS,
  maximoTrasLectura,
  posicionInicial,
  REINTENTO_GUARDADO_MS,
  TOLERANCIA_BUSQUEDA,
  type Fragmento,
  type Lectura,
} from './bloqueoAdelanto'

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
  activo,
  fragmento,
  inicial,
  rutaAvance,
}: {
  ref: RefObject<HTMLVideoElement | null>
  /** El elemento <video> está montado con su fuente. */
  activo: boolean
  fragmento: Fragmento | null
  inicial: AvanceVideoActualDto | null
  rutaAvance: string
}) {
  const [maximo, setMaximo] = useState(0)
  const [completada, setCompletada] = useState(false)
  const [registra, setRegistra] = useState(true)
  const [mensajeRegistro, setMensajeRegistro] = useState('')
  const [aviso, setAviso] = useState<Aviso>(null)
  /** Pausado porque hay demasiado avance sin guardar (sin conexión o servidor caído). */
  const [esperandoGuardado, setEsperandoGuardado] = useState(false)
  /** Un reporte falló por red o servidor y queda avance por guardar: se reintenta solo. */
  const [reintentando, setReintentando] = useState(false)

  // Estado que leen los manejadores de eventos sin volver a suscribirse.
  const maximoRef = useRef(0)
  const completadaRef = useRef(false)
  const registraRef = useRef(true)
  const lecturaRef = useRef<Lectura>({ t: 0, reloj: 0 })
  const enviadoRef = useRef(0)
  const ultimoEnvioRef = useRef(0)
  const enVueloRef = useRef(false)
  const pendienteRef = useRef(false)
  /** Cargas del archivo: al renovar la fuente (firma nueva) se retoma donde iba. */
  const cargasRef = useRef(0)
  const iniciadoRef = useRef(false)
  /** Ya se avisó al servidor que empezó a reproducir: su reloj del avance está en marcha. */
  const relojRef = useRef(false)
  /** El video lo pausó el reproductor por falta de guardado (se reanuda al guardar). */
  const pausadoPorGuardadoRef = useRef(false)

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

  /** Hay más avance sin guardar del que el servidor aceptaría de una vez. */
  const debeEsperar = useCallback(
    () =>
      registraRef.current &&
      !completadaRef.current &&
      excedeSinGuardar(maximoRef.current, enviadoRef.current),
    [],
  )

  /**
   * `arrancar`: reporte sin avance al empezar a reproducir. El servidor solo
   * reconoce lo que cabe en el tiempo real desde su primer reporte (APO-409):
   * sin él, el primer reporte con avance sería rechazado.
   */
  const enviar = useCallback(
    async (salida = false, arrancar = false) => {
      if (!registraRef.current || completadaRef.current || !fragmento) {
        pausadoPorGuardadoRef.current = false
        setEsperandoGuardado(false)
        setReintentando(false)
        return
      }
      const segundo = redondear(Math.min(maximoRef.current, fragmento.finSeg))
      if (segundo <= enviadoRef.current && !arrancar) {
        setReintentando(false)
        return
      }
      // Al salir de la página se envía igual: después ya no habrá otra oportunidad.
      if (enVueloRef.current && !salida) {
        pendienteRef.current = true
        return
      }
      enVueloRef.current = true
      ultimoEnvioRef.current = performance.now()
      // Un reporte colgado no puede retener el avance: se corta y se reintenta.
      const corte = new AbortController()
      const espera = salida ? undefined : setTimeout(() => corte.abort(), ESPERA_REPORTE_MS)
      let fallo = false
      try {
        const r = await apiFetch(rutaAvance, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ segundo }),
          keepalive: salida,
          signal: salida ? undefined : corte.signal,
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
        } else if (!r.ok && r.status !== 400) {
          // 5xx, 429, sesión renovándose…: se reintenta solo.
          fallo = true
        }
      } catch {
        // Sin conexión o reporte colgado: se reintenta solo.
        fallo = true
      } finally {
        clearTimeout(espera)
        enVueloRef.current = false
        const esperar = debeEsperar()
        setEsperandoGuardado(esperar)
        // Aunque el video siga (o ya haya terminado), lo no guardado se reintenta:
        // si no, un fallo justo al final dejaría la sección sin completar.
        setReintentando(fallo && registraRef.current && !completadaRef.current)
        if (!esperar && pausadoPorGuardadoRef.current) {
          pausadoPorGuardadoRef.current = false
          void ref.current?.play().catch(() => undefined)
        }
        if (pendienteRef.current && !salida) {
          pendienteRef.current = false
          void enviar()
        }
      }
    },
    [fragmento, rutaAvance, ref, fijarMaximo, debeEsperar],
  )

  // Mientras haya avance sin guardar por un fallo, reintenta: con el video en pausa
  // o terminado ya no hay `timeupdate` que dispare los reportes.
  useEffect(() => {
    if (!esperandoGuardado && !reintentando) return
    const reintentar = () => void enviar()
    const intervalo = setInterval(reintentar, REINTENTO_GUARDADO_MS)
    window.addEventListener('online', reintentar)
    return () => {
      clearInterval(intervalo)
      window.removeEventListener('online', reintentar)
    }
  }, [esperandoGuardado, reintentando, enviar])

  useEffect(() => {
    const v = ref.current
    if (!activo || !v || !fragmento || !inicial) return
    v.disablePictureInPicture = true
    v.disableRemotePlayback = true
    v.setAttribute('controlslist', 'nodownload noplaybackrate noremoteplayback')

    const leer = () => ({ t: v.currentTime, reloj: performance.now() })

    const alCargar = () => {
      const recarga = cargasRef.current++ > 0
      const destino = recarga
        ? Math.min(Math.max(lecturaRef.current.t, fragmento.inicioSeg), maximoRef.current)
        : posicionInicial(maximoRef.current, completadaRef.current, fragmento)
      v.currentTime = destino
      lecturaRef.current = { t: destino, reloj: performance.now() }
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
      // Sin metadatos (la fuente se está renovando) el reloj marca 0: no es una lectura real.
      if (v.seeking || v.readyState < 1) return
      const actual = leer()
      const nuevo = maximoTrasLectura(lecturaRef.current, actual, maximoRef.current, fragmento)
      lecturaRef.current = actual
      if (nuevo > maximoRef.current) fijarMaximo(nuevo)
      if (debeEsperar()) {
        // Sin guardar no se sigue avanzando: el servidor no reconocería tanto de golpe.
        pausadoPorGuardadoRef.current = true
        v.pause()
        setEsperandoGuardado(true)
        void enviar()
        return
      }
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
      if (debeEsperar()) {
        pausadoPorGuardadoRef.current = true
        v.pause()
        setEsperandoGuardado(true)
        void enviar()
        return
      }
      lecturaRef.current = leer()
      if (v.currentTime >= fragmento.finSeg - 0.05) v.currentTime = fragmento.inicioSeg
      if (!relojRef.current) {
        relojRef.current = true
        void enviar(false, true)
      }
    }
    const sinMenu = (e: Event) => e.preventDefault()
    const alSalir = () => void enviar(true)
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') void enviar(true)
    }

    v.addEventListener('loadedmetadata', alCargar)
    if (v.readyState >= 1) alCargar()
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
      // DEF-165: al cerrar el reproductor (desmontar o cambiar de sección) sin que
      // haya salido la página, se guarda el último segundo visto antes de irse.
      void enviar(true)
    }
  }, [ref, activo, fragmento, inicial, enviar, fijarMaximo, debeEsperar])

  return {
    maximo,
    completada,
    registra,
    mensajeRegistro,
    aviso,
    esperandoGuardado,
    cerrarAviso: useCallback(() => setAviso(null), []),
  }
}
