import { z } from 'zod'
import { ElementoSchema, validarIdsUnicos } from '../comun.js'

export const VerdaderoFalsoObjeto = z
  .object({
    tipo: z.literal('verdadero_falso'),
    tiempoPorAfirmacionSeg: z.number().int().min(5).max(120),
    afirmaciones: z
      .array(ElementoSchema.extend({ esVerdadera: z.boolean() }))
      .min(5)
      .max(15),
  })
  .strict()

export function validarVerdaderoFalso(
  { afirmaciones }: z.infer<typeof VerdaderoFalsoObjeto>,
  ctx: z.RefinementCtx,
) {
  validarIdsUnicos(afirmaciones, 'afirmaciones', ctx)
}

export const VerdaderoFalsoSchema = VerdaderoFalsoObjeto.superRefine(validarVerdaderoFalso)
