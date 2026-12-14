import { useEffect, useMemo, useRef, useState } from 'react'
import { Info, WifiOff, X } from 'lucide-react'
import type { AvanceVideoActualDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { useHlsPlayback } from '../../preguntas/useHlsPlayback'
import { useVideoCapsula } from '../../preguntas/useVideoConPreguntas'
import { fraccionVista } from './bloqueoAdelanto'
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
  const listo = video?.estado === 'LISTO' && !!video.url && !!avance
  const errorReproduccion = useHlsPlayback(ref, listo ? video.url : null, listo ? video.tipo : null)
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

  const fallo = error || errorAvance || errorReproduccion
  if (fallo)
    return (
      <p role="alert" className="curso-panel">
        {fallo}
      </p>
    )

  const visto = fragmento ? fraccionVista(maximo, fragmento) : 0
  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-ds-card bg-black">
        {listo ? (
          <video
            ref={ref}
            controls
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
              Pausamos el video porque no se pudo guardar tu avance. Revisa tu conexión: se reanuda
              cuando se guarde.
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
              className="ml-1 rounded p-0.5 hover:bg-white/15"
            >
              <X aria-hidden className="size-3.5" />
            </button>
          </div>
        )}
      </div>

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
