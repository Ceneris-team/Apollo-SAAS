import { z } from 'zod'
import { agregarError, ElementoSchema, IdSchema, validarIdsUnicos } from '../comun.js'

export const ClasificacionObjeto = z
  .object({
    tipo: z.literal('clasificacion'),
    columnas: z.array(ElementoSchema).min(2).max(4),
    tarjetas: z
      .array(ElementoSchema.extend({ columnaId: IdSchema }))
      .min(4)
      .max(12),
  })
  .strict()

export function validarClasificacion(
  juego: z.infer<typeof ClasificacionObjeto>,
  ctx: z.RefinementCtx,
) {
  const columnas = validarIdsUnicos(juego.columnas, 'columnas', ctx)
  validarIdsUnicos(juego.tarjetas, 'tarjetas', ctx)
  const utilizadas = new Set(juego.tarjetas.map(({ columnaId }) => columnaId))
  juego.columnas.forEach(({ id }, indice) => {
    if (!utilizadas.has(id))
      agregarError(ctx, ['columnas', indice], 'La columna debe tener al menos una tarjeta.')
  })
  juego.tarjetas.forEach(({ columnaId }, indice) => {
    if (!columnas.has(columnaId)) {
      agregarError(ctx, ['tarjetas', indice, 'columnaId'], 'La columna indicada no existe.')
    }
  })
}

export const ClasificacionSchema = ClasificacionObjeto.superRefine(validarClasificacion)
