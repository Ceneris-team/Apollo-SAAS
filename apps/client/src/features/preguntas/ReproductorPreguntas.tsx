import { useEffect, useMemo, useRef } from 'react'
import { RotateCcw } from 'lucide-react'
import type { PreguntaDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { Button } from '../../shared/components/ui/Button'
import { LineaMarcas } from './LineaMarcas'
import { TarjetaPregunta } from './TarjetaPregunta'
import { tiempoCorto } from './preguntas'
import { useVideoCapsula, useVideoConPreguntas } from './useVideoConPreguntas'

/**
 * «Probar como trabajador»: reproduce la cápsula de video y se pausa en cada
 * pregunta anclada (CA2). La pregunta aparece sobre el video y, al responderla,
 * el video continúa.
 */
export function ReproductorPreguntas({
  cursoId,
  capsulaId,
  preguntas,
  alCompletar,
}: {
  cursoId: string
  capsulaId: string
  preguntas: PreguntaDto[]
  alCompletar?: () => void
}) {
  const { video, error } = useVideoCapsula(cursoId, capsulaId)
  const ref = useRef<HTMLVideoElement>(null)
  const ancladas = useMemo(
    () =>
      preguntas
        .filter((p) => p.capsulaId === capsulaId && p.segundo !== null)
        .sort((a, b) => a.segundo! - b.segundo!),
    [preguntas, capsulaId],
  )
  const marcas = useMemo(() => ancladas.map((p) => ({ id: p.id, segundo: p.segundo! })), [ancladas])
  const fragmento = useMemo(
    () => (video ? { inicioSeg: video.inicioSeg, finSeg: video.finSeg } : null),
    [video],
  )
  const { activa, respondidas, terminado, tiempo, responder, reiniciar } = useVideoConPreguntas(
    ref,
    marcas,
    fragmento,
  )
  const pregunta = activa ? ancladas.find((p) => p.id === activa.id) : null
  useEffect(() => {
    if (terminado && respondidas.size === ancladas.length) alCompletar?.()
  }, [terminado, respondidas.size, ancladas.length, alCompletar])

  if (error)
    return (
      <p className="rounded-ds-control bg-ds-danger-bg px-3 py-2.5 text-sm text-ds-danger">
        {error}
      </p>
    )
  return (
    <div className="flex flex-col gap-3">
      <div className="relative overflow-hidden rounded-ds-card bg-black">
        {video ? (
          <video
            ref={ref}
            key={video.url}
            controls={!pregunta}
            preload="metadata"
            playsInline
            className="aspect-video w-full bg-black"
          >
            <source
              src={video.url}
              type={video.tipo === 'video/quicktime' ? 'video/mp4' : video.tipo}
            />
          </video>
        ) : (
          <div className="flex aspect-video items-center justify-center text-sm text-white/70">
            Cargando video…
          </div>
        )}
        {/* Desde sm la pregunta va sobre el video; en teléfonos el video es bajo y se muestra debajo. */}
        {pregunta && (
          <div className="absolute inset-0 flex justify-center overflow-y-auto bg-black/60 p-3 backdrop-blur-[2px] [align-items:safe_center] sm:p-6">
            <p className="self-center text-center text-sm font-medium text-white sm:hidden">
              Responde la pregunta para continuar ↓
            </p>
            <TarjetaPregunta
              key={pregunta.id}
              pregunta={pregunta}
              modo="responder"
              onContinuar={responder}
              className="hidden w-full max-w-[28rem] shadow-ds-modal sm:block"
            />
          </div>
        )}
      </div>
      {pregunta && (
        <TarjetaPregunta
          key={`${pregunta.id}-movil`}
          pregunta={pregunta}
          modo="responder"
          onContinuar={responder}
          className="sm:hidden"
        />
      )}
      {video && (
        <LineaMarcas
          inicio={video.inicioSeg}
          fin={video.finSeg}
          actual={tiempo || video.inicioSeg}
          marcas={ancladas.map((p) => ({
            clave: p.id,
            segundo: p.segundo!,
            estado: respondidas.has(p.id) ? ('respondida' as const) : ('otra' as const),
            etiqueta: p.enunciado,
          }))}
        />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-ds-text-secondary">
        <span role="status">
          {!ancladas.length
            ? 'Esta cápsula no tiene preguntas dentro del video.'
            : pregunta
              ? `Pregunta en ${tiempoCorto(pregunta.segundo!)}: respóndela para continuar.`
              : terminado
                ? `Fin de la cápsula · respondiste ${respondidas.size} de ${ancladas.length}.`
                : `${ancladas.length} ${ancladas.length === 1 ? 'pregunta' : 'preguntas'} en este video · ${respondidas.size} respondidas.`}
        </span>
        {(respondidas.size > 0 || terminado) && (
          <Button variante="ghost" className="h-8" onClick={reiniciar}>
            <RotateCcw />
            Volver a empezar
          </Button>
        )}
      </div>
    </div>
  )
}
