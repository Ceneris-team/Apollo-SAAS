import { useDroppable } from '@dnd-kit/core'
import type { ReactNode } from 'react'
import { useInteraccion } from './tipos'

export function Destino({
  id,
  etiqueta,
  children,
}: {
  id: string
  etiqueta: string
  children?: ReactNode
}) {
  const { seleccionado, colocar } = useInteraccion()
  const { isOver, setNodeRef } = useDroppable({ id, data: { etiqueta } })

  return (
    <button
      ref={setNodeRef}
      type="button"
      className="ht18-control ht18-destino"
      data-sobre={isOver || undefined}
      aria-label={etiqueta}
      aria-disabled={seleccionado === null}
      onClick={() => colocar(id, etiqueta)}
    >
      {children ?? etiqueta}
    </button>
  )
}
