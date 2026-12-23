import { useEffect, useRef, useState } from 'react'
import { MapPin } from 'lucide-react'
import type { CapsulaVideoParaPreguntaDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { Button } from '../../shared/components/ui/Button'
import { Field, Select } from '../../shared/components/ui/Field'
import { claseControl } from '../../shared/components/ui/estilos'
import { cn } from '../../shared/lib/cn'
import { leerTiempo } from '../admin/capacitaciones/capsulas'
import { LineaMarcas } from './LineaMarcas'
import { REGLAS, tiempoCorto } from './preguntas'
import { useVideoCapsula } from './useVideoConPreguntas'
import { useHlsPlayback } from './useHlsPlayback'

/**
 * Elegir el momento mirando el video: se reproduce el fragmento de la cápsula y
 * «Marcar este momento» (o la tecla M) toma el segundo actual. También se puede
 * escribir m:ss o hacer clic en la línea de tiempo.
 */
export function SelectorMomento({
  cursoId,
  capsulas,
  capsulaId,
  segundo,
  otras,
  error,
  onCambiar,
}: {
  cursoId: string
  capsulas: CapsulaVideoParaPreguntaDto[]
  capsulaId: string
  segundo: number | null
  /** Otras preguntas ya ancladas a la cápsula elegida. */
  otras: { id: string; segundo: number; enunciado: string }[]
  error?: string
  onCambiar: (c: { capsulaId: string; segundo: number | null }) => void
}) {
  const capsula = capsulas.find((c) => c.id === capsulaId) ?? null
  const { video, error: errorVideo } = useVideoCapsula(cursoId, capsula?.id ?? null)
  const ref = useRef<HTMLVideoElement>(null)
  const reproduccion = useHlsPlayback(
    ref,
    video?.estado === 'LISTO' ? video.url : null,
    video?.estado === 'LISTO' ? video.tipo : null,
  )
  const [actual, setActual] = useState<number | null>(null)
  const [texto, setTexto] = useState(segundo !== null ? tiempoCorto(segundo) : '')
  const [textoInvalido, setTextoInvalido] = useState(false)

  // Mantiene el reproductor dentro del fragmento de la cápsula.
  useEffect(() => {
    const v = ref.current
    if (!v || !capsula) return
    const limitar = () => {
      if (v.currentTime < capsula.inicioSeg) v.currentTime = capsula.inicioSeg
      if (v.currentTime > capsula.finSeg) {
        v.pause()
        v.currentTime = capsula.finSeg
      }
      setActual(v.currentTime)
    }
    const alCargar = () => {
      v.currentTime = segundo ?? capsula.inicioSeg
      setActual(v.currentTime)
    }
    v.addEventListener('timeupdate', limitar)
    v.addEventListener('seeked', limitar)
    v.addEventListener('loadedmetadata', alCargar)
    return () => {
      v.removeEventListener('timeupdate', limitar)
      v.removeEventListener('seeked', limitar)
      v.removeEventListener('loadedmetadata', alCargar)
    }
    // `segundo` solo se usa al cargar el video, no debe reiniciar la suscripción.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [capsula, video?.url])

  function fijar(s: number) {
    if (!capsula) return
    const acotado =
      Math.round(Math.min(Math.max(s, capsula.inicioSeg), capsula.finSeg - 1) * 10) / 10
    onCambiar({ capsulaId: capsula.id, segundo: acotado })
    setTexto(tiempoCorto(acotado))
    setTextoInvalido(false)
  }
  function marcar() {
    const v = ref.current
    if (!v) return
    v.pause()
    fijar(v.currentTime)
  }
  function buscar(s: number) {
    const v = ref.current
    if (v && v.readyState >= 1) v.currentTime = s
    else setActual(s)
  }
  function escribir(valor: string) {
    setTexto(valor)
    const s = leerTiempo(valor)
    setTextoInvalido(valor.trim() !== '' && s === null)
    if (s !== null && capsula) {
      onCambiar({ capsulaId: capsula.id, segundo: Math.round(s * 10) / 10 })
      buscar(s)
    } else if (!valor.trim() && capsula) onCambiar({ capsulaId: capsula.id, segundo: null })
  }

  const cercana =
    segundo !== null
      ? otras.find((o) => Math.abs(o.segundo - segundo) < REGLAS.separacionSeg)
      : undefined

  return (
    <div
      className="flex flex-col gap-3"
      onKeyDown={(e) => {
        const t = e.target as HTMLElement
        if (
          (e.key === 'm' || e.key === 'M') &&
          !['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName) &&
          video?.estado === 'LISTO'
        ) {
          e.preventDefault()
          marcar()
        }
      }}
    >
      <Field id="pregunta-capsula" label="Cápsula de video">
        <Select
          id="pregunta-capsula"
          value={capsulaId}
          onChange={(e) => {
            onCambiar({ capsulaId: e.target.value, segundo: null })
            setTexto('')
            setActual(null)
          }}
        >
          <option value="">Selecciona una cápsula…</option>
          {capsulas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.orden}. {c.titulo} ({tiempoCorto(c.inicioSeg)} – {tiempoCorto(c.finSeg)})
            </option>
          ))}
        </Select>
      </Field>

      {capsula && (
        <>
          <div className="overflow-hidden rounded-ds-card bg-black">
            {video?.estado === 'LISTO' && video.url ? (
              <video
                ref={ref}
                key={video.url}
                controls
                preload="metadata"
                playsInline
                poster={video.thumbnailUrl ?? undefined}
                className="aspect-video w-full bg-black"
              />
            ) : (
              <div className="flex aspect-video items-center justify-center px-6 text-center text-sm text-white/70">
                {video?.estado === 'ERROR'
                  ? video.motivo || 'No se pudo procesar el video.'
                  : reproduccion.error
                    ? reproduccion.error
                    : errorVideo
                      ? `${errorVideo} Puedes escribir el momento a mano.`
                      : video?.estado === 'PROCESANDO'
                        ? 'Preparando video para reproducir…'
                        : 'Cargando video…'}
              </div>
            )}
          </div>
          {reproduccion.error && (
            <div role="alert" className="flex flex-wrap items-center gap-2 text-sm text-ds-danger">
              <span>{reproduccion.error}</span>
              <Button variante="outline" type="button" onClick={reproduccion.reintentar}>
                Reintentar video
              </Button>
            </div>
          )}
          <LineaMarcas
            inicio={capsula.inicioSeg}
            fin={capsula.finSeg}
            actual={actual}
            onBuscar={video?.estado === 'LISTO' && !reproduccion.error ? buscar : undefined}
            marcas={[
              ...otras.map((o) => ({
                clave: o.id,
                segundo: o.segundo,
                estado: 'otra' as const,
                etiqueta: o.enunciado,
              })),
              ...(segundo !== null
                ? [{ clave: 'esta', segundo, estado: 'actual' as const, etiqueta: 'Esta pregunta' }]
                : []),
            ]}
          />
          <div className="flex flex-wrap items-end gap-3">
            <Button
              type="button"
              onClick={marcar}
              disabled={video?.estado !== 'LISTO' || !!reproduccion.error}
            >
              <MapPin />
              Marcar este momento
            </Button>
            <Field
              id="pregunta-segundo"
              label="o escribe el momento"
              className="w-36"
              error={textoInvalido ? 'Usa m:ss' : undefined}
            >
              <input
                id="pregunta-segundo"
                inputMode="numeric"
                className={cn(claseControl, 'tabular-nums')}
                value={texto}
                placeholder={tiempoCorto(capsula.inicioSeg)}
                onChange={(e) => escribir(e.target.value)}
              />
            </Field>
          </div>
          <p className="text-[12px] text-ds-text-secondary">
            {segundo !== null ? (
              <>
                El video se pausará en{' '}
                <strong className="text-ds-text tabular-nums">{tiempoCorto(segundo)}</strong> para
                mostrar la pregunta.
              </>
            ) : (
              'Reproduce el video y pausa donde quieras la pregunta.'
            )}
            {video && (
              <>
                {' '}
                Atajo: tecla <kbd className="rounded border border-ds-border px-1">M</kbd>.
              </>
            )}
            {otras.length === 1 && <> El punto gris es la otra pregunta de esta cápsula.</>}
            {otras.length > 1 && (
              <> Los puntos grises son las otras {otras.length} preguntas de esta cápsula.</>
            )}
          </p>
          {cercana && !error && (
            <p className="text-[12px] text-ds-danger">
              Muy cerca de «{cercana.enunciado}» ({tiempoCorto(cercana.segundo)}).
            </p>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-[12px] text-ds-danger">
          {error}
        </p>
      )}
    </div>
  )
}
