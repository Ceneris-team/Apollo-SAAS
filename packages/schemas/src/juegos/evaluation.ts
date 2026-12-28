import { z } from 'zod'
import { IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'
import { ElementoJuegoSchema, IconoJuegoSchema } from './iconos.js'
import {
  espaciosImagenPublicos,
  gameContractSchema,
  gameTemplateKey,
} from './gameContract.schema.js'
import type { GameContract } from './gameContract.schema.js'
import { scoreGame } from './score.js'
import {
  idsSeleccionRegistrada,
  parseSeleccionReproducible,
  seleccionGame,
  type RespuestaSeleccion,
} from './selectionGame.js'
import { pasosOrdenSchema } from './orden.js'

const steps = pasosOrdenSchema(ElementoJuegoSchema.extend({ explanation: TextoSchema }))
export const ordenarContentSchema = z
  .object({
    type: z.literal('ordenar'),
    version: z.literal(1),
    content: z
      .object({
        steps: pasosOrdenSchema(
          z
            .object({
              id: IdSchema,
              text: TextoSchema.max(200, 'El texto del paso admite hasta 200 caracteres.'),
              explanation: TextoSchema,
              icono: IconoJuegoSchema.optional(),
            })
            .strict(),
        ),
      })
      .strict(),
  })
  .strict()
  .superRefine(({ content }, ctx) => validarIdsUnicos(content.steps, 'steps', ctx))

const orderSchema = gameContractSchema.extend({
  templateId: z.literal('drag_drop_blocks'),
  version: z.literal('1.0'),
  data: z
    .object({ steps })
    .strict()
    .superRefine(({ steps }, ctx) => validarIdsUnicos(steps, 'steps', ctx)),
})
const orderPublicSchema = orderSchema.extend({
  data: z
    .object({ steps: pasosOrdenSchema(ElementoJuegoSchema) })
    .strict()
    .superRefine(({ steps }, ctx) => validarIdsUnicos(steps, 'steps', ctx)),
})
const orderAnswer = pasosOrdenSchema(IdSchema).refine(
  (ids) => new Set(ids).size === ids.length,
  'Hay identificadores repetidos.',
)

const pdfPublicSchema = gameContractSchema
  .extend({
    templateId: z.literal('document_viewer'),
    version: z.literal('1.0'),
    assets: gameContractSchema.shape.assets.unwrap(),
    data: z
      .object({
        title: TextoSchema.max(200),
        documentAsset: IdSchema,
        pages: z.number().int().min(1).max(10_000),
      })
      .strict(),
  })
  .superRefine(({ data, assets }, ctx) => {
    if (!Object.hasOwn(assets, data.documentAsset)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['data', 'documentAsset'],
        message: 'El PDF debe estar referenciado en assets.',
      })
    }
  })
const pdfAnswer = z.object({ lastPage: z.number().int().min(1).max(10_000) }).strict()

export interface GameReviewItem {
  itemId: string
  item: string
  userAnswer: string
  correctAnswer: string
  explanation: string
}

export type GameConsequence = {
  itemId: string
  item: string
  userAnswer: string
  consequence: string
}

export interface EvaluatedGame {
  score: number
  maxScore: number
  passed: boolean
  answers: string[] | { lastPage: number } | RespuestaSeleccion
  review: GameReviewItem[]
  consequences?: GameConsequence[]
  pasos?: { id: string; texto: string }[]
}

function shuffle<T>(items: readonly T[], random: () => number): T[] {
  const copy = [...items]
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1))
    ;[copy[i], copy[j]] = [copy[j], copy[i]]
  }
  return copy
}

export const orderGame = {
  schema: orderSchema,
  publicSchema: orderPublicSchema,
  toPublic(content: z.infer<typeof orderSchema>, random = Math.random) {
    const { templateId, version, config, data, assets, espaciosImagen } = content
    const ordenados = shuffle(
      data.steps.map(({ id, texto, icono }) => ({ id, texto, ...(icono && { icono }) })),
      random,
    )
    if (ordenados.every(({ id }, i) => id === data.steps[i].id)) {
      const primero = ordenados.shift()
      if (primero) ordenados.push(primero)
    }
    const espaciosPublicos = espaciosImagenPublicos(espaciosImagen, assets)
    return {
      templateId,
      version,
      config,
      ...(assets && Object.keys(assets).length > 0 ? { assets } : {}),
      ...(espaciosPublicos ? { espaciosImagen: espaciosPublicos } : {}),
      data: {
        steps: ordenados,
      },
    }
  },
  answerSchema(content: z.infer<typeof orderPublicSchema>) {
    const valid = new Set(content.data.steps.map(({ id }) => id))
    return orderAnswer.refine(
      (ids) => ids.length === valid.size && ids.every((id) => valid.has(id)),
      'Envía cada paso de esta actividad exactamente una vez.',
    )
  },
  score(content: z.infer<typeof orderSchema>, answer: string[]) {
    return content.data.steps.filter(({ id }, index) => answer[index] === id).length
  },
  review(content: z.infer<typeof orderSchema>, answer: string[]): GameReviewItem[] {
    const positions = new Map(answer.map((id, index) => [id, index + 1]))
    return content.data.steps.flatMap(({ id, texto, explanation }, index) =>
      answer[index] === id
        ? []
        : [
            {
              itemId: id,
              item: texto,
              userAnswer: `Posición ${positions.get(id)}`,
              correctAnswer: `Posición ${index + 1}`,
              explanation,
            },
          ],
    )
  },
}

