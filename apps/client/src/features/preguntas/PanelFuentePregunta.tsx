import { useEffect, useRef, useState } from 'react'
import { ExternalLink, FileText, Play, Presentation, Video } from 'lucide-react'
import type { FuentePreguntaDetalleDto, PreguntaDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { cn } from '../../shared/lib/cn'
import { preguntasApi, tiempoCorto } from './preguntas'
import { useHlsPlayback } from './useHlsPlayback'
import { useVideoCapsula, useVideoMaterial } from './useVideoConPreguntas'

/**
 * HU-25: panel de evidencia de la pregunta (única tarjeta marino `--strong` de la vista).
 * Muestra el tramo de video + transcripción resaltada, o la miniatura de la diapositiva con lqip.
 */
export function PanelFuentePregunta({
  cursoId,
  rol,
  pregunta,
}: {
  cursoId: string
  rol: 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'
  pregunta: PreguntaDto
}) {
  const [fuente, setFuente] = useState<FuentePreguntaDetalleDto | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [imagenLista, setImagenLista] = useState(false)
  const [imagenError, setImagenError] = useState(false)

  useEffect(() => {
    let activo = true
    setCargando(true)
    setError('')
    setImagenLista(false)
    setImagenError(false)
    void preguntasApi<FuentePreguntaDetalleDto>(cursoId, `${pregunta.id}/fuente`)
      .then((res) => {
        if (activo) setFuente(res)
      })
      .catch((e) => {
        if (activo)
          setError(e instanceof Error ? e.message : 'No se pudo cargar la fuente de la pregunta.')
      })
      .finally(() => {
        if (activo) setCargando(false)
      })
    return () => {
      activo = false
    }
  }, [cursoId, pregunta.id])

  const videoCapsulaId = fuente?.tipo === 'VIDEO' ? (fuente.capsula?.id ?? null) : null
  const videoMaterialId =
    fuente?.tipo === 'VIDEO' && fuente.video?.materialDisponible ? fuente.video.materialId : null
  const conCapsula = useVideoCapsula(cursoId, videoCapsulaId)
  const porMaterial = useVideoMaterial(cursoId, videoCapsulaId ? null : videoMaterialId)
  const video = videoCapsulaId ? conCapsula.video : porMaterial.video
  const errorVideo = videoCapsulaId ? conCapsula.error : porMaterial.error
  const videoRef = useRef<HTMLVideoElement>(null)
  const reproduccion = useHlsPlayback(
    videoRef,
    video?.estado === 'LISTO' ? video.url : null,
    video?.estado === 'LISTO' ? video.tipo : null,
  )

  useEffect(() => {
    const v = videoRef.current
    if (!v || fuente?.tipo !== 'VIDEO' || !fuente.video) return
    const { inicioSeg, finSeg } = fuente.video
    const alCargar = () => {
      v.currentTime = inicioSeg
    }
    const limitar = () => {
      if (v.currentTime < inicioSeg) v.currentTime = inicioSeg
      if (finSeg > inicioSeg && v.currentTime > finSeg) {
        v.pause()
        v.currentTime = finSeg
      }
    }
    v.addEventListener('loadedmetadata', alCargar)
    v.addEventListener('timeupdate', limitar)
    return () => {
      v.removeEventListener('loadedmetadata', alCargar)
      v.removeEventListener('timeupdate', limitar)
    }
  }, [fuente, video?.url])

  function saltarAlMinuto(seg: number) {
    const v = videoRef.current
    if (!v) return
    v.currentTime = seg
    void v.play().catch(() => undefined)
  }

  const rutaCapsulas = `/${rol === 'SUPERVISOR' ? 'supervisor' : 'admin'}/capacitaciones/${cursoId}/capsulas`

  return (
    <section
      aria-label="Fuente de la pregunta"
      className="rounded-[20px] bg-[image:var(--strong-fill)] p-5 text-strong-foreground shadow-[var(--strong-edge)]"
    >
      {cargando ? (
        <div aria-busy="true" className="space-y-3">
          <div className="h-4 w-36 animate-pulse rounded-full bg-white/15" />
          <div className="aspect-video w-full animate-pulse rounded-[14px] bg-white/10" />
          <div className="h-16 w-full animate-pulse rounded-[14px] bg-white/10" />
        </div>
      ) : error ? (
        <p role="alert" className="text-sm text-white/90">
          {error}
        </p>
      ) : !fuente || fuente.tipo === 'MANUAL' || fuente.tipo === 'IA_SIN_FUENTE' ? (
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-[14px] bg-white/10">
            <FileText className="size-5 text-[var(--highlight)]" aria-hidden />
          </span>
          <div>
            <p className="text-sm font-semibold">
              {pregunta.origen === 'IA'
                ? 'Generada por IA · sin fuente registrada'
                : 'Escrita a mano'}
            </p>
            <p className="mt-1 text-xs leading-relaxed text-[var(--strong-muted)]">
              {pregunta.origen === 'IA'
                ? 'Esta pregunta fue creada por la IA, pero no tiene una diapositiva ni un minuto de video de origen registrado.'
                : 'Esta pregunta fue redactada manualmente y no tiene un fragmento de IA asociado.'}
            </p>
          </div>
        </div>
      ) : fuente.tipo === 'VIDEO' && fuente.video ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Video className="size-4 text-[var(--highlight)]" aria-hidden />
              <span className="text-sm font-semibold">{fuente.etiqueta}</span>
            </div>
            {video?.estado === 'LISTO' && (
              <button
                type="button"
                onClick={() => saltarAlMinuto(fuente.video!.inicioSeg)}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs font-medium text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--highlight)]"
              >
                <Play className="size-3.5" aria-hidden />
                Ir al minuto {tiempoCorto(fuente.video.inicioSeg)}
              </button>
            )}
          </div>

          {fuente.capsula && (
            <p className="text-xs text-[var(--strong-muted)]">
              Cápsula: <span className="font-medium text-white">{fuente.capsula.titulo}</span>
            </p>
          )}

          {video?.estado === 'LISTO' ? (
            <div className="overflow-hidden rounded-[14px] bg-black">
              <video
                ref={videoRef}
                controls
                playsInline
                preload="metadata"
                className="aspect-video w-full"
              />
            </div>
          ) : (
            <div className="flex aspect-video w-full items-center justify-center rounded-[14px] bg-white/10 px-4 text-center text-xs text-[var(--strong-muted)]">
              {errorVideo ||
                reproduccion.error ||
                (video?.estado === 'ERROR'
                  ? video.motivo || 'No se pudo procesar este video.'
                  : video?.estado === 'PROCESANDO' || !fuente.video.materialDisponible
                    ? 'El video de origen no está disponible para reproducirse.'
                    : 'Cargando fragmento de video…')}
            </div>
          )}

          {fuente.video.segmentos.length > 0 ? (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-[var(--strong-muted)]">
                Transcripción del tramo
              </p>
              <div className="max-h-52 space-y-1.5 overflow-y-auto pr-1">
                {fuente.video.segmentos.map((seg, i) => (
                  <p
                    key={`${seg.inicioSeg}-${i}`}
                    className={cn(
                      'rounded-[10px] px-3 py-2 text-xs leading-relaxed',
                      seg.resaltado
                        ? 'border-l-2 border-[var(--highlight)] bg-accent/20 font-medium text-white'
                        : 'bg-white/5 text-[var(--strong-muted)]',
                    )}
                  >
                    <span className="mr-2 font-mono text-[11px] text-[var(--highlight)] tabular-nums">
                      {tiempoCorto(seg.inicioSeg)}
                    </span>
                    {seg.texto}
                  </p>
                ))}
              </div>
            </div>
          ) : (
            fuente.video.fraseOrigen && (
              <p className="rounded-[10px] border-l-2 border-[var(--highlight)] bg-accent/20 px-3 py-2 text-xs leading-relaxed text-white">
                {fuente.video.fraseOrigen}
              </p>
            )
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Presentation className="size-4 text-[var(--highlight)]" aria-hidden />
              <span className="text-sm font-semibold">
                {fuente.diapositiva?.numero && fuente.diapositiva?.totalPaginas
                  ? `Diapositiva ${fuente.diapositiva.numero} de ${fuente.diapositiva.totalPaginas}`
                  : fuente.etiqueta}
              </span>
            </div>
            <a
              href={rutaCapsulas}
              className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/15 px-3 text-xs font-medium text-white transition-colors hover:bg-white/25 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--highlight)]"
            >
              Ver en cápsulas
              <ExternalLink className="size-3.5" aria-hidden />
            </a>
          </div>

          {fuente.capsula && (
            <p className="text-xs text-[var(--strong-muted)]">
              Cápsula: <span className="font-medium text-white">{fuente.capsula.titulo}</span>
            </p>
          )}

          {fuente.aproximada && (
            <p className="rounded-[10px] bg-white/10 px-3 py-2 text-xs text-[var(--strong-muted)]">
              Fuente aproximada: esta pregunta proviene del rango de diapositivas{' '}
              {fuente.diapositiva?.desde ?? 1}
              {fuente.diapositiva?.hasta ? `–${fuente.diapositiva.hasta}` : ' en adelante'}.
            </p>
          )}

          {fuente.diapositiva?.url || fuente.diapositiva?.lqip ? (
            <div
              className="relative flex w-full items-center justify-center overflow-hidden rounded-[14px] bg-white/10"
              style={{
                aspectRatio:
                  fuente.diapositiva.ancho && fuente.diapositiva.alto
                    ? `${fuente.diapositiva.ancho} / ${fuente.diapositiva.alto}`
                    : '16 / 9',
                backgroundImage: fuente.diapositiva.lqip
                  ? `url("${fuente.diapositiva.lqip}")`
                  : undefined,
                backgroundSize: 'cover',
                backgroundPosition: 'center',
              }}
            >
              {fuente.diapositiva.url && !imagenError ? (
                <img
                  src={fuente.diapositiva.url}
                  alt={fuente.etiqueta}
                  onLoad={() => setImagenLista(true)}
                  onError={() => setImagenError(true)}
                  className={cn(
                    'h-full w-full object-contain transition-opacity duration-200 motion-reduce:transition-none',
                    imagenLista ? 'opacity-100' : 'opacity-0',
                  )}
                />
              ) : (
                <span className="rounded-full bg-black/40 px-3 py-1.5 text-xs text-white/90 backdrop-blur-xs">
                  {fuente.etiqueta}
                </span>
              )}
            </div>
          ) : (
            <div className="flex aspect-video w-full items-center justify-center rounded-[14px] bg-white/10 px-4 text-center text-xs text-[var(--strong-muted)]">
              La vista previa de esta diapositiva aún no está disponible.
            </div>
          )}
        </div>
      )}
    </section>
  )
}
