import { z } from 'zod'
import { agregarError, claveTexto, IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'
import { ElementoJuegoSchema } from './iconos.js'
import { espaciosImagenPublicos, gameContractSchema } from './gameContract.schema.js'
import type { GameReviewItem } from './evaluation.js'

export const templateIdsSeleccion = [
  'classify_blocks',
  'match_pairs',
  'true_false',
  'decision_scenario',
] as const
const referencia = gameContractSchema.extend({
  templateId: z.enum(templateIdsSeleccion),
  version: z.enum(['1.0', '1.1']),
})
const elementoSeleccion = ElementoJuegoSchema.extend({
  imagenUrl: z
    .string()
    .trim()
    .max(2048)
    .refine((url) => {
      if (/\s|\\/.test(url)) return false
      if (url.startsWith('/') && !url.startsWith('//')) return true
      const parsed = URL.parse(url)
      return (
        !!parsed &&
        ['https:', 'http:'].includes(parsed.protocol) &&
        !parsed.username &&
        !parsed.password
      )
    }, 'Usa una URL de imagen HTTP(S) o una ruta local absoluta.')
    .optional(),
})
const datos = z
  .object({
    opciones: z.array(elementoSeleccion).min(2).max(24),
    segundos: z.number().int().min(5).max(120).optional(),
  })
  .strict()
const itemPublico = elementoSeleccion.extend({ opcionesIds: z.array(IdSchema).min(2).max(24) })
function validarEstructuraSeleccion(
  {
    templateId,
    data,
  }: {
    templateId: (typeof templateIdsSeleccion)[number]
    data: { opciones: z.infer<typeof elementoSeleccion>[]; items: z.infer<typeof itemPublico>[] }
  },
  ctx: z.RefinementCtx,
) {
  if (templateId === 'match_pairs') {
    for (const campo of ['items', 'opciones'] as const) {
      const vistos = new Set<string>()
      data[campo].forEach(({ texto, imagenUrl }, indice) => {
        const clave = imagenUrl
          ? `imagen:${URL.parse(imagenUrl)?.href ?? imagenUrl}`
          : `texto:${claveTexto(texto)}`
        if (vistos.has(clave))
          agregarError(
            ctx,
            ['data', campo, indice, 'texto'],
            'Esta pieza ya existe en el mismo lado del emparejamiento.',
          )
        vistos.add(clave)
      })
    }
  }
  if (templateId === 'classify_blocks') {
    const disponibles = new Set(data.items.flatMap(({ opcionesIds }) => opcionesIds))
    data.opciones.forEach(({ id }, indice) => {
      if (!disponibles.has(id))
        agregarError(
          ctx,
          ['data', 'opciones', indice],
          'La columna debe estar disponible para al menos una tarjeta.',
        )
    })
    if (data.items.length < data.opciones.length)
      agregarError(ctx, ['data', 'items'], 'Debe haber al menos una tarjeta por columna.')
  }
}

function validarVersionSeleccion(
  { templateId, version }: z.infer<typeof referencia>,
  ctx: z.RefinementCtx,
) {
  if (version === '1.1' && templateId !== 'decision_scenario')
    agregarError(ctx, ['version'], 'Esta plantilla no tiene una versión 1.1.')
}

export const seleccionPublicaSchema = referencia
  .extend({
    data: datos
      .extend({ items: z.array(itemPublico).min(1).max(24) })
      .superRefine(({ opciones, items }, ctx) => {
        const ids = validarIdsUnicos(opciones, 'opciones', ctx)
        validarIdsUnicos(items, 'items', ctx)
        items.forEach(({ opcionesIds }, i) => {
          if (
            new Set(opcionesIds).size !== opcionesIds.length ||
            opcionesIds.some((id) => !ids.has(id))
          ) {
            ctx.addIssue({
              code: 'custom',
              path: ['items', i, 'opcionesIds'],
              message: 'Incluye opciones únicas y válidas.',
            })
          }
        })
      }),
  })
  .superRefine((contenido, ctx) => {
    validarVersionSeleccion(contenido, ctx)
    validarEstructuraSeleccion(contenido, ctx)
    if (contenido.templateId === 'decision_scenario' && contenido.version === '1.1') {
      if (contenido.data.opciones.length < 2 || contenido.data.opciones.length > 4)
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'opciones'],
          message: 'Un escenario debe tener entre 2 y 4 opciones por situación.',
        })
      contenido.data.items.forEach((item, indice) => {
        if (item.opcionesIds.length < 2 || item.opcionesIds.length > 4)
          ctx.addIssue({
            code: 'custom',
            path: ['data', 'items', indice, 'opcionesIds'],
            message: 'Cada situación debe tener entre 2 y 4 opciones.',
          })
      })
    }
  })
