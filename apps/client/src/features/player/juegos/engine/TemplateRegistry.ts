import type { GameContract } from '@apollo/schemas'
import { lazy } from 'react'
import type { ComponentType } from 'react'
import { DragDropBlocks } from '../templates/DragDropBlocks'

export interface TemplateProps {
  data: GameContract['data']
  assets: GameContract['assets']
  config: GameContract['config']
  onSubmit: (answer: unknown) => void
}

const DocumentViewer = lazy(() => import('../templates/DocumentViewer'))

export const TemplateRegistry: Readonly<Record<string, ComponentType<TemplateProps>>> = {
  'drag_drop_blocks:1.0': DragDropBlocks,
  'document_viewer:1.0': DocumentViewer,
}
