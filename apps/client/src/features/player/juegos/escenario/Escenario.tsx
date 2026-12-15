import type { Escenario as EscenarioJuego, NodoEscenario, OpcionEscenario } from '@apollo/schemas'
import { useEffect, useRef, useState } from 'react'
import { ArrowRight, Flag, RotateCcw } from 'lucide-react'
import { Button } from '../../../../shared/components/ui/Button'
import { cn } from '../../../../shared/lib/cn'

interface Decision {
  nodo: NodoEscenario
  opcion: OpcionEscenario
}

const LETRAS = ['A', 'B', 'C', 'D']

/**
 * HU-27: reproductor del escenario de decisión ("¿qué harías?"). Muestra la situación,
 * deja elegir una opción, cuenta su consecuencia y sigue al paso al que lleva.
 * Lo usan la vista previa del editor y, más adelante, el curso del trabajador.
 */
export function Escenario({ juego, className }: { juego: EscenarioJuego; className?: string }) {
  const porId = new Map(juego.nodos.map((n) => [n.id, n]))
  const [actualId, setActualId] = useState(juego.nodoInicialId)
  const [elegida, setElegida] = useState<OpcionEscenario | null>(null)
  const [decisiones, setDecisiones] = useState<Decision[]>([])
  const [terminado, setTerminado] = useState(false)
  const titulo = useRef<HTMLHeadingElement>(null)
  const nodo = porId.get(actualId)

  // Al cambiar de paso, el foco va a la nueva situación para el lector de pantalla y el teclado.
  useEffect(() => {
    if (decisiones.length) titulo.current?.focus()
  }, [actualId, terminado, decisiones.length])

  function elegir(opcion: OpcionEscenario) {
    if (!nodo || elegida) return
    setElegida(opcion)
    setDecisiones((d) => [...d, { nodo, opcion }])
  }
  function continuar() {
    if (!elegida) return
    if (elegida.siguienteNodoId && porId.has(elegida.siguienteNodoId)) {
      setActualId(elegida.siguienteNodoId)
    } else setTerminado(true)
    setElegida(null)
  }
  function reiniciar() {
    setActualId(juego.nodoInicialId)
    setElegida(null)
    setDecisiones([])
    setTerminado(false)
  }

  if (!nodo) return null

  if (terminado)
    return (
      <section aria-label="Escenario de decisión" className={cn('flex flex-col gap-4', className)}>
        <h3
          ref={titulo}
          tabIndex={-1}
          className="flex items-center gap-2 text-[16px] font-semibold text-ds-text outline-none"
        >
          <Flag aria-hidden className="size-5 text-ds-accent" />
          Fin del escenario
        </h3>
        <p className="text-[14px] text-ds-text-secondary">Así recorriste la situación:</p>
        <ol className="flex flex-col gap-3">
          {decisiones.map(({ nodo: n, opcion }, i) => (
            <li
              key={`${n.id}-${i}`}
              className="rounded-ds-control bg-ds-secondary p-3.5 text-[14px]"
            >
              <p className="text-[12px] font-semibold uppercase tracking-wide text-ds-text-secondary">
                Paso {i + 1}
              </p>
              <p className="mt-1 text-ds-text">
                <span className="font-semibold">Elegiste:</span> {opcion.texto}
              </p>
              <p className="mt-1 text-ds-text-secondary">{opcion.consecuencia}</p>
            </li>
          ))}
        </ol>
        <div>
          <Button variante="secondary" onClick={reiniciar}>
            <RotateCcw aria-hidden />
            Volver a empezar
          </Button>
        </div>
      </section>
    )

  return (
    <section aria-label="Escenario de decisión" className={cn('flex flex-col gap-4', className)}>
      <div>
        <p className="text-[12px] font-semibold uppercase tracking-wide text-ds-accent">
          Paso {decisiones.length + (elegida ? 0 : 1)} · ¿Qué harías?
        </p>
        <h3
          ref={titulo}
          tabIndex={-1}
          className="mt-1.5 whitespace-pre-line text-[15px] leading-relaxed text-ds-text outline-none"
        >
          {nodo.situacion}
        </h3>
      </div>

      <ul className="flex flex-col gap-2" aria-label="Opciones">
        {nodo.opciones.map((opcion, i) => {
          const esta = elegida?.id === opcion.id
          return (
            <li key={opcion.id}>
              <button
                type="button"
                onClick={() => elegir(opcion)}
                disabled={!!elegida && !esta}
                aria-pressed={esta}
                className={cn(
                  'flex w-full items-start gap-3 rounded-ds-control border border-ds-border bg-ds-surface px-3.5 py-3 text-left text-[14px] text-ds-text transition-colors',
                  'hover:border-primary focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ds-accent-subtle',
                  'disabled:cursor-default disabled:opacity-50 disabled:hover:border-ds-border',
                  esta && 'border-primary bg-ds-accent-subtle',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'grid size-6 shrink-0 place-items-center rounded-full bg-ds-secondary text-[12px] font-semibold text-ds-text-secondary',
                    esta && 'bg-primary text-primary-foreground',
                  )}
                >
                  {LETRAS[i]}
                </span>
                <span className="pt-0.5">{opcion.texto}</span>
              </button>
            </li>
          )
        })}
      </ul>

      <div aria-live="polite">
        {elegida && (
          <div className="flex flex-col gap-3 rounded-ds-control border border-ds-border bg-ds-secondary p-4">
            <p className="text-[12px] font-semibold uppercase tracking-wide text-ds-text-secondary">
              Consecuencia
            </p>
            <p className="whitespace-pre-line text-[14px] leading-relaxed text-ds-text">
              {elegida.consecuencia}
            </p>
            <div>
              <Button onClick={continuar}>
                {elegida.siguienteNodoId ? 'Continuar' : 'Ver resumen'}
                <ArrowRight aria-hidden />
              </Button>
            </div>
          </div>
        )}
      </div>
    </section>
  )
}
