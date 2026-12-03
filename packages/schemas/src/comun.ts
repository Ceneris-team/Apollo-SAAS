import { z } from 'zod'

export const IdSchema = z.string().trim().min(1).max(80)
export const TextoSchema = z.string().trim().min(1).max(5000)
export const ElementoSchema = z.object({ id: IdSchema, texto: TextoSchema.max(200) }).strict()
export const PuntajeSchema = z.number().int().min(0).max(100)

export type Id = z.infer<typeof IdSchema>
export type Texto = z.infer<typeof TextoSchema>
export type Elemento = z.infer<typeof ElementoSchema>
export type Puntaje = z.infer<typeof PuntajeSchema>

export function agregarError(ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })
}

export function validarIdsUnicos(
  elementos: readonly { id: string }[],
  campo: string,
  ctx: z.RefinementCtx,
) {
  const ids = new Set<string>()
  elementos.forEach(({ id }, indice) => {
    if (ids.has(id)) agregarError(ctx, [campo, indice, 'id'], 'El ID está repetido.')
    ids.add(id)
  })
  return ids
}