export const pdfGame = {
  schema: pdfPublicSchema,
  publicSchema: pdfPublicSchema,
  toPublic(content: z.infer<typeof pdfPublicSchema>) {
    const { templateId, version, config, data, assets } = content
    return {
      templateId,
      version,
      config,
      data,
      assets: { [data.documentAsset]: assets[data.documentAsset] },
    }
  },
  answerSchema(content: z.infer<typeof pdfPublicSchema>) {
    return pdfAnswer.refine(
      ({ lastPage }) => lastPage === content.data.pages,
      'Completa todas las páginas del documento.',
    )
  },
  score(content: z.infer<typeof pdfPublicSchema>, answer: z.infer<typeof pdfAnswer>) {
    return Number(answer.lastPage === content.data.pages)
  },
  review(): GameReviewItem[] {
    return []
  },
}

export const evaluationTemplates = {
  'drag_drop_blocks:1.0': {
    ...orderGame,
    titulo: 'Ordenar pasos',
    descripcion: 'Organiza los pasos en la secuencia correcta.',
  },
  'document_viewer:1.0': {
    ...pdfGame,
    titulo: 'Visor de documentos',
    descripcion: 'Configura la lectura de un PDF.',
  },
  'classify_blocks:1.0': {
    ...seleccionGame,
    titulo: 'Clasificación',
    descripcion: 'Distribuye las tarjetas en categorías.',
  },
  'match_pairs:1.0': {
    ...seleccionGame,
    titulo: 'Emparejar elementos',
    descripcion: 'Relaciona cada pieza con su pareja correcta.',
  },
  'true_false:1.0': {
    ...seleccionGame,
    titulo: 'Verdadero o falso',
    descripcion: 'Marca la veracidad de cada afirmación.',
  },
  'decision_scenario:1.0': {
    ...seleccionGame,
    titulo: 'Escenario de decisión',
    descripcion: 'Plantea situaciones con distintas decisiones.',
  },
  'decision_scenario:1.1': {
    ...seleccionGame,
    titulo: 'Escenario de decisión',
    descripcion: 'Plantea situaciones con distintas decisiones.',
  },
} as const

type PlantillaRegistrada = keyof typeof evaluationTemplates extends `${infer Id}:${string}`
  ? Id
  : never

/** El catálogo visible se deriva del mismo registro que valida los contratos. */
export const gameTemplates = Object.entries(evaluationTemplates)
  .filter(([clave]) => clave !== 'decision_scenario:1.0')
  .map(([clave, plantilla]) => {
    const [templateId, version] = clave.split(':')
    return {
      templateId: templateId as PlantillaRegistrada,
      version,
      titulo: plantilla.titulo,
      descripcion: plantilla.descripcion,
    }
  })

export function getPublicGameSchema(reference: Pick<GameContract, 'templateId' | 'version'>) {
  const schema: z.ZodType<GameContract> | undefined = getEvaluationTemplate(reference)?.publicSchema
  return schema?.refine(
    (content) =>
      content.templateId === reference.templateId && content.version === reference.version,
    {
      path: ['templateId'],
      message: 'La plantilla no coincide con la actividad solicitada.',
    },
  )
}

/** Valida respuestas con los datos públicos, sin necesitar las soluciones. */
export function validatePublicGameAnswer(input: GameContract, submitted: unknown) {
  if (input.templateId === 'drag_drop_blocks')
    return orderGame.answerSchema(orderPublicSchema.parse(input)).safeParse(submitted)
  if (input.templateId === 'document_viewer')
    return pdfGame.answerSchema(pdfPublicSchema.parse(input)).safeParse(submitted)
  return seleccionGame.answerSchema(seleccionGame.publicSchema.parse(input)).safeParse(submitted)
}

