import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import type { VideoCapsulaDto, VideoMaterialDto } from '@apollo/shared/src/dtos/capsula.dto'
import { materialApi } from '../admin/capacitaciones/subidaMaterial'

export interface Marca {
  id: string
  segundo: number
}

/**
 * Primera pregunta sin responder cuyo momento ya llegó. Si el trabajador
 * adelanta el video más allá de una pregunta, esta lo detiene igual: no hay atajos.
 */
export function pausaPendiente(
  marcas: Marca[],
  respondidas: ReadonlySet<string>,
  t: number,
): Marca | null {
  let elegida: Marca | null = null
  for (const m of marcas)
    if (
      !respondidas.has(m.id) &&
      m.segundo <= t + 0.02 &&
      (!elegida || m.segundo < elegida.segundo)
    )
      elegida = m
  return elegida
}

/** Playlist HLS de una cápsula (espera el procesamiento y renueva las cookies firmadas). */
export function useVideoCapsula(cursoId: string, capsulaId: string | null) {
  const [video, setVideo] = useState<VideoCapsulaDto | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!capsulaId) {
      setVideo(null)
      setError('')
      return
    }
    let vivo = true
    let renovar: ReturnType<typeof setTimeout> | undefined
    const cargar = async () => {
      try {
        const v = await materialApi<VideoCapsulaDto>(
          `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/video`,
        )
        if (!vivo) return
        setVideo(v)
        setError('')
        const espera =
          v.estado === 'PROCESANDO'
            ? 5000
            : v.expiraEn
              ? Math.max(60_000, new Date(v.expiraEn).getTime() - Date.now() - 5 * 60_000)
              : 0
        if (espera) renovar = setTimeout(() => void cargar(), espera)
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudo cargar el video.')
      }
    }
    setVideo(null)
    void cargar()
    return () => {
      vivo = false
      clearTimeout(renovar)
    }
  }, [cursoId, capsulaId])
  return { video, error }
}

/** Video de origen por material, incluso cuando la pregunta está suelta en el banco. */
export function useVideoMaterial(cursoId: string, materialId: string | null) {
  const [video, setVideo] = useState<VideoMaterialDto | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!materialId) {
      setVideo(null)
      setError('')
      return
    }
    let vivo = true
    let renovar: ReturnType<typeof setTimeout> | undefined
    const cargar = async () => {
      try {
        const v = await materialApi<VideoMaterialDto>(
          `/api/capacitaciones/${cursoId}/materiales/${materialId}/video`,
        )
        if (!vivo) return
        setVideo(v)
        setError('')
        const espera =
          v.estado === 'PROCESANDO'
            ? 5000
            : v.expiraEn
              ? Math.max(60_000, new Date(v.expiraEn).getTime() - Date.now() - 5 * 60_000)
              : 0
        if (espera) renovar = setTimeout(() => void cargar(), espera)
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudo cargar el video.')
      }
    }
    setVideo(null)
    void cargar()
    return () => {
      vivo = false
      clearTimeout(renovar)
    }
  }, [cursoId, materialId])
  return { video, error }
}

/**
 * CA2 de HU-26: reproduce un fragmento [inicioSeg, finSeg] y se pausa exactamente
 * en cada pregunta anclada hasta que se responde. Se usa en la vista
 * «Probar como trabajador» y servirá para la ejecución del curso.
 */
export function useVideoConPreguntas(
  ref: RefObject<HTMLVideoElement | null>,
  marcas: Marca[],
  fragmento: { inicioSeg: number; finSeg: number } | null,
  /** HU-47: segundo donde quedó y preguntas que ya respondió. */
  inicial?: { segundo?: number; respondidas?: string[] },
) {
  const [activa, setActiva] = useState<Marca | null>(null)
  const [respondidas, setRespondidas] = useState<ReadonlySet<string>>(
    () => new Set(inicial?.respondidas),
  )
  // Se retoma una sola vez, al cargar el video.
  const retomar = useRef(inicial?.segundo)
  const [terminado, setTerminado] = useState(false)
  const [tiempo, setTiempo] = useState(0)
  // Copia que lee el bucle de reproducción sin volver a suscribirse (se actualiza junto con el estado).
  const respondidasRef = useRef<ReadonlySet<string>>(respondidas)

  const revisar = useCallback(() => {
    const v = ref.current
    if (!v || !fragmento) return
    const t = v.currentTime
    setTiempo(t)
    if (t < fragmento.inicioSeg - 0.05) {
      v.currentTime = fragmento.inicioSeg
      return
    }
    const pendiente = pausaPendiente(marcas, respondidasRef.current, t)
    if (pendiente) {
      v.pause()
      // Vuelve al segundo exacto: el reloj del navegador puede pasarse unas décimas.
      if (Math.abs(v.currentTime - pendiente.segundo) > 0.05) v.currentTime = pendiente.segundo
      setActiva((a) => (a?.id === pendiente.id ? a : pendiente))
      return
    }
    if (t >= fragmento.finSeg - 0.05) {
      v.pause()
      v.currentTime = fragmento.finSeg
      setTerminado(true)
    }
  }, [ref, marcas, fragmento])

  useEffect(() => {
    const v = ref.current
    if (!v || !fragmento) return
    let cuadro = 0
    // Mientras reproduce, revisa en cada cuadro (timeupdate llega solo ~4 veces por segundo).
    const bucle = () => {
      revisar()
      if (!v.paused) cuadro = requestAnimationFrame(bucle)
    }
    const alReproducir = () => {
      if (activa) {
        v.pause()
        return
      }
      if (v.currentTime >= fragmento.finSeg - 0.05) {
        v.currentTime = fragmento.inicioSeg
        setTerminado(false)
      }
      cancelAnimationFrame(cuadro)
      cuadro = requestAnimationFrame(bucle)
    }
    const alCargar = () => {
      const guardado = retomar.current
      retomar.current = undefined
      if (guardado !== undefined && guardado > fragmento.inicioSeg)
        v.currentTime = Math.min(guardado, fragmento.finSeg)
      else if (v.currentTime < fragmento.inicioSeg) v.currentTime = fragmento.inicioSeg
      setTiempo(v.currentTime)
    }
    v.addEventListener('play', alReproducir)
    v.addEventListener('seeked', revisar)
    v.addEventListener('timeupdate', revisar)
    v.addEventListener('loadedmetadata', alCargar)
    if (v.readyState >= 1) alCargar()
    return () => {
      cancelAnimationFrame(cuadro)
      v.removeEventListener('play', alReproducir)
      v.removeEventListener('seeked', revisar)
      v.removeEventListener('timeupdate', revisar)
      v.removeEventListener('loadedmetadata', alCargar)
    }
  }, [ref, fragmento, revisar, activa])

  const responder = useCallback(() => {
    if (!activa) return
    setRespondidas((r) => new Set(r).add(activa.id))
    respondidasRef.current = new Set(respondidasRef.current).add(activa.id)
    setActiva(null)
    void ref.current?.play().catch(() => undefined)
  }, [activa, ref])

  const reiniciar = useCallback(() => {
    setRespondidas(new Set())
    respondidasRef.current = new Set()
    setActiva(null)
    setTerminado(false)
    const v = ref.current
    if (v && fragmento) {
      v.pause()
      v.currentTime = fragmento.inicioSeg
    }
  }, [ref, fragmento])

  return { activa, respondidas, terminado, tiempo, responder, reiniciar }
}
