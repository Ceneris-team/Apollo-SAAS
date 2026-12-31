import { useEffect, useMemo, useRef } from 'react'
import { ArrowLeft } from 'lucide-react'
import { TrabajadorLayout } from '../../../shared/components/layout/TrabajadorLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { CargaContenido } from '../../../shared/components/ui/Carga'
import { useHlsPlayback } from '../../preguntas/useHlsPlayback'
import { useVideoCapsula } from '../../preguntas/useVideoConPreguntas'

/**
 * HU-46 (D4, DEF-161): en un curso aprobado o de solo consulta el trabajador puede
 * volver a ver el video libremente. A diferencia del recorrido (VideoTrabajador),
 * aquí no se pausa en las preguntas ni se registra avance: es un repaso.
 */
export function VideoConsultaPage({ cursoId, capsulaId }: { cursoId: string; capsulaId: string }) {
  const { video, error } = useVideoCapsula(cursoId, capsulaId)
  const ref = useRef<HTMLVideoElement>(null)
  const listo = video?.estado === 'LISTO' && !!video.url
  const reproduccion = useHlsPlayback(ref, listo ? video.url : null, listo ? video.tipo : null)
  const inicioSeg = video?.inicioSeg
  const finSeg = video?.finSeg
  const fragmento = useMemo(
    () => (inicioSeg !== undefined && finSeg !== undefined ? { inicioSeg, finSeg } : null),
    [inicioSeg, finSeg],
  )

  // Repaso libre dentro del fragmento: arranca en el inicio y no pasa del final,
  // pero deja retroceder y adelantar sin registrar nada.
  useEffect(() => {
    const v = ref.current
    if (!listo || !v || !fragmento) return
    const alCargar = () => {
      if (v.currentTime < fragmento.inicioSeg || v.currentTime > fragmento.finSeg)
        v.currentTime = fragmento.inicioSeg
    }
    const acotar = () => {
      if (v.currentTime > fragmento.finSeg) {
        v.currentTime = fragmento.finSeg
        v.pause()
      } else if (v.currentTime < fragmento.inicioSeg - 0.05) {
        v.currentTime = fragmento.inicioSeg
      }
    }
    v.addEventListener('loadedmetadata', alCargar)
    if (v.readyState >= 1) alCargar()
    v.addEventListener('seeking', acotar)
    v.addEventListener('timeupdate', acotar)
    return () => {
      v.removeEventListener('loadedmetadata', alCargar)
      v.removeEventListener('seeking', acotar)
      v.removeEventListener('timeupdate', acotar)
    }
  }, [listo, fragmento])

  const volver = (
    <Button asChild variante="outline" className="self-start">
      <a href={`/trabajador/capacitaciones/${cursoId}`}>
        <ArrowLeft aria-hidden />
        Volver al curso
      </a>
    </Button>
  )

  return (
    <TrabajadorLayout>
      <div className="flex flex-col gap-5">
        {volver}
        {error ? (
          <Alerta>{error}</Alerta>
        ) : !video ? (
          <CargaContenido mensaje="Cargando video…" />
        ) : (
          <div className="flex flex-col gap-3">
            <h1 className="break-words text-[20px] font-bold leading-7 tracking-[-0.015em]">
              {video.capsula.titulo}
            </h1>
            <p className="text-[13px] text-ds-text-secondary">
              Repaso del video. Puedes verlo con total libertad; tu avance no se registra.
            </p>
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
              ) : video.estado === 'ERROR' ? (
                <div className="flex aspect-video items-center justify-center px-6 text-center text-sm text-white/80">
                  {video.motivo || 'No se pudo procesar el video.'} Avísale al responsable del
                  curso.
                </div>
              ) : (
                <div
                  role="status"
                  className="flex aspect-video items-center justify-center text-sm text-white/70"
                >
                  {video.estado === 'PROCESANDO' ? 'Preparando el video…' : 'Cargando video…'}
                </div>
              )}
            </div>
            {/* DEF-210: el video sigue en pantalla; es el elemento que se vuelve a cargar. */}
            {reproduccion.error && (
              <div className="grid gap-3">
                <Alerta>{reproduccion.error}</Alerta>
                <Button variante="outline" className="w-fit" onClick={reproduccion.reintentar}>
                  Reintentar video
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
    </TrabajadorLayout>
  )
}

export default VideoConsultaPage