export function getEvaluationSchema(
  reference: Pick<GameContract, 'templateId' | 'version'>,
): z.ZodType<GameContract> | undefined {
  const schema: z.ZodType<GameContract> | undefined = getEvaluationTemplate(reference)?.schema
  return schema
    ?.refine(
      (content) =>
        content.templateId === reference.templateId && content.version === reference.version,
      {
        path: ['templateId'],
        message: 'La plantilla no coincide con la actividad solicitada.',
      },
    )
    .superRefine((content, ctx) => {
      if (content.templateId !== reference.templateId) return
      const issue = errorPuntajeJuego(content)
      if (issue) ctx.addIssue(issue)
    })
}

export const getGameContractSchema = getEvaluationSchema

function getEvaluationTemplate(reference: Pick<GameContract, 'templateId' | 'version'>) {
  const key = gameTemplateKey(reference)
  return Object.hasOwn(evaluationTemplates, key)
    ? evaluationTemplates[key as keyof typeof evaluationTemplates]
    : undefined
}

export function normalizeEvaluationContent(input: unknown) {
  return normalizarContenido(input, false)
}

/** Los cursos ya publicados conservan sus revisiones y sus elementos calificables. */
export function normalizePlayableEvaluationContent(input: unknown) {
  return normalizarContenido(input, true)
}

function normalizarContenido(input: unknown, reproducir: boolean) {
  if (z.object({ type: z.literal('ordenar') }).safeParse(input).success) {
    const { content } = ordenarContentSchema.parse(input)
    return orderSchema.parse({
      templateId: 'drag_drop_blocks',
      version: '1.0',
      config: {
        pointsPerHit: 1,
        passingScore: content.steps.length,
        requireCompletion: true,
      },
      data: {
        steps: content.steps.map(({ id, text, explanation, icono }) => ({
          id,
          texto: text,
          explanation,
          ...(icono && { icono }),
        })),
      },
    })
  }
  const reference = gameContractSchema.parse(input)
  if (!getEvaluationTemplate(reference)) {
    throw new z.ZodError([
      {
        code: 'custom',
        path: ['templateId'],
        message: `La plantilla «${reference.templateId}» versión ${reference.version} no existe. Plantillas disponibles: ${Object.keys(evaluationTemplates).join(', ')}.`,
      },
    ])
  }
  if (reference.templateId === 'drag_drop_blocks') return orderGame.schema.parse(input)
  if (reference.templateId === 'document_viewer') return pdfGame.schema.parse(input)
  return reproducir ? parseSeleccionReproducible(input) : seleccionGame.schema.parse(input)
}

/** Límites de autoría de HU-36/38/39; las revisiones históricas siguen siendo reproducibles. */
export function validarJuegoAutor(input: unknown) {
  const juego = normalizeEvaluationContent(input)
  validarPuntajeJuego(juego)
  if (juego.templateId === 'drag_drop_blocks' || juego.templateId === 'document_viewer')
    return juego
  const { items, opciones, segundos } = juego.data
  const errores: z.ZodIssue[] = []
  const regla = (ok: boolean, campo: string, message: string) => {
    if (!ok) errores.push({ code: 'custom', path: ['data', campo], message })
  }
  if (juego.templateId === 'match_pairs') {
    regla(
      items.length >= 3 && items.length <= 8 && items.length === opciones.length,
      'items',
      'Incluye entre 3 y 8 pares, con una pieza en cada lado por pareja.',
    )
    regla(
      items.every((i) => i.opcionesIds.length === opciones.length),
      'opciones',
      'Todas las piezas deben poder emparejarse con cualquier opción.',
    )
  }
  if (juego.templateId === 'classify_blocks') {
    regla(opciones.length >= 2 && opciones.length <= 4, 'opciones', 'Incluye entre 2 y 4 columnas.')
    regla(items.length >= 4 && items.length <= 12, 'items', 'Incluye entre 4 y 12 tarjetas.')
    regla(
      items.every((i) => i.opcionesIds.length === opciones.length),
      'opciones',
      'Cada tarjeta debe poder ubicarse en cualquier columna.',
    )
  }
  if (juego.templateId === 'true_false') {
    regla(items.length >= 5 && items.length <= 15, 'items', 'Incluye entre 5 y 15 afirmaciones.')
    regla(
      opciones.length === 2 &&
        new Set(opciones.map((o) => o.texto.trim().toLowerCase())).size === 2 &&
        opciones.every((o) => ['verdadero', 'falso'].includes(o.texto.trim().toLowerCase())),
      'opciones',
      'Las opciones deben ser Verdadero y Falso.',
    )
    regla(
      segundos !== undefined,
      'segundos',
      'Configura el tiempo por afirmación (5 a 120 segundos).',
    )
  }
  if (errores.length) throw new z.ZodError(errores)
  if (juego.templateId === 'decision_scenario') juego.version = '1.1'
  return juego
}