const seleccionRegistradaSchema = referencia
  .extend({
    data: datos
      .extend({
        items: z
          .array(itemPublico.extend({ correctaId: IdSchema, explanation: TextoSchema }))
          .min(1)
          .max(24),
      })
      .superRefine(({ opciones, items }, ctx) => {
        const ids = validarIdsUnicos(opciones, 'opciones', ctx)
        validarIdsUnicos(items, 'items', ctx)
        items.forEach(({ opcionesIds, correctaId }, i) => {
          if (
            new Set(opcionesIds).size !== opcionesIds.length ||
            !opcionesIds.includes(correctaId) ||
            opcionesIds.some((id) => !ids.has(id))
          ) {
            ctx.addIssue({
              code: 'custom',
              path: ['items', i, 'opcionesIds'],
              message: 'Incluye opciones únicas, válidas y con una respuesta correcta.',
            })
          }
        })
      }),
  })
  .superRefine((contenido, ctx) => {
    validarVersionSeleccion(contenido, ctx)
    const { templateId, data } = contenido
    if (
      templateId === 'match_pairs' &&
      new Set(data.items.map(({ correctaId }) => correctaId)).size !== data.items.length
    ) {
      ctx.addIssue({
        code: 'custom',
        path: ['data', 'items'],
        message: 'Cada pareja debe tener un destino correcto distinto.',
      })
    }
  })

export const seleccionSchema = seleccionRegistradaSchema.superRefine(
  ({ templateId, data }, ctx) => {
    validarEstructuraSeleccion({ templateId, data }, ctx)
    if (templateId === 'decision_scenario') {
      if (data.opciones.length < 2 || data.opciones.length > 4)
        ctx.addIssue({
          code: 'custom',
          path: ['data', 'opciones'],
          message: 'Un escenario debe tener entre 2 y 4 opciones por situación.',
        })
      data.opciones.forEach((opcion, indice) => {
        if (!opcion.consecuencia?.trim())
          ctx.addIssue({
            code: 'custom',
            path: ['data', 'opciones', indice, 'consecuencia'],
            message: 'Cada opción del escenario debe tener una consecuencia.',
          })
      })
      data.items.forEach((item, indice) => {
        if (item.opcionesIds.length < 2 || item.opcionesIds.length > 4)
          ctx.addIssue({
            code: 'custom',
            path: ['data', 'items', indice, 'opcionesIds'],
            message: 'Cada situación debe tener entre 2 y 4 opciones.',
          })
      })
    }
    if (templateId === 'classify_blocks') {
      const asignadas = new Set(data.items.map(({ correctaId }) => correctaId))
      data.opciones.forEach(({ id }, indice) => {
        if (!asignadas.has(id))
          agregarError(
            ctx,
            ['data', 'opciones', indice],
            'La columna debe tener al menos una tarjeta correcta.',
          )
      })
    }
  },
)

/** Solo para obtener los IDs de un intento previamente calificado y persistido. */
export function idsSeleccionRegistrada(contenido: unknown) {
  return seleccionRegistradaSchema.parse(contenido).data.items.map(({ id }) => id)
}

export type SeleccionPublica = z.infer<typeof seleccionPublicaSchema>
type Seleccion = z.infer<typeof seleccionSchema>
const respuesta = z
  .array(z.object({ itemId: IdSchema, opcionId: IdSchema.nullable() }).strict())
  .min(1)
  .max(24)
export type RespuestaSeleccion = z.infer<typeof respuesta>

function mezclar<T>(lista: readonly T[]): T[] {
  const copia = [...lista]
  for (let i = copia.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1))
    const anterior = copia[i]
    copia[i] = copia[j]
    copia[j] = anterior
  }
  return copia
}

