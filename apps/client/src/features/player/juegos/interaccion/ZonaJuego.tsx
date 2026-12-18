import {
  DndContext,
  KeyboardSensor,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useSensor,
  useSensors,
} from '@dnd-kit/core'
import type { CollisionDetection } from '@dnd-kit/core'
import { useId } from 'react'
import type { ReactNode } from 'react'
import {
  anuncios,
  colocada,
  instrucciones as instruccionesGenerales,
  instruccionesArrastre,
  sinDestino,
} from './anuncios'
import { InteraccionContext } from './tipos'
import type { MoverElemento } from './tipos'
import { coordenadasTeclado } from './useAtajosTeclado'
import { useSeleccionar } from './useSeleccionar'
import './interaccion.css'

const detectarDestino: CollisionDetection = (args) =>
  pointerWithin({
    ...args,
    pointerCoordinates: args.pointerCoordinates ?? {
      x: args.collisionRect.left + args.collisionRect.width / 2,
      y: args.collisionRect.top + args.collisionRect.height / 2,
    },
  })

export function ZonaJuego({
  etiqueta,
  instrucciones = instruccionesGenerales,
  restaurarFocoArrastre = true,
  onMover,
  children,
}: {
  etiqueta: string
  instrucciones?: string
  restaurarFocoArrastre?: boolean
  onMover: MoverElemento
  children: ReactNode
}) {
  const id = useId()
  const control = useSeleccionar(onMover)
  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 8 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: coordenadasTeclado,
      scrollBehavior: 'auto',
      keyboardCodes: {
        start: ['Space', 'Enter'],
        end: ['Space', 'Enter'],
        cancel: ['Escape', 'Tab'],
      },
    }),
  )

  return (
    <DndContext
      id={id}
      sensors={sensores}
      collisionDetection={detectarDestino}
      accessibility={{
        restoreFocus: restaurarFocoArrastre,
        announcements: anuncios,
        screenReaderInstructions: { draggable: instruccionesArrastre },
      }}
      onDragStart={() => control.cancelar(false)}
      onDragEnd={({ active, over }) => {
        if (!over) {
          control.anunciar(sinDestino)
          return
        }
        if (onMover(String(active.id), String(over.id)) !== false) {
          control.anunciar(colocada(active.data.current?.etiqueta, over.data.current?.etiqueta))
        }
      }}
    >
      <InteraccionContext.Provider value={control}>
        <section
          aria-labelledby={`${id}-titulo`}
          aria-describedby={`${id}-instrucciones`}
          className="ht18-zona"
          onKeyDown={(event) => {
            if (event.key === 'Escape' && control.seleccionado !== null) {
              event.stopPropagation()
              control.cancelar()
            }
          }}
        >
          <header>
            <h2 id={`${id}-titulo`} className="text-lg font-semibold">
              {etiqueta}
            </h2>
            <p id={`${id}-instrucciones`} className="text-sm text-ds-text-secondary">
              {instrucciones}
              {instrucciones === instruccionesGenerales && (
                <span className="hidden [@media(any-pointer:fine)]:inline">
                  {' '}
                  Escape cancela la selección.
                </span>
              )}
            </p>
          </header>
          <div className="sr-only" role="status" aria-atomic="true">
            {control.mensaje}
          </div>
          {children}
        </section>
      </InteraccionContext.Provider>
    </DndContext>
  )
}
