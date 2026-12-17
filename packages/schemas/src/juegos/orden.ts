import { z } from 'zod'
import { agregarError, ElementoSchema, validarIdsUnicos } from '../comun.js'

/** HU-37: todos los formatos de ordenar comparten los mismos límites y mensajes. */
export function pasosOrdenSchema<T extends z.ZodTypeAny>(paso: T) {
  return z
    .array(paso, {
      required_error: 'Ingresa los pasos del procedimiento.',
      invalid_type_error: 'Los pasos deben ser una lista.',
    })
    .min(3, 'El juego debe tener al menos 3 pasos.')
    .max(10, 'El juego debe tener como máximo 10 pasos.')
}

export const OrdenObjeto = z
  .object({
    tipo: z.literal('orden'),
    pasos: pasosOrdenSchema(
      ElementoSchema.extend({
        posicion: z
          .number({
            required_error: 'Ingresa la posición del paso.',
            invalid_type_error: 'La posición debe ser un número.',
          })
          .int('La posición debe ser un número entero.')
          .min(1, 'La posición debe ser como mínimo 1.')
          .max(10, 'La posición debe ser como máximo 10.'),
      }),
    ),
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
