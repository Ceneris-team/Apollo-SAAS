import {
  ESCENARIO_MAX_NODOS,
  ESCENARIO_MAX_OPCIONES,
  ESCENARIO_MIN_OPCIONES,
  erroresEscenario,
  type Escenario,
  type NodoEscenario,
  type OpcionEscenario,
} from '@apollo/schemas'
import { capsulasApi } from '../capsulas'

export { ErrorApi } from '../capsulas'
export { ESCENARIO_MAX_NODOS, ESCENARIO_MAX_OPCIONES, ESCENARIO_MIN_OPCIONES }

export const escenarioApi = <T>(
  cursoId: string,
  capsulaId: string,
  ruta = '',
  method = 'GET',
  body?: unknown,
) => capsulasApi<T>(cursoId, `capsulas/${capsulaId}/escenario${ruta}`, method, body)

export const LETRAS = ['A', 'B', 'C', 'D'] as const

function idLibre(usados: Iterable<string>, candidatos: (n: number) => string) {
  const ocupados = new Set(usados)
  for (let n = 1; ; n++) if (!ocupados.has(candidatos(n))) return candidatos(n)
}

export function nuevaOpcion(nodo: Pick<NodoEscenario, 'opciones'>): OpcionEscenario {
  const usados = nodo.opciones.map((o) => o.id)
  const id = 'abcd'.split('').find((l) => !usados.includes(l)) ?? idLibre(usados, (n) => `o${n}`)
  return { id, texto: '', consecuencia: '', siguienteNodoId: null }
}

export function nuevoNodo(escenario: Pick<Escenario, 'nodos'>): NodoEscenario {
  const id = idLibre(
    escenario.nodos.map((n) => n.id),
    (n) => `p${n}`,
  )
  const base = { id, situacion: '', opciones: [] as OpcionEscenario[] }
  base.opciones.push(nuevaOpcion(base))
  base.opciones.push(nuevaOpcion(base))
  return base
}

export function escenarioEnBlanco(): Escenario {
  const nodo = nuevoNodo({ nodos: [] })
  return { tipo: 'escenario', nodoInicialId: nodo.id, nodos: [nodo] }
}

/** Ordena los pasos como se recorren: el inicial primero y luego por niveles. */
export function ordenarPasos(escenario: Escenario): Escenario {
  const porId = new Map(escenario.nodos.map((n) => [n.id, n]))
  const orden: NodoEscenario[] = []
  const vistos = new Set<string>()
  const cola = [escenario.nodoInicialId]
  while (cola.length) {
    const id = cola.shift()!
    const nodo = porId.get(id)
    if (!nodo || vistos.has(id)) continue
    vistos.add(id)
    orden.push(nodo)
    for (const o of nodo.opciones) if (o.siguienteNodoId) cola.push(o.siguienteNodoId)
  }
  return { ...escenario, nodos: [...orden, ...escenario.nodos.filter((n) => !vistos.has(n.id))] }
}

/** Quita un paso; las opciones que llevaban a él pasan a terminar el escenario. */
export function quitarNodo(escenario: Escenario, id: string): Escenario {
  return {
    ...escenario,
    nodos: escenario.nodos
      .filter((n) => n.id !== id)
      .map((n) => ({
        ...n,
        opciones: n.opciones.map((o) =>
          o.siguienteNodoId === id ? { ...o, siguienteNodoId: null } : o,
        ),
      })),
  }
}

/** Errores por ruta ("nodos.0.situacion"); vacío si el escenario es válido. */
export function erroresPorRuta(escenario: Escenario): Map<string, string> {
  const mapa = new Map<string, string>()
  for (const { ruta, mensaje } of erroresEscenario(escenario) ?? [])
    if (!mapa.has(ruta)) mapa.set(ruta, mensaje)
  return mapa
}

/** Id del control que muestra un error, para llevar el foco al primero. */
export const idCampo = (ruta: string) => `escenario-${ruta.replace(/\./g, '-')}`
