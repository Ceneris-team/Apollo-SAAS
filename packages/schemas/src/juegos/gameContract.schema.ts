import { z } from 'zod'
import { agregarError, IdSchema, TextoSchema } from '../comun.js'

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

export const espaciosImagenJuegoSchema = z
  .array(
    z
      .object({
        id: IdSchema.regex(/^foto-[a-z0-9-]+$/, 'Usa un identificador como foto-1.'),
        descripcion: TextoSchema.max(300, 'Describe la foto en hasta 300 caracteres.'),
        soloTexto: z.boolean().optional(),
      })
      .strict(),
  )
  .max(10)
  .superRefine((espacios, ctx) => {
    const ids = new Set<string>()
    espacios.forEach(({ id }, i) => {
      if (ids.has(id)) agregarError(ctx, [i, 'id'], 'El ID del espacio está repetido.')
      ids.add(id)
    })
  })

export const gameContractSchema = gameTemplateReferenceSchema
  .extend({
    assets: z.record(IdSchema, assetUrlSchema).optional(),
    espaciosImagen: espaciosImagenJuegoSchema.optional(),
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

export function validarEspaciosImagenPendientes(
  { espaciosImagen, assets }: Pick<GameContract, 'espaciosImagen' | 'assets'>,
  ctx: z.RefinementCtx,
) {
  espaciosImagen?.forEach(({ id, soloTexto }, i) => {
    if ((assets && Object.hasOwn(assets, id)) || soloTexto)
      agregarError(ctx, ['espaciosImagen', i], 'La foto se adjunta después de generar el juego.')
  })
}

export function espaciosImagenPublicos(
  espaciosImagen: GameContract['espaciosImagen'],
  assets: GameContract['assets'],
) {
  if (!espaciosImagen?.length) return undefined
  const resueltos = espaciosImagen.filter(
    ({ id, soloTexto }) => (!!assets && Object.hasOwn(assets, id)) || soloTexto === true,
  )
  return resueltos.length > 0 ? resueltos : undefined
}

export function gameTemplateKey({ templateId, version }: GameTemplateReference) {
  return `${templateId}:${version}`
}
