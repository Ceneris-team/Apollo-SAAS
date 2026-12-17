import { z } from 'zod'

export const IdSchema = z
  .string({
    required_error: 'El identificador es obligatorio.',
    invalid_type_error: 'El identificador debe ser texto.',
  })
  .trim()
  .min(1, 'El identificador es obligatorio.')
  .max(80, 'El identificador admite hasta 80 caracteres.')
export const TextoSchema = z
  .string({
    required_error: 'El texto es obligatorio.',
    invalid_type_error: 'Ingresa un texto válido.',
  })
  .trim()
  .min(1, 'El texto es obligatorio.')
  .max(5000, 'El texto admite hasta 5000 caracteres.')
export const ElementoSchema = z
  .object({ id: IdSchema, texto: TextoSchema.max(200, 'El texto admite hasta 200 caracteres.') })
  .strict()
export const PuntajeSchema = z.number().int().min(0).max(100)

export type Id = z.infer<typeof IdSchema>
export type Texto = z.infer<typeof TextoSchema>
export type Elemento = z.infer<typeof ElementoSchema>
export type Puntaje = z.infer<typeof PuntajeSchema>

export function agregarError(ctx: z.RefinementCtx, path: (string | number)[], message: string) {
  ctx.addIssue({ code: z.ZodIssueCode.custom, path, message })
}

/** Identifica el mismo texto visible con diferencias de espacios, mayúsculas o Unicode. */
export function claveTexto(texto: string) {
  return texto.normalize('NFC').trim().replace(/\s+/g, ' ').toLowerCase()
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
