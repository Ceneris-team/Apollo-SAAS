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
