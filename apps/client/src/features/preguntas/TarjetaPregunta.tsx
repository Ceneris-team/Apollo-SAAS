import { useState } from 'react'
import { Check, CircleHelp, Lightbulb, X } from 'lucide-react'
import type { OpcionPreguntaDto, TipoPregunta } from '@apollo/shared/src/dtos/pregunta.dto'
import { Button } from '../../shared/components/ui/Button'
import { cn } from '../../shared/lib/cn'

export interface PreguntaVisible {
  tipo: TipoPregunta
  enunciado: string
  opciones: OpcionPreguntaDto[]
  explicacion: string
}

/**
 * La pregunta tal como la verá el trabajador. En modo `vista` (editor) muestra
 * la respuesta correcta; en modo `responder` (video pausado) permite elegir,
 * comprobar y ver la explicación antes de continuar.
 */
export function TarjetaPregunta({
  pregunta,
  modo,
  onContinuar,
  className,
}: {
  pregunta: PreguntaVisible
  modo: 'vista' | 'responder'
  onContinuar?: () => void
  className?: string
}) {
  const [elegidas, setElegidas] = useState<string[]>([])
  const [comprobada, setComprobada] = useState(false)
  const multiple = pregunta.tipo === 'OPCION_MULTIPLE'
  const correctas = pregunta.opciones.filter((o) => o.correcta).map((o) => o.id)
  const acerto =
    comprobada &&
    elegidas.length === correctas.length &&
    elegidas.every((id) => correctas.includes(id))
  const revelar = modo === 'vista' || comprobada

  function elegir(id: string) {
    if (modo !== 'responder' || comprobada) return
    setElegidas((e) =>
      multiple ? (e.includes(id) ? e.filter((x) => x !== id) : [...e, id]) : [id],
    )
  }

  return (
    <div
      className={cn(
        'rounded-ds-card border border-ds-border bg-ds-surface p-4 shadow-sm',
        className,
      )}
    >
      <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-ds-accent">
        <CircleHelp className="size-3.5" aria-hidden />
        {pregunta.tipo === 'VERDADERO_FALSO'
          ? 'Verdadero o falso'
          : multiple
            ? 'Marca todas las correctas'
            : 'Elige una respuesta'}
      </p>
      <p
        className={cn(
          'mt-2 whitespace-pre-line break-words font-medium',
          pregunta.enunciado.trim() ? 'text-ds-text' : 'italic text-ds-text-secondary',
        )}
      >
        {pregunta.enunciado.trim() || 'Aquí aparecerá la pregunta…'}
      </p>
      <ul
        className={cn(
          'mt-3 gap-2',
          pregunta.tipo === 'VERDADERO_FALSO' ? 'grid grid-cols-2' : 'flex flex-col',
        )}
        role={modo === 'responder' ? (multiple ? 'group' : 'radiogroup') : undefined}
      >
        {pregunta.opciones.map((o) => {
          const marcada = elegidas.includes(o.id)
          const bien = revelar && o.correcta
          const mal = comprobada && marcada && !o.correcta
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={modo !== 'responder' || comprobada}
                onClick={() => elegir(o.id)}
                role={modo === 'responder' ? (multiple ? 'checkbox' : 'radio') : undefined}
                aria-checked={modo === 'responder' ? marcada : undefined}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-ds-control border px-3 py-2.5 text-left text-sm transition-colors disabled:cursor-default',
                  bien
                    ? 'border-ds-active bg-ds-active-bg text-ds-text'
                    : mal
                      ? 'border-ds-danger bg-ds-danger-bg text-ds-text'
                      : marcada
                        ? 'border-ds-accent bg-ds-accent-subtle text-ds-text'
                        : 'border-ds-border text-ds-text enabled:hover:border-ds-input-border enabled:hover:bg-ds-bg',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center border text-white [&_svg]:size-3.5',
                    multiple ? 'rounded' : 'rounded-full',
                    bien
                      ? 'border-ds-active bg-ds-active'
                      : mal
                        ? 'border-ds-danger bg-ds-danger'
                        : marcada
                          ? 'border-ds-accent bg-ds-accent'
                          : 'border-ds-input-border bg-ds-surface',
                  )}
                >
                  {bien ? <Check /> : mal ? <X /> : marcada ? <Check /> : null}
                </span>
                <span
                  className={cn(
                    'min-w-0 flex-1 break-words',
                    !o.texto.trim() && 'italic text-ds-text-secondary',
                  )}
                >
                  {o.texto.trim() || 'Opción sin texto'}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
      {modo === 'responder' && comprobada && (
        <p
          role="status"
          className={cn('mt-3 text-sm font-medium', acerto ? 'text-ds-active' : 'text-ds-danger')}
        >
          {acerto
            ? '¡Correcto!'
            : multiple
              ? 'No es del todo correcto. Estas eran las respuestas:'
              : 'No es correcto. Esta era la respuesta:'}
        </p>
      )}
      {revelar && (
        <div className="mt-3 flex gap-2 rounded-ds-control bg-ds-secondary px-3 py-2.5 text-[13px] text-ds-text-secondary">
          <Lightbulb className="mt-0.5 size-4 shrink-0 text-ds-accent" aria-hidden />
          <p
            className={cn(
              'min-w-0 whitespace-pre-line break-words',
              !pregunta.explicacion.trim() && 'italic',
            )}
          >
            {pregunta.explicacion.trim() || 'Aquí aparecerá la explicación.'}
          </p>
        </div>
      )}
      {modo === 'responder' && (
        <div className="mt-4 flex justify-end">
          {comprobada ? (
            <Button onClick={onContinuar} data-autofocus>
              Continuar el video
            </Button>
          ) : (
            <Button onClick={() => setComprobada(true)} disabled={!elegidas.length}>
              Comprobar
            </Button>
          )}
        </div>
      )}
    </div>
  )
}
