import { orderGame } from '@apollo/schemas'
import type { TemplateProps } from '../engine/TemplateRegistry'
import { Orden } from '../orden/Orden'

export function DragDropBlocks({
  data,
  assets,
  config,
  onSubmit,
  borrador,
  alCambiarBorrador,
}: TemplateProps) {
  const activity = orderGame.publicSchema.parse({
    templateId: 'drag_drop_blocks',
    version: '1.0',
    data,
    assets,
    config,
  })
  return (
    <Orden
      juego={{ pasos: activity.data.steps }}
      onVerify={onSubmit}
      borrador={borrador}
      alCambiar={alCambiarBorrador}
    />
  )
}
