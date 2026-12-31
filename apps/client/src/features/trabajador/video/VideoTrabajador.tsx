import { useEffect, useMemo, useRef, useState } from 'react'
import { Info, RotateCcw, WifiOff, X } from 'lucide-react'
import type { AvanceVideoActualDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { Button } from '../../../shared/components/ui/Button'
import { useHlsPlayback } from '../../preguntas/useHlsPlayback'
import { useVideoCapsula } from '../../preguntas/useVideoConPreguntas'
import { fraccionVista } from './bloqueoAdelanto'
import { TarjetaPreguntaVideo } from './TarjetaPreguntaVideo'
import { usePreguntasVideo } from './usePreguntasVideo'
import { useReproductorTrabajador } from './useReproductorTrabajador'

const reloj = (seg: number) => {
  const s = Math.max(0, Math.floor(seg))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Lo que el trabajador ya vio de este video según el servidor. */
function useAvanceVideo(cursoId: string, capsulaId: string) {
  const [avance, setAvance] = useState<AvanceVideoActualDto | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let vivo = true
    setAvance(null)
    setError('')
    void apiFetch(`/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/avance`)
      .then(async (r) => {
        const cuerpo = await r.json().catch(() => null)
        if (!r.ok) throw new Error(cuerpo?.message || 'No se pudo cargar tu avance del video.')
        if (vivo) setAvance(cuerpo as AvanceVideoActualDto)
      })
      .catch((e: unknown) => {
        if (vivo)
          setError(e instanceof Error ? e.message : 'No se pudo cargar tu avance del video.')
      })
    return () => {
      vivo = false
    }
  }, [cursoId, capsulaId])
  return { avance, error }
}

/**
 * HU-45: video de una cápsula dentro del curso del trabajador. Solo deja
 * retroceder (CA1) y el servidor valida cada avance (CA2); la sección se completa
 * cuando el servidor confirma que vio el video hasta el final.
 * HU-46: se pausa en cada pregunta y no continúa hasta responderla bien.
 */
