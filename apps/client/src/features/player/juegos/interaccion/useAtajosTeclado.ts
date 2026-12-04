import type { KeyboardCoordinateGetter } from '@dnd-kit/core'

// Recorre los destinos en el orden de lectura, incluso si la cuadrícula cambia de tamaño.
export const coordenadasTeclado: KeyboardCoordinateGetter = (
  event,
  { currentCoordinates, context: { collisionRect, droppableContainers, droppableRects, over } },
) => {
  const adelante = ['ArrowDown', 'ArrowRight'].includes(event.code)
  const atras = ['ArrowUp', 'ArrowLeft'].includes(event.code)
  if ((!adelante && !atras) || !collisionRect) return
  event.preventDefault()

  const destinos = droppableContainers
    .getEnabled()
    .filter(({ id, node }) => node.current && droppableRects.has(id))
    .sort((a, b) =>
      a.node.current?.compareDocumentPosition(b.node.current!) & Node.DOCUMENT_POSITION_FOLLOWING
        ? -1
        : 1,
    )
  const actual = destinos.findIndex(({ id }) => id === over?.id)
  const siguiente = actual === -1 && atras ? destinos.length - 1 : actual + (adelante ? 1 : -1)
  const destino = destinos[siguiente]
  const rect = destino && droppableRects.get(destino.id)
  if (!rect) return

  return {
    x:
      currentCoordinates.x +
      rect.left +
      rect.width / 2 -
      collisionRect.left -
      collisionRect.width / 2,
    y:
      currentCoordinates.y +
      rect.top +
      rect.height / 2 -
      collisionRect.top -
      collisionRect.height / 2,
  }
}
