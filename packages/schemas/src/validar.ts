import type { ZodError } from 'zod'
import { JuegoSchema, type Juego } from './juegos/index.js'

export class ErrorGeneracionInvalida extends Error {
  constructor(readonly detalle: string) {
    super(`La IA generó un juego inválido después de dos intentos.\n${detalle}`)
    this.name = 'ErrorGeneracionInvalida'
  }
}

function formatearErrores(error: ZodError) {
  return error.issues
    .map(({ path, message }) => `${path.length ? path.join('.') : 'juego'}: ${message}`)
    .join('\n')
}

function validarRespuesta(salida: string): { juego: Juego } | { errores: string } {
  let datos: unknown
  try {
    datos = JSON.parse(salida)
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return { errores: 'La salida debe ser JSON válido sin bloques Markdown ni texto adicional.' }
  }

  const resultado = JuegoSchema.safeParse(datos)
  return resultado.success
    ? { juego: resultado.data }
    : { errores: formatearErrores(resultado.error) }
}

/** El generador agrega las correcciones a su prompt cuando recibe el argumento de reintento. */
export async function generarValidado(
  generar: (correcciones?: string) => Promise<string>,
): Promise<Juego> {
  const inicial = validarRespuesta(await generar())
  if ('juego' in inicial) return inicial.juego

  const reintento = validarRespuesta(await generar(inicial.errores))
  if ('juego' in reintento) return reintento.juego

  throw new ErrorGeneracionInvalida(reintento.errores)
}