export function VideoTrabajador({
  cursoId,
  capsulaId,
  alCompletar,
}: {
  cursoId: string
  capsulaId: string
  alCompletar: () => void
}) {
  const { video, error } = useVideoCapsula(cursoId, capsulaId)
  const { avance, error: errorAvance } = useAvanceVideo(cursoId, capsulaId)
  const ref = useRef<HTMLVideoElement>(null)
  const preguntasVideo = usePreguntasVideo({
    ref,
    activo: video?.estado === 'LISTO' && !!video.url && !!avance,
    cursoId,
    capsulaId,
    inicioSeg: video?.inicioSeg,
  })
  // Sin las preguntas cargadas no se reproduce: no se sabría dónde pausar.
  const listo =
    video?.estado === 'LISTO' &&
    !!video.url &&
    !!avance &&
    !preguntasVideo.cargando &&
    !preguntasVideo.error
  const { activa } = preguntasVideo
  const reproduccion = useHlsPlayback(ref, listo ? video.url : null, listo ? video.tipo : null)
  const inicioSeg = video?.inicioSeg
  const finSeg = video?.finSeg
  const fragmento = useMemo(
    () => (inicioSeg !== undefined && finSeg !== undefined ? { inicioSeg, finSeg } : null),
    [inicioSeg, finSeg],
  )
  const { maximo, completada, registra, mensajeRegistro, aviso, esperandoGuardado, cerrarAviso } =
    useReproductorTrabajador({
      ref,
      activo: listo,
      fragmento,
      inicial: avance,
      rutaAvance: `/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/avance`,
    })

  useEffect(() => {
    if (completada) alCompletar()
  }, [completada, alCompletar])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(cerrarAviso, 4000)
    return () => clearTimeout(t)
  }, [aviso, cerrarAviso])

  const fallo = error || errorAvance
  if (fallo)
    return (
      <div role="alert" className="curso-panel">
        <p>{fallo}</p>
      </div>
    )
  if (preguntasVideo.error)
    return (
      <div role="alert" className="curso-panel space-y-3">
        <p>{preguntasVideo.error}</p>
        <button type="button" className="curso-boton" onClick={preguntasVideo.reintentarCarga}>
          <RotateCcw aria-hidden className="mr-1.5 inline size-4" />
          Reintentar
        </button>
      </div>
    )

  const visto = fragmento ? fraccionVista(maximo, fragmento) : 0
  return (
    <div className="flex flex-col gap-3">
      {/* La pregunta va sobre el video si el reproductor es ancho (56rem); si es angosto
          (teléfono o el modal del curso) va debajo, para que no quede recortada. */}
      <div className="@container/video curso-video relative flex flex-col gap-3">
        <div className="relative overflow-hidden rounded-ds-card bg-black">
          {listo ? (
            <video
              ref={ref}
              controls={!activa}
              preload="metadata"
              playsInline
              poster={video.thumbnailUrl ?? undefined}
              aria-label={`Video: ${video.capsula.titulo}`}
              className="aspect-video w-full bg-black"
            />
          ) : video?.estado === 'ERROR' ? (
            <div className="flex aspect-video items-center justify-center px-6 text-center text-sm text-white/80">
              {video.motivo || 'No se pudo procesar el video.'} Avísale al responsable del curso.
            </div>
          ) : (
            <div
              role="status"
              className="flex aspect-video items-center justify-center text-sm text-white/70"
            >
              {video?.estado === 'PROCESANDO' ? 'Preparando el video…' : 'Cargando video…'}
            </div>
          )}
          {esperandoGuardado && (
            <div
              role="alert"
              className="absolute inset-x-3 bottom-14 flex items-start gap-2 rounded-ds-control bg-black/85 px-3 py-2 text-[13px] text-white sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2"
            >
              <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                Pausamos el video porque no se pudo guardar tu avance. Revisa tu conexión: se
                reanuda cuando se guarde.
              </span>
            </div>
          )}
          {aviso && !esperandoGuardado && (
            <div
              role="status"
              className="absolute inset-x-3 top-3 flex items-start gap-2 rounded-ds-control bg-black/80 px-3 py-2 text-[13px] text-white sm:inset-x-auto sm:left-1/2 sm:-translate-x-1/2"
            >
              <Info aria-hidden className="mt-0.5 size-4 shrink-0" />
              <span>
                {aviso === 'adelanto'
                  ? 'Solo puedes retroceder a lo que ya viste. Sigue mirando para avanzar.'
                  : 'Retomamos desde lo último que se registró de tu avance.'}
              </span>
              <button
                type="button"
                onClick={cerrarAviso}
                aria-label="Cerrar aviso"
                className="ml-1 inline-flex size-8 shrink-0 items-center justify-center rounded hover:bg-white/15"
              >
                <X aria-hidden className="size-4" />
              </button>
            </div>
          )}
        </div>
        {/* DEF-180: la capa de la pregunta se ciñe a la caja del video (inset-0) y no
            a un 16:9 del ancho: en el modal del curso el video se encoge (DEF-86) y
            una capa de 16:9 sobresalía por debajo del panel, con «Responder»
            recortado y sin recibir el clic a 1366×768 y 1280×720. */}
        {activa && (
          <div className="curso-video-pregunta @4xl/video:absolute @4xl/video:inset-0 @4xl/video:flex @4xl/video:justify-center @4xl/video:overflow-y-auto @4xl/video:rounded-ds-card @4xl/video:bg-black/60 @4xl/video:p-6 @4xl/video:backdrop-blur-[2px] @4xl/video:[align-items:safe_center]">
            <p className="mb-2 text-center text-sm font-medium @4xl/video:hidden">
              Responde la pregunta para continuar el video.
            </p>
            <TarjetaPreguntaVideo
              key={activa.id}
              pregunta={activa}
              rutaRespuesta={`/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/preguntas/${activa.id}/respuesta`}
              alAcertar={preguntasVideo.continuar}
              alRepasar={preguntasVideo.repasar}
              className="w-full border border-ds-border @4xl/video:max-w-[28rem] @4xl/video:border-0 @4xl/video:shadow-ds-modal"
            />
          </div>
        )}
      </div>

      {/* DEF-210: el aviso va debajo y el video sigue en pantalla: es el mismo
          elemento que se vuelve a cargar al volver la señal o al reintentar. */}
      {reproduccion.error && (
        <div role="alert" className="flex shrink-0 flex-wrap items-center gap-3 text-sm">
          <p>{reproduccion.error}</p>
          <Button variante="outline" onClick={reproduccion.reintentar}>
            Reintentar video
          </Button>
        </div>
      )}

      {fragmento && avance && (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[13px] opacity-80">
            <span>{completada ? 'Video completo' : 'Visto hasta ahora'}</span>
            <span className="tabular-nums">
              {reloj(maximo - fragmento.inicioSeg)} /{' '}
              {reloj(fragmento.finSeg - fragmento.inicioSeg)}
            </span>
          </div>
          <div
            className="h-1.5 overflow-hidden rounded-full"
            style={{ backgroundColor: 'color-mix(in srgb, currentColor 15%, transparent)' }}
            role="progressbar"
            aria-label="Parte del video que ya viste"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(visto * 100)}
          >
            <div
              className="h-full rounded-full bg-primary transition-[width] duration-300"
              style={{ width: `${visto * 100}%` }}
            />
          </div>
        </div>
      )}

      {preguntasVideo.preguntas.length > 0 && (
        <p role="status" className="text-[13px] opacity-80">
          {activa
            ? 'Responde la pregunta para continuar el video.'
            : `Este video tiene ${preguntasVideo.preguntas.length} ${
                preguntasVideo.preguntas.length === 1 ? 'pregunta' : 'preguntas'
              } · respondidas ${preguntasVideo.resueltas.size}.`}
        </p>
      )}

      {!completada &&
        avance &&
        (registra ? (
          <p className="text-[13px] opacity-80">
            Mira el video completo para terminar la sección. Puedes retroceder, pero no adelantar
            más allá de lo que ya viste.
          </p>
        ) : (
          <p role="alert" className="text-[13px] opacity-80">
            {mensajeRegistro || 'Puedes ver este video, pero tu avance ya no se registra.'}
          </p>
        ))}
    </div>
  )
}

export default VideoTrabajador
