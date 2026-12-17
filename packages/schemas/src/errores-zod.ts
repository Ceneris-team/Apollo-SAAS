import { z } from 'zod'

/** Conserva mensajes de negocio y localiza los mensajes predeterminados de Zod. */
export function mensajeValidacionZod(issue: z.ZodIssue): string {
  if (issue.message !== z.defaultErrorMap(issue, { data: undefined, defaultError: '' }).message)
    return issue.message

  switch (issue.code) {
    case 'invalid_type': {
      if (issue.received === 'undefined') return 'Este campo es obligatorio.'
      const tipos: Partial<Record<z.ZodParsedType, string>> = {
        string: 'texto',
        number: 'un número',
        integer: 'un número entero',
        boolean: 'verdadero o falso',
        array: 'una lista',
        object: 'un objeto',
        date: 'una fecha',
        null: 'un valor nulo',
      }
      return `Se esperaba ${tipos[issue.expected] ?? 'otro tipo de dato'}.`
    }
    case 'too_small':
    case 'too_big': {
      const menor = issue.code === 'too_small'
      const limite = menor ? issue.minimum : issue.maximum
      const requisito = issue.exact ? 'exactamente' : menor ? 'como mínimo' : 'como máximo'
      if (issue.type === 'array' || issue.type === 'set')
        return `Debe incluir ${requisito} ${limite} elementos.`
      if (issue.type === 'string') return `Debe contener ${requisito} ${limite} caracteres.`
      if (issue.type === 'number' || issue.type === 'bigint') {
        if (!issue.inclusive && !issue.exact)
          return `El valor debe ser ${menor ? 'mayor' : 'menor'} que ${limite}.`
        return `El valor debe ser ${requisito} ${limite}.`
      }
      return 'El valor está fuera de los límites permitidos.'
    }
    case 'invalid_literal':
      return `El valor debe ser ${JSON.stringify(issue.expected)}.`
    case 'invalid_enum_value':
    case 'invalid_union_discriminator':
      return `Selecciona uno de los valores permitidos: ${issue.options.join(', ')}.`
    case 'unrecognized_keys':
      return `Campos no admitidos: ${issue.keys.join(', ')}.`
    case 'invalid_union':
      return 'El contenido no coincide con los formatos permitidos.'
    case 'invalid_string':
      return 'El formato del texto no es válido.'
    case 'invalid_date':
      return 'Ingresa una fecha válida.'
    case 'not_multiple_of':
      return `El valor debe ser múltiplo de ${issue.multipleOf}.`
    case 'not_finite':
      return 'El número debe ser finito.'
    default:
      return 'El valor no es válido.'
  }
}

export function formatearErrorZod(error: z.ZodError): string {
  const issue = error.issues[0]
  if (!issue) return 'El contenido no es válido.'
  return [issue.path.join('.'), mensajeValidacionZod(issue)].filter(Boolean).join(' · ')
}