/** DEF-185: contenido publicado que se reproduce: estructura válida, sin límites de autoría. */
const seleccionReproducibleSchema = seleccionRegistradaSchema.superRefine((contenido, ctx) => {
  if (contenido.templateId === 'decision_scenario' && contenido.version === '1.0') {
    validarEstructuraSeleccion(contenido, ctx)
    return
  }
  const validado = seleccionSchema.safeParse(contenido)
  if (!validado.success) for (const issue of validado.error.issues) ctx.addIssue(issue)
})

/** La versión nueva exige las consecuencias; las revisiones 1.0 conservan su contrato. */
export function parseSeleccionReproducible(input: unknown) {
  return seleccionReproducibleSchema.parse(input)
}

type Items = SeleccionPublica['data']['items']

export const seleccionGame = {
  schema: seleccionSchema,
  /**
   * DEF-5013: la versión 1.0 del escenario conserva su contrato de reproducción.
   * La 1.1 exige las nuevas reglas de autoría también al reproducir.
   */
  playSchema: seleccionReproducibleSchema,
  publicSchema: seleccionPublicaSchema,
  toPublic({
    templateId,
    version,
    config,
    data,
    assets,
    espaciosImagen,
  }: Seleccion): SeleccionPublica {
    const espaciosPublicos = espaciosImagenPublicos(espaciosImagen, assets)
    return {
      templateId,
      version,
      config,
      ...(assets && Object.keys(assets).length > 0 ? { assets } : {}),
      ...(espaciosPublicos ? { espaciosImagen: espaciosPublicos } : {}),
      data: {
        ...(data.segundos === undefined ? {} : { segundos: data.segundos }),
        opciones: mezclar(
          data.opciones.map(({ id, texto, icono, imagenUrl, consecuencia }) => ({
            id,
            texto,
            ...(icono && { icono }),
            ...(imagenUrl && { imagenUrl }),
            ...(consecuencia && { consecuencia }),
          })),
        ),
        // DEF-166: el escenario se juega paso a paso, así que su orden no se mezcla;
        // si cambiara en cada apertura, el punto guardado de HU-47 no se podría retomar.
        items: (templateId === 'decision_scenario' ? (x: Items) => x : mezclar)(
          data.items.map(({ id, texto, icono, imagenUrl, opcionesIds }) => ({
            id,
            texto,
            ...(icono && { icono }),
            ...(imagenUrl && { imagenUrl }),
            opcionesIds: mezclar(opcionesIds),
          })),
        ),
      },
    }
  },
  answerSchema(content: SeleccionPublica) {
    const items = new Map(content.data.items.map((item) => [item.id, item]))
    return respuesta.refine((answers) => {
      if (
        answers.length !== items.size ||
        new Set(answers.map(({ itemId }) => itemId)).size !== items.size
      )
        return false
      if (
        content.templateId === 'match_pairs' &&
        new Set(answers.map(({ opcionId }) => opcionId)).size !== items.size
      )
        return false
      return answers.every(({ itemId, opcionId }) => {
        const item = items.get(itemId)
        return (
          !!item &&
          (opcionId === null
            ? content.templateId === 'true_false'
            : item.opcionesIds.includes(opcionId))
        )
      })
    }, 'Completa la actividad con respuestas válidas.')
  },
  score(content: Seleccion, answers: RespuestaSeleccion) {
    const ids = new Map(answers.map(({ itemId, opcionId }) => [itemId, opcionId]))
    return content.data.items.filter(({ id, correctaId }) => ids.get(id) === correctaId).length
  },
  review(content: Seleccion, answers: RespuestaSeleccion): GameReviewItem[] {
    const ids = new Map(answers.map(({ itemId, opcionId }) => [itemId, opcionId]))
    const textos = new Map(content.data.opciones.map(({ id, texto }) => [id, texto]))
    const consecuencias = new Map(
      content.data.opciones.map(({ id, consecuencia }) => [id, consecuencia]),
    )
    return content.data.items.flatMap(({ id, texto, correctaId, explanation }) => {
      const elegida = ids.get(id)
      return elegida === correctaId
        ? []
        : [
            {
              itemId: id,
              item: texto,
              userAnswer: elegida ? (textos.get(elegida) ?? 'Sin respuesta') : 'Sin respuesta',
              correctAnswer: textos.get(correctaId) ?? correctaId,
              explanation:
                content.templateId === 'decision_scenario'
                  ? (consecuencias.get(elegida ?? '') ??
                    consecuencias.get(correctaId) ??
                    explanation)
                  : explanation,
            },
          ]
    })
  },
}
