import { gameTemplateSchema } from '@apollo/schemas'

export { scoreGame } from '@apollo/schemas'
export type { EvaluatedGame, GameResult, GameSubmission } from '@apollo/schemas'

export const multipleChoiceTemplate = gameTemplateSchema.parse({
  id: 'multiple-choice',
  name: 'Opción múltiple',
  description: 'Selecciona la respuesta correcta entre varias alternativas.',
  version: '1.0.0',
  kind: 'multiple-choice',
  config: {
    questionCount: 5,
    choicesPerQuestion: 4,
    allowRetry: true,
  },
})

export const trueFalseTemplate = gameTemplateSchema.parse({
  id: 'true-false',
  name: 'Verdadero o falso',
  description: 'Evalúa afirmaciones de la capacitación.',
  version: '1.0.0',
  kind: 'true-false',
  config: {
    questionCount: 5,
    allowRetry: true,
  },
})

export const gameTemplates = [multipleChoiceTemplate, trueFalseTemplate] as const
