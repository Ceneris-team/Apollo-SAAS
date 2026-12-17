import { z } from 'zod'
import { agregarError, IdSchema, TextoSchema, validarIdsUnicos } from '../comun.js'

const MAX_NIVELES = 3

const OpcionSchema = z.object({ texto: TextoSchema.max(500), siguienteNodoId: IdSchema }).strict()
const NodoSchema = z
  .object({ id: IdSchema, texto: TextoSchema, opciones: z.array(OpcionSchema) })
  .strict()

export const EscenarioObjeto = z
  .object({
    tipo: z.literal('escenario'),
    nodoInicialId: IdSchema,
    nodos: z.array(NodoSchema).min(1),
  })
  .strict()

export function validarEscenario(
  { nodoInicialId, nodos }: z.infer<typeof EscenarioObjeto>,
  ctx: z.RefinementCtx,
) {
  const ids = validarIdsUnicos(nodos, 'nodos', ctx)
  if (!ids.has(nodoInicialId)) agregarError(ctx, ['nodoInicialId'], 'El nodo inicial no existe.')

  const indices = new Map(nodos.map(({ id }, indice) => [id, indice]))
  const entradas = nodos.map(() => 0)
  const destinos = nodos.map(({ opciones }, indice) =>
    opciones.flatMap(({ siguienteNodoId }, opcion) => {
      const destino = indices.get(siguienteNodoId)
      if (destino === undefined) {
        agregarError(
          ctx,
          ['nodos', indice, 'opciones', opcion, 'siguienteNodoId'],
          'El nodo de destino no existe.',
        )
        return []
      }
      entradas[destino]++
      return [destino]
    }),
  )
  const inicio = indices.get(nodoInicialId)
  if (inicio !== undefined && nodos[inicio].opciones.length < 2) {
    agregarError(
      ctx,
      ['nodos', inicio, 'opciones'],
      'El nodo inicial requiere al menos dos opciones.',
    )
  }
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
      agregarError(ctx, ['nodos', indice], 'El nodo no es alcanzable desde el inicio.')
    if (nivel === MAX_NIVELES + 1) {
      agregarError(ctx, ['nodos', indice], `El escenario admite hasta ${MAX_NIVELES} niveles.`)
    }
  })
}

export const EscenarioSchema = EscenarioObjeto.superRefine(validarEscenario)
