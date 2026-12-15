import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react'
import type { PreguntasVideoTrabajadorDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { pausaPendiente } from '../../preguntas/useVideoConPreguntas'
import { inicioFragmento } from './preguntasVideo'

type VideoWebkit = HTMLVideoElement & {
  webkitDisplayingFullscreen?: boolean
  webkitExitFullscreen?: () => void
}

/** La pregunta se muestra fuera del <video>: en pantalla completa no se vería. */
function salirDePantallaCompleta(v: HTMLVideoElement) {
  if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined)
  const w = v as VideoWebkit
  if (w.webkitDisplayingFullscreen) w.webkitExitFullscreen?.()
}

/**
 * HU-46 (CA1): pausa el video del trabajador en el segundo de cada pregunta que
 * aún no respondió bien y no lo deja continuar hasta que la responda. Play,
 * teclado, controles del sistema o adelantar: todo vuelve a la pregunta.
 */
export function usePreguntasVideo({
  ref,
  activo,
  cursoId,
  capsulaId,
  inicioSeg,
}: {
  ref: RefObject<HTMLVideoElement | null>
  /** El elemento <video> está montado con su fuente. */
  activo: boolean
  cursoId: string
  capsulaId: string
  inicioSeg: number | undefined
}) {
  const [datos, setDatos] = useState<PreguntasVideoTrabajadorDto | null>(null)
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [resueltas, setResueltas] = useState<ReadonlySet<string>>(new Set())
  const [activaId, setActivaId] = useState<string | null>(null)
  // Copias que leen los manejadores del video sin volver a suscribirse.
  const resueltasRef = useRef<ReadonlySet<string>>(resueltas)
  const activaRef = useRef<string | null>(null)

  useEffect(() => {
    let vivo = true
    setError('')
    void apiFetch(`/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/preguntas`)
      .then(async (r) => {
        const cuerpo = await r.json().catch(() => null)
        if (!r.ok || !cuerpo || !Array.isArray(cuerpo.preguntas))
          throw new Error(cuerpo?.message || 'No se pudieron cargar las preguntas del video.')
        if (!vivo) return
        const d = cuerpo as PreguntasVideoTrabajadorDto
        const ya = new Set(d.preguntas.filter((p) => p.resuelta).map((p) => p.id))
        resueltasRef.current = ya
        setResueltas(ya)
        setDatos(d)
      })
      .catch((e: unknown) => {
        if (vivo)
          setError(
            e instanceof Error ? e.message : 'No se pudieron cargar las preguntas del video.',
          )
      })
    return () => {
      vivo = false
    }
  }, [cursoId, capsulaId, recarga])

  const preguntas = useMemo(() => (datos?.registra ? datos.preguntas : []), [datos])
  const marcas = useMemo(() => preguntas.map(({ id, segundo }) => ({ id, segundo })), [preguntas])

  const fijarActiva = useCallback((id: string | null) => {
    activaRef.current = id
    setActivaId(id)
  }, [])

  useEffect(() => {
    const v = ref.current
    if (!activo || !v || !marcas.length) return
    let cuadro = 0

    const revisar = () => {
      if (v.readyState < 1) return
      const pendiente = pausaPendiente(marcas, resueltasRef.current, v.currentTime)
      if (!pendiente) return
      if (!v.paused) v.pause()
      // Vuelve al segundo exacto: el reloj del navegador puede pasarse unas décimas.
      if (Math.abs(v.currentTime - pendiente.segundo) > 0.05) v.currentTime = pendiente.segundo
      if (activaRef.current !== pendiente.id) {
        fijarActiva(pendiente.id)
        salirDePantallaCompleta(v)
      }
    }
    // Mientras reproduce revisa en cada cuadro: timeupdate llega solo ~4 veces por segundo.
    const bucle = () => {
      revisar()
      if (!v.paused) cuadro = requestAnimationFrame(bucle)
    }
    const alReproducir = () => {
      if (activaRef.current) {
        v.pause()
        return
      }
      cancelAnimationFrame(cuadro)
      cuadro = requestAnimationFrame(bucle)
    }

    v.addEventListener('play', alReproducir)
    v.addEventListener('seeked', revisar)
    v.addEventListener('timeupdate', revisar)
    v.addEventListener('loadedmetadata', revisar)
    // Al recargar la página puede retomar justo en una pregunta pendiente.
    revisar()
    if (!v.paused) cuadro = requestAnimationFrame(bucle)
    return () => {
      cancelAnimationFrame(cuadro)
      v.removeEventListener('play', alReproducir)
      v.removeEventListener('seeked', revisar)
      v.removeEventListener('timeupdate', revisar)
      v.removeEventListener('loadedmetadata', revisar)
    }
  }, [ref, activo, marcas, fijarActiva])

  /** Respondió bien: ya no pausa ahí y el video continúa. */
  const continuar = useCallback(() => {
    const id = activaRef.current
    if (!id) return
    const nuevas = new Set(resueltasRef.current).add(id)
    resueltasRef.current = nuevas
    setResueltas(nuevas)
    fijarActiva(null)
    void ref.current?.play().catch(() => undefined)
  }, [ref, fijarActiva])

  /** D3: vuelve al inicio del fragmento; al llegar de nuevo, la pregunta reaparece. */
  const repasar = useCallback(() => {
    const id = activaRef.current
    const v = ref.current
    if (!id || !v) return
    v.currentTime = inicioFragmento(marcas, id, inicioSeg ?? 0)
    fijarActiva(null)
    void v.play().catch(() => undefined)
  }, [ref, marcas, inicioSeg, fijarActiva])

  return {
    /** Mientras no carguen, el video no debe reproducirse: no se sabría dónde pausar. */
    cargando: !datos && !error,
    error,
    reintentarCarga: useCallback(() => setRecarga((n) => n + 1), []),
    preguntas,
    resueltas,
    activa: preguntas.find((p) => p.id === activaId) ?? null,
    continuar,
    repasar,
  }
}
