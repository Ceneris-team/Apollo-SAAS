import { z } from 'zod'
import { IdSchema } from '../comun.js'

const pointsSchema = z.number().min(0).max(1_000_000).multipleOf(0.01)
const templateIdSchema = z
  .string()
  .max(80)
  .regex(/^[a-z][a-z0-9_-]*$/)
const versionSchema = z
  .string()
  .max(32)
  .regex(/^\d+\.\d+(?:\.\d+)?$/)
const assetUrlSchema = z.string().refine((value) => {
  if (/\s/.test(value)) return false
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) return true
  if (!/^https?:\/\//i.test(value)) return false
  const url = URL.parse(value)
  return url !== null && !url.username && !url.password
}, 'Usa una URL HTTP(S) o una ruta local absoluta.')

export const gameTemplateReferenceSchema = z.object({
  templateId: templateIdSchema,
  version: versionSchema,
})

export const gameContractSchema = gameTemplateReferenceSchema
  .extend({
    assets: z.record(IdSchema, assetUrlSchema).optional(),
    config: z
      .object({
        pointsPerHit: pointsSchema,
        passingScore: pointsSchema,
        requireCompletion: z.boolean(),
      })
      .strict(),
    data: z.record(z.string(), z.unknown()),
  })
  .strict()

export type GameContract = z.infer<typeof gameContractSchema>
export type GameTemplateReference = z.infer<typeof gameTemplateReferenceSchema>

export function gameTemplateKey({ templateId, version }: GameTemplateReference) {
  return `${templateId}:${version}`
}
