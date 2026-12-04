import type { ZodError, ZodType } from 'zod'
import { JuegoSchema, type Juego } from './juegos/index.js'

export class ErrorGeneracionInvalida extends Error {
  readonly intentos = 2

  constructor(readonly detalle: string) {
    super(`La IA generó una salida inválida después de dos intentos.\n${detalle}`)
    this.name = 'ErrorGeneracionInvalida'
  }
}

function limpiarBloqueMarkdown(salida: string): string {
  const recortada = salida.trim()
  const coincidencia = /^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n?```$/i.exec(recortada)
  return coincidencia ? coincidencia[1].trim() : recortada
}

function formatearErrores(error: ZodError): string {
  return error.issues
    .map(({ path, message }) => `${path.length ? path.join('.') : 'contenido'}: ${message}`)
    .join('\n')
}

function validarRespuesta<T>(
  esquema: ZodType<T>,
  salida: string,
): { valor: T } | { errores: string } {
  let datos: unknown
  try {
    datos = JSON.parse(limpiarBloqueMarkdown(salida))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { errores: 'La salida debe ser JSON válido sin bloques Markdown ni texto adicional.' }
  }

  const resultado = esquema.safeParse(datos)
  return resultado.success
    ? { valor: resultado.data }
    : { errores: formatearErrores(resultado.error) }
}

type Generador = (correcciones?: string) => Promise<string>

async function validarConReintento<T>(esquema: ZodType<T>, generar: Generador): Promise<T> {
  const inicial = validarRespuesta(esquema, await generar())
  if ('valor' in inicial) return inicial.valor

  const reintento = validarRespuesta(esquema, await generar(inicial.errores))
  if ('valor' in reintento) return reintento.valor

  throw new ErrorGeneracionInvalida(reintento.errores)
}

/** El generador agrega las correcciones a su prompt cuando recibe el argumento de reintento. */
export function generarValidado(generar: Generador): Promise<Juego>
export function generarValidado<T>(esquema: ZodType<T>, generar: Generador): Promise<T>
export function generarValidado<T>(
  esquemaOGenerar: ZodType<T> | Generador,
  generar?: Generador,
): Promise<Juego | T> {
  if (typeof esquemaOGenerar === 'function')
    return validarConReintento(JuegoSchema, esquemaOGenerar)
  if (!generar) throw new TypeError('El esquema requiere una función generadora.')
  return validarConReintento(esquemaOGenerar, generar)
}
