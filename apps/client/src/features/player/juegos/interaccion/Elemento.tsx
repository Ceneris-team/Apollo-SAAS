import { useDraggable } from '@dnd-kit/core'
import { CSS } from '@dnd-kit/utilities'
import { GripVertical } from 'lucide-react'
import type { ReactNode, Ref } from 'react'
import { useInteraccion } from './tipos'

export function Elemento({
  id,
  etiqueta,
  children,
  refSeleccion,
}: {
  id: string
  etiqueta: string
  children?: ReactNode
  refSeleccion?: Ref<HTMLButtonElement>
}) {
  const { seleccionado, seleccionar } = useInteraccion()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, isDragging } =
    useDraggable({ id, data: { etiqueta } })

  return (
    <div
      ref={setNodeRef}
      className="ht18-pieza"
      data-arrastrando={isDragging || undefined}
      style={{ transform: CSS.Translate.toString(transform) }}
    >
      <button
        ref={refSeleccion}
        type="button"
        className="ht18-control ht18-seleccionar"
        aria-label={etiqueta}
        aria-pressed={seleccionado === id}
        onClick={() => seleccionar(id, etiqueta)}
      >
        {children ?? etiqueta}
      </button>
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="ht18-control ht18-arrastrar"
        {...attributes}
        {...listeners}
        aria-roledescription="asa de arrastre"
        aria-label={`Arrastrar ${etiqueta}`}
      >
        <GripVertical size={18} aria-hidden="true" />
      </button>
    </div>
  )
}
