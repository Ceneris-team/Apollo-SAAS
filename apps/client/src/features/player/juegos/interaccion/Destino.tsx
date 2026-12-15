import { useDroppable } from '@dnd-kit/core'
import type { ReactNode } from 'react'
import { useInteraccion } from './tipos'

export function Destino({
  id,
  etiqueta,
  children,
  contenidoFila,
  descripcion,
  alPulsarSinSeleccion,
}: {
  id: string
  etiqueta: string
  children?: ReactNode
  contenidoFila?: ReactNode
  descripcion?: string
  alPulsarSinSeleccion?: () => void
}) {
  const { seleccionado, colocar } = useInteraccion()
  const { isOver, setNodeRef } = useDroppable({ id, data: { etiqueta } })

  const boton = (
    <button
      ref={contenidoFila ? undefined : setNodeRef}
      type="button"
      className="ht18-control ht18-destino"
      data-sobre={(!contenidoFila && isOver) || undefined}
      aria-label={etiqueta}
      aria-description={descripcion}
      aria-disabled={seleccionado === null && !alPulsarSinSeleccion}
      onClick={() => {
        if (seleccionado === null) alPulsarSinSeleccion?.()
        else colocar(id, etiqueta)
      }}
    >
      {children ?? etiqueta}
    </button>
  )
  return contenidoFila ? (
    <div ref={setNodeRef} className="ht18-fila-destino" data-sobre={isOver || undefined}>
      {contenidoFila}
      {boton}
    </div>
  ) : (
    boton
  )
}
