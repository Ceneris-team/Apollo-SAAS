import type { GameContract } from '@apollo/schemas'
import { lazy } from 'react'
import type { ComponentType } from 'react'
import { DragDropBlocks } from '../templates/DragDropBlocks'
import { ClasificarBloques, EmparejarBloques } from '../templates/SeleccionBloques'
import { Decisiones, VerdaderoFalso } from '../templates/SeleccionPasos'

export interface TemplateProps {
  version?: string
  data: GameContract['data']
  assets: GameContract['assets']
  config: GameContract['config']
  permitirRetroceder?: boolean
  onSubmit: (answer: unknown) => void
  /** HU-47: lo que el trabajador llevaba armado (llega del servidor: validarlo). */
  borrador?: unknown
  /** HU-47: avisa cada cambio para guardar el juego en curso. */
  alCambiarBorrador?: (estado: unknown) => void
}

const DocumentViewer = lazy(() => import('../templates/DocumentViewer'))

export const TemplateRegistry: Readonly<Record<string, ComponentType<TemplateProps>>> = {
  'drag_drop_blocks:1.0': DragDropBlocks,
  'document_viewer:1.0': DocumentViewer,
  'classify_blocks:1.0': ClasificarBloques,
  'match_pairs:1.0': EmparejarBloques,
  'true_false:1.0': VerdaderoFalso,
  'decision_scenario:1.0': Decisiones,
  'decision_scenario:1.1': Decisiones,
}
