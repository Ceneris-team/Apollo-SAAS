import { z } from 'zod'
import { agregarError, ElementoSchema, validarIdsUnicos } from '../comun.js'

export const OrdenObjeto = z
  .object({
    tipo: z.literal('orden'),
    pasos: z
      .array(ElementoSchema.extend({ posicion: z.number().int().min(1).max(10) }))
      .min(3)
      .max(10),
  })
  .strict()

export function validarOrden({ pasos }: z.infer<typeof OrdenObjeto>, ctx: z.RefinementCtx) {
  validarIdsUnicos(pasos, 'pasos', ctx)
  const posiciones = new Set<number>()
  pasos.forEach(({ posicion }, indice) => {
    if (posicion > pasos.length || posiciones.has(posicion)) {
      agregarError(
        ctx,
        ['pasos', indice, 'posicion'],
        `Usa cada posición de 1 a ${pasos.length} una vez.`,
      )
    }
    posiciones.add(posicion)
  })
}

export const OrdenSchema = OrdenObjeto.superRefine(validarOrden)
