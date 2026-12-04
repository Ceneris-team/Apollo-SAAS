import { z } from 'zod'
import { IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'

const PiezaSchema = z.discriminatedUnion('tipo', [
  z.object({ tipo: z.literal('texto'), texto: TextoSchema.max(200) }).strict(),
  z
    .object({
      tipo: z.literal('imagen'),
      url: z
        .string()
        .trim()
        .max(2048)
        .url()
        .regex(/^https?:\/\//i, 'Usa una URL HTTP o HTTPS.'),
      textoAlternativo: TextoSchema.max(200).optional(),
    })
    .strict(),
])

export const EmparejarObjeto = z
  .object({
    tipo: z.literal('emparejar'),
    pares: z
      .array(z.object({ id: IdSchema, izquierda: PiezaSchema, derecha: PiezaSchema }).strict())
      .min(3)
      .max(8),
  })
  .strict()

export function validarEmparejar({ pares }: z.infer<typeof EmparejarObjeto>, ctx: z.RefinementCtx) {
  validarIdsUnicos(pares, 'pares', ctx)
}

export const EmparejarSchema = EmparejarObjeto.superRefine(validarEmparejar)