export function puntajeMaximoJuego(juego: GameContract) {
  const total =
    juego.templateId === 'document_viewer'
      ? 1
      : Array.isArray(juego.data.steps)
        ? juego.data.steps.length
        : Array.isArray(juego.data.items)
          ? juego.data.items.length
          : 0
  return (total * Math.round(juego.config.pointsPerHit * 100)) / 100
}

/** Mantiene reproducibles los juegos históricos; impide guardar o publicar un umbral imposible. */
export function validarPuntajeJuego(juego: ReturnType<typeof normalizeEvaluationContent>) {
  const issue = errorPuntajeJuego(juego)
  if (issue) throw new z.ZodError([issue])
}

function errorPuntajeJuego(juego: GameContract): z.ZodIssue | undefined {
  const maximo = puntajeMaximoJuego(juego)
  const { passingScore } = juego.config
  if (passingScore > maximo) {
    return {
      code: 'custom',
      path: ['config', 'passingScore'],
      message: `Puntaje mínimo configurado: ${passingScore}. El máximo alcanzable es ${maximo}. Ajusta el puntaje mínimo a ${maximo} o menos.`,
    }
  }
}

export function publicEvaluationContent(input: GameContract): GameContract {
  const contenido = normalizePlayableEvaluationContent(input)
  if (contenido.templateId === 'drag_drop_blocks') return orderGame.toPublic(contenido)
  if (contenido.templateId === 'document_viewer') return pdfGame.toPublic(contenido)
  return seleccionGame.toPublic(contenido)
}

/** Recupera los elementos calificables de una revisión de un intento ya registrado. */
export function idsEvaluacionRegistrada(input: unknown): string[] | null {
  const referencia = gameContractSchema.safeParse(input)
  if (
    referencia.success &&
    referencia.data.templateId !== 'drag_drop_blocks' &&
    referencia.data.templateId !== 'document_viewer'
  ) {
    return idsSeleccionRegistrada(input)
  }
  const contenido = normalizeEvaluationContent(input)
  if (contenido.templateId === 'document_viewer') return null
  return ('steps' in contenido.data ? contenido.data.steps : contenido.data.items).map(
    ({ id }) => id,
  )
}

export function evaluateGame(input: GameContract, submitted: unknown): EvaluatedGame {
  if (input.templateId === 'drag_drop_blocks') {
    const content = orderGame.schema.parse(input)
    const answer = orderGame.answerSchema(content).parse(submitted)
    return outcome(
      content.config,
      orderGame.score(content, answer),
      content.data.steps.length,
      answer,
      orderGame.review(content, answer),
      true,
    )
  }
  if (input.templateId === 'document_viewer') {
    const content = pdfGame.schema.parse(input)
    const answer = pdfGame.answerSchema(content).parse(submitted)
    return outcome(
      content.config,
      pdfGame.score(content, answer),
      1,
      answer,
      pdfGame.review(),
      true,
    )
  }
  const content = parseSeleccionReproducible(input)
  const answer = seleccionGame.answerSchema(content).parse(submitted)
  const resultado = outcome(
    content.config,
    seleccionGame.score(content, answer),
    content.data.items.length,
    answer,
    seleccionGame.review(content, answer),
    answer.every(({ opcionId }) => opcionId !== null),
  )
  if (content.templateId !== 'decision_scenario') return resultado
  const opciones = new Map(
    content.data.opciones.map(({ id, texto, consecuencia }) => [
      id,
      {
        texto,
        consecuencia,
      },
    ]),
  )
  const seleccionadas = new Map(answer.map(({ itemId, opcionId }) => [itemId, opcionId]))
  return {
    ...resultado,
    consequences: content.data.items.map(({ id, texto, correctaId, explanation }) => {
      const elegida = seleccionadas.get(id)
      const consecuencia =
        opciones.get(elegida ?? '')?.consecuencia ??
        opciones.get(correctaId)?.consecuencia ??
        explanation
      return {
        itemId: id,
        item: texto,
        userAnswer: elegida ? (opciones.get(elegida)?.texto ?? 'Sin respuesta') : 'Sin respuesta',
        consequence: consecuencia,
      }
    }),
  }
}

function outcome(
  config: GameContract['config'],
  hits: number,
  count: number,
  answers: EvaluatedGame['answers'],
  review: GameReviewItem[],
  completed: boolean,
): EvaluatedGame {
  return { ...scoreGame(config, { hits, total: count, completed, answers }), answers, review }
}
