export class ErrorApi extends Error {
  readonly estado: number

  constructor(estado: number, mensaje: string) {
    super(mensaje)
    this.estado = estado
  }
}

export async function leerRespuesta<T>(respuesta: Response): Promise<T> {
  const cuerpo = await respuesta.json().catch(() => null)
  if (!respuesta.ok) {
    const mensaje = cuerpo?.message
    throw new ErrorApi(
      respuesta.status,
      Array.isArray(mensaje)
        ? mensaje.join('. ')
        : typeof mensaje === 'string'
          ? mensaje
          : 'No se pudo completar la operación.',
    )
  }
  return cuerpo as T
}

export function esAccesoDenegado(error: unknown) {
  return error instanceof ErrorApi && error.estado === 403
}

const MENSAJE_RED_NAVEGADOR =
  /^(failed to fetch|load failed|networkerror|network request failed|the internet connection appears to be offline)/i

/**
 * Traduce fallos de red del navegador (`Failed to fetch`, `Load failed`, etc.)
 * a un aviso comprensible en español (DEF-273).
 */
export function mensajeDeFallo(error: unknown, respaldo = 'No se pudo completar la operación.') {
  if (error instanceof ErrorApi) return error.message
  if (error instanceof TypeError) {
    return 'No se pudo conectar con el servidor. Verifica tu conexión a internet e inténtalo de nuevo.'
  }
  if (error instanceof Error) {
    const texto = error.message.trim()
    if (!texto || MENSAJE_RED_NAVEGADOR.test(texto)) {
      return 'No se pudo conectar con el servidor. Verifica tu conexión a internet e inténtalo de nuevo.'
    }
    return texto
  }
  return respaldo
}
