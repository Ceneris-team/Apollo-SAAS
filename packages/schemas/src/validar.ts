import type { ZodError, ZodType, ZodTypeDef } from 'zod'
import { JuegoSchema, type Juego } from './juegos/index.js'
import { mensajeValidacionZod } from './errores-zod.js'

export class ErrorGeneracionInvalida extends Error {
  readonly intentos = 2

  constructor(readonly detalle: string) {
    super(`La IA generó una salida inválida después de dos intentos.\n${detalle}`)
    this.name = 'ErrorGeneracionInvalida'
  }
}

export type ErrorValidacionIa = { ruta: string; mensaje: string }
type ObservarFallo = (intento: number, errores: ErrorValidacionIa[]) => void
type EsquemaGeneracion<T> = ZodType<T, ZodTypeDef, unknown>

function limpiarBloqueMarkdown(salida: string): string {
  const recortada = salida.trim()
  const coincidencia = /^```(?:json)?\s*\r?\n([\s\S]*?)\r?\n?```$/i.exec(recortada)
  return coincidencia ? coincidencia[1].trim() : recortada
}

function erroresDe(error: ZodError): ErrorValidacionIa[] {
  return error.issues.map((issue) => ({
    ruta: issue.path.length ? issue.path.join('.') : 'contenido',
    mensaje: mensajeValidacionZod(issue),
  }))
}

function validarRespuesta<T>(
  esquema: EsquemaGeneracion<T>,
  salida: string,
): { valor: T } | { errores: ErrorValidacionIa[] } {
  let datos: unknown
  try {
    datos = JSON.parse(limpiarBloqueMarkdown(salida))
  } catch (error) {
    if (!(error instanceof SyntaxError)) throw error
    return {
      errores: [
        {
          ruta: 'contenido',
          mensaje: 'La salida debe ser JSON válido sin bloques Markdown ni texto adicional.',
        },
      ],
    }
  }

  const resultado = esquema.safeParse(datos)
  return resultado.success ? { valor: resultado.data } : { errores: erroresDe(resultado.error) }
}

type Generador = (correcciones?: string) => Promise<string>

async function validarConReintento<T>(
  esquema: EsquemaGeneracion<T>,
  generar: Generador,
  observar?: ObservarFallo,
): Promise<T> {
  const formatear = (errores: ErrorValidacionIa[]) =>
    errores.map(({ ruta, mensaje }) => `${ruta}: ${mensaje}`).join('\n')
  const inicial = validarRespuesta(esquema, await generar())
  if ('valor' in inicial) return inicial.valor

  observar?.(1, inicial.errores)
  const reintento = validarRespuesta(esquema, await generar(formatear(inicial.errores)))
  if ('valor' in reintento) return reintento.valor

  observar?.(2, reintento.errores)
  throw new ErrorGeneracionInvalida(formatear(reintento.errores))
}

/** El generador agrega las correcciones a su prompt cuando recibe el argumento de reintento. */
export function generarValidado(generar: Generador): Promise<Juego>
export function generarValidado<T>(
  esquema: EsquemaGeneracion<T>,
  generar: Generador,
  observar?: ObservarFallo,
): Promise<T>
export function generarValidado<T>(
  esquemaOGenerar: EsquemaGeneracion<T> | Generador,
  generar?: Generador,
  observar?: ObservarFallo,
): Promise<Juego | T> {
  if (typeof esquemaOGenerar === 'function')
    return validarConReintento(JuegoSchema, esquemaOGenerar)
  if (!generar) throw new TypeError('El esquema requiere una función generadora.')
  return validarConReintento(esquemaOGenerar, generar, observar)
}
