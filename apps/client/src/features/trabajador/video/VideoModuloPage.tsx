import { useEffect, useMemo, useRef, useState } from 'react'
import { ArrowLeft, Check, Info, X } from 'lucide-react'
import type { VideoMiCapsulaDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { TrabajadorLayout } from '../../../shared/components/layout/TrabajadorLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { apiFetch } from '../../../shared/lib/sesion'
import { fraccionVista } from './bloqueoAdelanto'
import { useReproductorTrabajador } from './useReproductorTrabajador'

const reloj = (seg: number) => {
  const s = Math.max(0, Math.floor(seg))
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`
}

/** Video de la cápsula con su URL firmada, que se renueva sola antes de vencer. */
function useVideoTrabajador(cursoId: string, capsulaId: string) {
  const [video, setVideo] = useState<VideoMiCapsulaDto | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let vivo = true
    let renovar: ReturnType<typeof setTimeout> | undefined
    const cargar = async () => {
      try {
        const r = await apiFetch(`/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/video`)
        const cuerpo = await r.json().catch(() => null)
        if (!vivo) return
        if (!r.ok) throw new Error(cuerpo?.message || 'No se pudo cargar el video.')
        const v = cuerpo as VideoMiCapsulaDto
        // Al renovar solo cambia la URL: el avance vigente lo lleva el reproductor.
        setVideo((previo) => (previo ? { ...previo, url: v.url, expiraEn: v.expiraEn } : v))
        setError('')
        renovar = setTimeout(
          () => void cargar(),
          Math.max(60_000, new Date(v.expiraEn).getTime() - Date.now() - 5 * 60_000),
        )
      } catch (e) {
        if (vivo) setError(e instanceof Error ? e.message : 'No se pudo cargar el video.')
      }
    }
    void cargar()
    return () => {
      vivo = false
      clearTimeout(renovar)
    }
  }, [cursoId, capsulaId])
  return { video, error }
}

/**
 * HU-45: módulo de video del trabajador. Solo deja retroceder (CA1) y el servidor
 * valida cada avance (CA2); el módulo se completa al llegar al final.
 */
export function VideoModuloPage({ cursoId, capsulaId }: { cursoId: string; capsulaId: string }) {
  const { video, error } = useVideoTrabajador(cursoId, capsulaId)
  const ref = useRef<HTMLVideoElement>(null)
  const inicioSeg = video?.inicioSeg
  const finSeg = video?.finSeg
  const fragmento = useMemo(
    () => (inicioSeg !== undefined && finSeg !== undefined ? { inicioSeg, finSeg } : null),
    [inicioSeg, finSeg],
  )
  const { maximo, completada, registra, mensajeRegistro, aviso, cerrarAviso } =
    useReproductorTrabajador({
      ref,
      url: video?.url ?? null,
      fragmento,
      // Fijo tras la primera carga: al renovar la firma solo cambia la URL.
      inicial: video?.avance ?? null,
      rutaAvance: `/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/avance`,
    })

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(cerrarAviso, 4000)
    return () => clearTimeout(t)
  }, [aviso, cerrarAviso])

  const volver = `/trabajador/capacitaciones/${cursoId}`
  const visto = fragmento ? fraccionVista(maximo, fragmento) : 0
  const duracion = fragmento ? fragmento.finSeg - fragmento.inicioSeg : 0

  return (
    <TrabajadorLayout ancho>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[13px] text-ds-text-secondary">Módulo de video</p>
            <h1 className="break-words text-[22px] font-bold leading-8 tracking-[-0.02em] text-ds-text">
              {video?.capsula.titulo ?? 'Cargando…'}
            </h1>
          </div>
          <Button asChild variante="outline">
            <a href={volver}>
              <ArrowLeft aria-hidden />
              Volver al curso
            </a>
          </Button>
        </div>

        {error ? (
          <Alerta>{error}</Alerta>
        ) : (
          <>
            <div className="relative overflow-hidden rounded-ds-card bg-black">
              <video
                ref={ref}
                controls
                preload="metadata"
                playsInline
                aria-label={video ? `Video: ${video.capsula.titulo}` : 'Video'}
                className="aspect-video w-full bg-black"
              />
              {!video && (
                <div className="absolute inset-0 flex items-center justify-center text-sm text-white/70">
                  Cargando video…
                </div>
              )}
              {aviso && (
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

            {fragmento && (
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between text-[13px] text-ds-text-secondary">
                  <span>{completada ? 'Video completo' : 'Visto hasta ahora'}</span>
                  <span className="tabular-nums">
                    {reloj(maximo - fragmento.inicioSeg)} / {reloj(duracion)}
                  </span>
                </div>
                <div
                  className="h-2 overflow-hidden rounded-full bg-ds-secondary-hover"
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

            {completada ? (
              <div className="flex flex-wrap items-center gap-4 rounded-ds-card bg-ds-active-bg p-5">
                <span
                  aria-hidden
                  className="grid size-10 shrink-0 place-items-center rounded-full bg-ds-surface text-ds-active"
                >
                  <Check className="size-5" />
                </span>
                <p className="min-w-0 flex-1 text-[15px] font-semibold text-ds-text">
                  Completaste este módulo. Puedes volver a verlo cuando quieras.
                </p>
                <Button asChild>
                  <a href={volver}>Continuar con el curso</a>
                </Button>
              </div>
            ) : !registra ? (
              <Alerta>
                {mensajeRegistro || 'Puedes ver este video, pero tu avance ya no se registra.'}
              </Alerta>
            ) : (
              <p className="text-[13px] text-ds-text-secondary">
                Mira el video completo para terminar el módulo. Puedes retroceder, pero no adelantar
                más allá de lo que ya viste.
              </p>
            )}
          </>
        )}
      </div>
    </TrabajadorLayout>
  )
}

export default VideoModuloPage
