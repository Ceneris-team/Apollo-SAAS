import type {
  ActividadCalificableDto,
  RedondeoNota,
} from '@apollo/shared/src/dtos/capacitacion.dto'

/** HU-52: mismas reglas que `apps/api/src/capacitaciones/pesos-nota.ts`, para avisar antes de guardar. */
export const REDONDEOS: Record<RedondeoNota, { nombre: string; ejemplo: string }> = {
  DOS_DECIMALES: { nombre: 'Dos decimales', ejemplo: '13,456 → 13,46' },
  ENTERO_MEDIO_ARRIBA: { nombre: 'Entero (desde ,5 sube)', ejemplo: '10,5 → 11 · 10,4 → 10' },
  ENTERO_TRUNCADO: { nombre: 'Entero (sin redondear)', ejemplo: '10,9 → 10' },
}

/** 105.5 → «105,5»; sin depender de los datos regionales del entorno. */
export const decimal = (valor: number) => String(Math.round(valor * 100) / 100).replace('.', ',')
/** Centésimas de porcentaje: así 33,33 + 66,67 suma exactamente 100. */
export const centesimas = (texto: string) => Math.round(Number(texto.replace(',', '.')) * 100)
export const valido = (texto: string) =>
  /^\d{1,3}([.,]\d{1,2})?$/.test(texto.trim()) && centesimas(texto) <= 10000

/** Reparte 100 % entre las actividades según cuántas preguntas o elementos tiene cada una. */
export function pesosProporcionales(actividades: readonly ActividadCalificableDto[]) {
  const total = actividades.reduce((suma, { elementos }) => suma + elementos, 0)
  let restante = 10000
  return Object.fromEntries(
    actividades.map(({ id, elementos }, i) => {
      const parte =
        i === actividades.length - 1 ? restante : Math.floor((elementos * 10000) / total)
      restante -= parte
      return [id, decimal(parte / 100)]
    }),
  )
}

/** CA1: lo que falta o sobra para llegar a 100 %, en centésimas; null si algún peso no es válido. */
export function diferenciaPesos(valores: Record<string, string>) {
  const textos = Object.values(valores)
  if (textos.some((texto) => !valido(texto))) return null
  return 10000 - textos.reduce((suma, texto) => suma + centesimas(texto), 0)
}

/** Reparte 100 % en partes iguales entre las actividades; el resto va a la última. */
export function repartoIgual(actividades: readonly ActividadCalificableDto[]) {
  const parte = Math.floor(10000 / actividades.length)
  return Object.fromEntries(
    actividades.map(({ id }, i) => [
      id,
      decimal((i === actividades.length - 1 ? 10000 - parte * i : parte) / 100),
    ]),
  )
}

/**
 * Valor que debe tener la actividad `id` para que todo sume 100 %: lo que ya tiene más lo que
 * falta (o menos lo que sobra). null si no se puede (algún peso inválido, ya suma 100 o se saldría de 0–100).
 */
export function completarA100(valores: Record<string, string>, id: string) {
  const diferencia = diferenciaPesos(valores)
  if (!diferencia) return null
  const nuevo = centesimas(valores[id] ?? '') + diferencia
  return nuevo >= 0 && nuevo <= 10000 ? decimal(nuevo / 100) : null
}

/** Puntos de la nota sobre 20 que vale un peso (en %). */
export const puntosDePeso = (texto: string) => decimal((centesimas(texto) * 20) / 10000)

/** Mismo redondeo que `redondearNota` de la API. */
export function redondearNota(nota: number, modo: RedondeoNota) {
  const epsilon = 1e-9
  if (modo === 'ENTERO_MEDIO_ARRIBA') return Math.floor(nota + 0.5 + epsilon)
  if (modo === 'ENTERO_TRUNCADO') return Math.floor(nota + epsilon)
  return Math.floor(nota * 100 + 0.5 + epsilon) / 100
}

/**
 * Nota que obtendría un trabajador con estos pesos si acierta `aciertos[id]` de los elementos de
 * cada actividad. Misma fórmula que `calcularNota` de la API. null si los pesos no suman 100 %.
 */
export function notaSimulada(
  actividades: readonly ActividadCalificableDto[],
  valores: Record<string, string>,
  aciertos: Record<string, number>,
  redondeo: RedondeoNota,
) {
  if (diferenciaPesos(valores) !== 0) return null
  const logradas = actividades.reduce((suma, { id, elementos }) => {
    const acertadas = Math.min(Math.max(aciertos[id] ?? elementos, 0), elementos)
    return suma + (centesimas(valores[id] ?? '0') * acertadas) / elementos
  }, 0)
  return redondearNota(Math.min(20, (logradas * 20) / 10000), redondeo)
}

/** Los pesos escritos, en una forma comparable (33,3 y 33.30 son lo mismo). */
export const normalizarPesos = (valores: Record<string, string>) =>
  JSON.stringify(
    Object.entries(valores)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, texto]) => [id, valido(texto) ? centesimas(texto) : texto]),
  )

/**
 * DEF-148: mensaje en español para un fallo al consultar o guardar. `fetch` rechaza con un
 * `TypeError` en inglés («Failed to fetch») cuando se cae la conexión o el servidor no responde.
 */
export function mensajeDeFallo(fallo: unknown) {
  if (fallo instanceof TypeError)
    return navigator.onLine
      ? 'No se pudo conectar con el servidor. Vuelve a intentarlo.'
      : 'Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.'
  return fallo instanceof Error ? fallo.message : 'No se pudo completar la operación.'
}
