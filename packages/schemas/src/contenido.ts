import { z } from 'zod'
import { agregarError, IdSchema, TextoSchema, validarIdsUnicos } from './comun.js'

const SegundoSchema = z.number().finite().nonnegative()

export const ReferenciaFuenteSchema = z
  .object({
    slideNumber: z.number().int().positive().optional(),
    videoTimestampStart: SegundoSchema.optional(),
    videoTimestampEnd: SegundoSchema.optional(),
  })
  .strict()
  .refine(
    ({ videoTimestampStart, videoTimestampEnd }) =>
      videoTimestampStart === undefined ||
      videoTimestampEnd === undefined ||
      videoTimestampEnd > videoTimestampStart,
    { path: ['videoTimestampEnd'], message: 'El fin del fragmento debe ser posterior al inicio.' },
  )

// Usa los nombres del contrato AICapsuleGenerationOutput del paquete shared.
export const PreguntaSchema = z
  .object({
    id: IdSchema,
    type: z.enum(['OPCION_UNICA', 'OPCION_MULTIPLE', 'VERDADERO_FALSO']),
    questionText: TextoSchema.max(500),
    options: z
      .array(z.object({ id: IdSchema, text: TextoSchema.max(200) }).strict())
      .min(2)
      .max(6),
    correctOptionIds: z.array(IdSchema).min(1).max(5),
    explanation: TextoSchema.max(1000),
    videoSecond: SegundoSchema.optional(),
    sourceReference: ReferenciaFuenteSchema.optional(),
  })
  .strict()
  .superRefine((pregunta, ctx) => {
    const opciones = validarIdsUnicos(pregunta.options, 'options', ctx)
    const textos = new Set<string>()
    pregunta.options.forEach(({ text }, indice) => {
      const normalizado = text.toLowerCase().replace(/\s+/g, ' ')
      if (textos.has(normalizado))
        agregarError(ctx, ['options', indice, 'text'], 'La opción está repetida.')
      textos.add(normalizado)
    })
    const correctas = new Set<string>()
    pregunta.correctOptionIds.forEach((id, indice) => {
      const ruta = ['correctOptionIds', indice]
      if (!opciones.has(id)) agregarError(ctx, ruta, 'La opción correcta debe existir en options.')
      if (correctas.has(id)) agregarError(ctx, ruta, 'La opción correcta está repetida.')
      correctas.add(id)
    })

    if (pregunta.type === 'OPCION_MULTIPLE') {
      if (correctas.size < 2 || correctas.size >= opciones.size) {
        agregarError(
          ctx,
          ['correctOptionIds'],
          'Indica al menos dos correctas y deja una incorrecta.',
        )
      }
    } else if (correctas.size !== 1) {
      agregarError(ctx, ['correctOptionIds'], 'Indica exactamente una opción correcta.')
    }
    if (pregunta.type === 'VERDADERO_FALSO' && pregunta.options.length !== 2) {
      agregarError(ctx, ['options'], 'Verdadero o falso requiere exactamente dos opciones.')
    }
    if (pregunta.type === 'VERDADERO_FALSO' && (!textos.has('verdadero') || !textos.has('falso'))) {
      agregarError(ctx, ['options'], 'Usa las opciones Verdadero y Falso.')
    }
  })

export const EscenarioBaseSchema = z
  .object({
    situation: TextoSchema,
    options: z
      .array(z.object({ choice: TextoSchema.max(500), consequence: TextoSchema }).strict())
      .min(2),
  })
  .strict()

export const CapsulaTeoriaSchema = z
  .object({
    title: TextoSchema.max(200),
    sourceReference: ReferenciaFuenteSchema,
    summaryText: TextoSchema,
    questions: z.array(PreguntaSchema),
    scenarios: z.array(EscenarioBaseSchema),
  })
  .strict()
  .superRefine(({ questions }, ctx) => {
    validarIdsUnicos(questions, 'questions', ctx)
  })

export type Pregunta = z.infer<typeof PreguntaSchema>
export type EscenarioBase = z.infer<typeof EscenarioBaseSchema>
export type CapsulaTeoria = z.infer<typeof CapsulaTeoriaSchema>
