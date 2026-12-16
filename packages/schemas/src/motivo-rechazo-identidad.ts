export const MAX_MOTIVO_RECHAZO_IDENTIDAD = 2000
export const MSJ_MOTIVO_RECHAZO_IDENTIDAD =
  'Indica un motivo del rechazo con al menos una letra o un número.'
export const MSJ_LIMITE_MOTIVO_RECHAZO_IDENTIDAD =
  'El motivo del rechazo no puede superar los 2000 caracteres.'

export function limpiarMotivoRechazoIdentidad(valor: unknown) {
  if (typeof valor !== 'string') return ''
  return valor
    .replace(/\r\n?/g, '\n')
    .replace(/\t/g, ' ')
    .replace(/[\p{Cc}\p{Cs}\p{Default_Ignorable_Code_Point}\u2800]/gu, (caracter) =>
      caracter === '\n' ? caracter : '',
    )
    .trim()
}

export function validarMotivoRechazoIdentidad(valor: unknown) {
  const texto = limpiarMotivoRechazoIdentidad(valor)
  const cantidad = Array.from(texto).length

  let error = null
  if (cantidad > MAX_MOTIVO_RECHAZO_IDENTIDAD) error = MSJ_LIMITE_MOTIVO_RECHAZO_IDENTIDAD
  else if (!/[\p{L}\p{N}]/u.test(texto)) error = MSJ_MOTIVO_RECHAZO_IDENTIDAD

  return { texto, cantidad, error }
}
