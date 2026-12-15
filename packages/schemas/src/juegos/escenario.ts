import { z } from 'zod'
import { agregarError, IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'

/** HU-27: profundidad máxima de un escenario, contada en pasos desde el inicial. */
export const ESCENARIO_MAX_PASOS = 3
/** Tope de pasos (nodos) para que las ramas no crezcan sin control. */
export const ESCENARIO_MAX_NODOS = 8
export const ESCENARIO_MIN_OPCIONES = 2
export const ESCENARIO_MAX_OPCIONES = 4

export const LIMITES_ESCENARIO = {
  situacion: 1500,
  opcion: 300,
  consecuencia: 1000,
} as const

const OpcionEscenarioSchema = z
  .object({
    id: IdSchema,
    texto: TextoSchema.max(LIMITES_ESCENARIO.opcion),
    consecuencia: TextoSchema.max(LIMITES_ESCENARIO.consecuencia),
    /** Paso al que lleva la opción; `null` termina el escenario. */
    siguienteNodoId: IdSchema.nullable(),
  })
  .strict()

const NodoEscenarioSchema = z
  .object({
    id: IdSchema,
    situacion: TextoSchema.max(LIMITES_ESCENARIO.situacion),
    opciones: z
      .array(OpcionEscenarioSchema)
      .min(ESCENARIO_MIN_OPCIONES)
      .max(ESCENARIO_MAX_OPCIONES),
  })
  .strict()

export const EscenarioObjeto = z
  .object({
    tipo: z.literal('escenario'),
    nodoInicialId: IdSchema,
    nodos: z.array(NodoEscenarioSchema).min(1).max(ESCENARIO_MAX_NODOS),
  })
  .strict()

export function validarEscenario(
  { nodoInicialId, nodos }: z.infer<typeof EscenarioObjeto>,
  ctx: z.RefinementCtx,
) {
  const ids = validarIdsUnicos(nodos, 'nodos', ctx)
  if (!ids.has(nodoInicialId)) agregarError(ctx, ['nodoInicialId'], 'El paso inicial no existe.')

  const indices = new Map(nodos.map(({ id }, indice) => [id, indice]))
  const entradas = nodos.map(() => 0)
  const destinos = nodos.map(({ opciones }, indice) => {
    const idsOpciones = new Set<string>()
    return opciones.flatMap(({ id, siguienteNodoId }, opcion) => {
      if (idsOpciones.has(id)) {
        agregarError(ctx, ['nodos', indice, 'opciones', opcion, 'id'], 'El ID está repetido.')
      }
      idsOpciones.add(id)
      if (siguienteNodoId === null) return []
      const destino = indices.get(siguienteNodoId)
      if (destino === undefined) {
        agregarError(
          ctx,
          ['nodos', indice, 'opciones', opcion, 'siguienteNodoId'],
          'El paso de destino no existe.',
        )
        return []
      }
      entradas[destino]++
      return [destino]
    })
  })
  if (ids.size !== nodos.length || !ids.has(nodoInicialId)) return

  // El orden topológico detecta ciclos y permite propagar el camino más largo desde el inicio.
  const pendientes = entradas.flatMap((cantidad, indice) => (cantidad === 0 ? [indice] : []))
  const niveles = nodos.map<number>(({ id }) => (id === nodoInicialId ? 1 : 0))
  for (let cursor = 0; cursor < pendientes.length; cursor++) {
    const origen = pendientes[cursor]
    for (const destino of destinos[origen]) {
      if (niveles[origen] > 0) {
        niveles[destino] = Math.max(niveles[destino], niveles[origen] + 1)
      }
      if (--entradas[destino] === 0) pendientes.push(destino)
    }
  }

  if (pendientes.length !== nodos.length) {
    agregarError(ctx, ['nodos'], 'El escenario contiene un ciclo.')
    return
  }
  niveles.forEach((nivel, indice) => {
    if (nivel === 0)
      agregarError(ctx, ['nodos', indice], 'El paso no es alcanzable desde el inicio.')
    if (nivel === ESCENARIO_MAX_PASOS + 1) {
      agregarError(
        ctx,
        ['nodos', indice],
        `El escenario admite hasta ${ESCENARIO_MAX_PASOS} pasos seguidos.`,
      )
    }
  })
}

export const EscenarioSchema = EscenarioObjeto.superRefine(validarEscenario)

export interface ErrorEscenario {
  /** Ruta del campo con puntos, p. ej. "nodos.0.opciones.1.consecuencia". */
  ruta: string
  mensaje: string
}

/** Mensaje en español para la pantalla; los de las reglas propias ya vienen en español. */
function mensajeEnEspanol(issue: z.ZodIssue): string {
  const campo = issue.path[issue.path.length - 1]
  if (issue.code === z.ZodIssueCode.too_small) {
    if (issue.type === 'string') return 'Completa este campo.'
    if (campo === 'opciones')
      return `Cada paso necesita entre ${ESCENARIO_MIN_OPCIONES} y ${ESCENARIO_MAX_OPCIONES} opciones.`
    return 'Agrega al menos un paso.'
  }
  if (issue.code === z.ZodIssueCode.too_big) {
    if (issue.type === 'string') return `Admite hasta ${Number(issue.maximum)} caracteres.`
    if (campo === 'opciones')
      return `Cada paso necesita entre ${ESCENARIO_MIN_OPCIONES} y ${ESCENARIO_MAX_OPCIONES} opciones.`
    return `El escenario admite hasta ${ESCENARIO_MAX_NODOS} pasos.`
  }
  if (issue.code === z.ZodIssueCode.invalid_type) {
    return issue.received === 'undefined' ? 'Completa este campo.' : 'El valor no es válido.'
  }
  if (issue.code === z.ZodIssueCode.custom) return issue.message
  return 'El valor no es válido.'
}

/** null si el escenario es válido; si no, un error por campo para mostrarlo en su lugar. */
export function erroresEscenario(contenido: unknown): ErrorEscenario[] | null {
  const r = EscenarioSchema.safeParse(contenido)
  if (r.success) return null
  return r.error.issues.map((issue) => ({
    ruta: issue.path.join('.'),
    mensaje: mensajeEnEspanol(issue),
  }))
}

export type Escenario = z.infer<typeof EscenarioObjeto>
export type NodoEscenario = Escenario['nodos'][number]
export type OpcionEscenario = NodoEscenario['opciones'][number]

/**
 * JSON Schema para la salida estructurada de Claude. La API no admite límites de
 * longitud ni de cantidad: esos (y el grafo) los revisa `EscenarioSchema` después.
 */
export const ESCENARIO_JSON_SCHEMA = {
  type: 'object',
  additionalProperties: false,
  required: ['tipo', 'nodoInicialId', 'nodos'],
  properties: {
    tipo: { type: 'string', enum: ['escenario'] },
    nodoInicialId: { type: 'string' },
    nodos: {
      type: 'array',
      items: {
        type: 'object',
        additionalProperties: false,
        required: ['id', 'situacion', 'opciones'],
        properties: {
          id: { type: 'string' },
          situacion: { type: 'string' },
          opciones: {
            type: 'array',
            items: {
              type: 'object',
              additionalProperties: false,
              required: ['id', 'texto', 'consecuencia', 'siguienteNodoId'],
              properties: {
                id: { type: 'string' },
                texto: { type: 'string' },
                consecuencia: { type: 'string' },
                siguienteNodoId: { anyOf: [{ type: 'string' }, { type: 'null' }] },
              },
            },
          },
        },
      },
    },
  },
} as const
