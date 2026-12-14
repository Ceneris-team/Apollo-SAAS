import { z } from 'zod'
import { IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'
import { ElementoJuegoSchema } from './iconos.js'
import { gameContractSchema } from './gameContract.schema.js'
import type { GameReviewItem } from './evaluation.js'

export const templateIdsSeleccion = [
  'classify_blocks',
  'match_pairs',
  'true_false',
  'decision_scenario',
] as const
const referencia = gameContractSchema.extend({
  templateId: z.enum(templateIdsSeleccion),
  version: z.literal('1.0'),
})
const datos = z
  .object({
    opciones: z.array(ElementoJuegoSchema).min(2).max(24),
    segundos: z.number().int().min(5).max(120).optional(),
  })
  .strict()
const itemPublico = ElementoJuegoSchema.extend({ opcionesIds: z.array(IdSchema).min(2).max(24) })
export const seleccionPublicaSchema = referencia.extend({
  data: datos.extend({ items: z.array(itemPublico).min(1).max(24) }),
})
export const seleccionSchema = referencia
  .extend({
    data: datos
      .extend({
        items: z
          .array(itemPublico.extend({ correctaId: IdSchema, explanation: TextoSchema }))
          .min(1)
          .max(24),
      })
      .superRefine(({ opciones, items }, ctx) => {
        const ids = validarIdsUnicos(opciones, 'opciones', ctx)
        validarIdsUnicos(items, 'items', ctx)
        items.forEach(({ opcionesIds, correctaId }, i) => {
          if (
            new Set(opcionesIds).size !== opcionesIds.length ||
            !opcionesIds.includes(correctaId) ||
            opcionesIds.some((id) => !ids.has(id))
          ) {
            ctx.addIssue({
              code: 'custom',
              path: ['items', i, 'opcionesIds'],
              message: 'Incluye opciones únicas, válidas y con una respuesta correcta.',
            })
          }
        })
      }),
  })
  .superRefine(({ templateId, data }, ctx) => {
    if (
      templateId === 'match_pairs' &&
      new Set(data.items.map(({ correctaId }) => correctaId)).size !== data.items.length
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'items'],
        message: 'Cada pareja debe tener un destino correcto distinto.',
      })
    }
  })

export type SeleccionPublica = z.infer<typeof seleccionPublicaSchema>
type Seleccion = z.infer<typeof seleccionSchema>
const respuesta = z
  .array(z.object({ itemId: IdSchema, opcionId: IdSchema.nullable() }).strict())
  .min(1)
  .max(24)
export type RespuestaSeleccion = z.infer<typeof respuesta>

function mezclar<T>(lista: readonly T[]): T[] {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const anterior = copia[i]
    copia[i] = copia[j]
    copia[j] = anterior
  }
  return copia
}

export const seleccionGame = {
  schema: seleccionSchema,
  publicSchema: seleccionPublicaSchema,
  toPublic({ templateId, version, config, data }: Seleccion): SeleccionPublica {
    return {
      templateId,
      version,
      config,
      data: {
        ...(data.segundos === undefined ? {} : { segundos: data.segundos }),
        opciones: mezclar(data.opciones),
        items: mezclar(
          data.items.map(({ id, texto, icono, opcionesIds }) => ({
            id,
            texto,
            ...(icono && { icono }),
            opcionesIds: mezclar(opcionesIds),
          })),
        ),
      },
    }
  },
  answerSchema(content: Seleccion) {
    const items = new Map(content.data.items.map((item) => [item.id, item]))
    return respuesta.refine((answers) => {
      if (
        answers.length !== items.size ||
        new Set(answers.map(({ itemId }) => itemId)).size !== items.size
      )
        return false
      if (
        content.templateId === 'match_pairs' &&
        new Set(answers.map(({ opcionId }) => opcionId)).size !== items.size
      )
        return false
      return answers.every(({ itemId, opcionId }) => {
        const item = items.get(itemId)
        return (
          !!item &&
          (opcionId === null
            ? content.templateId === 'true_false'
            : item.opcionesIds.includes(opcionId))
        )
      })
    }, 'Completa la actividad con respuestas válidas.')
  },
  score(content: Seleccion, answers: RespuestaSeleccion) {
    const ids = new Map(answers.map(({ itemId, opcionId }) => [itemId, opcionId]))
    return content.data.items.filter(({ id, correctaId }) => ids.get(id) === correctaId).length
  },
  review(content: Seleccion, answers: RespuestaSeleccion): GameReviewItem[] {
    const ids = new Map(answers.map(({ itemId, opcionId }) => [itemId, opcionId]))
    const textos = new Map(content.data.opciones.map(({ id, texto }) => [id, texto]))
    return content.data.items.flatMap(({ id, texto, correctaId, explanation }) => {
      const elegida = ids.get(id)
      return elegida === correctaId
        ? []
        : [
            {
              itemId: id,
              item: texto,
              userAnswer: elegida ? (textos.get(elegida) ?? 'Sin respuesta') : 'Sin respuesta',
              correctAnswer: textos.get(correctaId) ?? correctaId,
              explanation,
            },
          ]
    })
  },
}
