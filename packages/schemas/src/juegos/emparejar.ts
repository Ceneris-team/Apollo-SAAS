import { z } from 'zod'
import { agregarError, IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'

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
  const vistos = new Set<string>()
  const clave = (pieza: z.infer<typeof PiezaSchema>) =>
    pieza.tipo === 'texto'
      ? ['texto', pieza.texto.toLowerCase().replace(/\s+/g, ' ')]
      : ['imagen', pieza.url]
  pares.forEach(({ izquierda, derecha }, indice) => {
    const par = JSON.stringify([clave(izquierda), clave(derecha)])
    if (vistos.has(par)) agregarError(ctx, ['pares', indice], 'Este par ya existe.')
    vistos.add(par)
  })
}

export const EmparejarSchema = EmparejarObjeto.superRefine(validarEmparejar)
