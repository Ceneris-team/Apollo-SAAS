import politica from '@apollo/shared/src/dtos/politica-password.json'

export const PASSWORD_MIN = politica.minCaracteres
export const PASSWORD_MAX = politica.maxCaracteres

const politicaTemporal = politica.cambioTemporal
export const REGLAS_PASSWORD_TEMPORAL = [
  {
    texto: `De ${politicaTemporal.minCaracteres} a ${PASSWORD_MAX} caracteres`,
    valida: (valor: string) => {
      const longitud = Array.from(valor).length
      return longitud >= politicaTemporal.minCaracteres && longitud <= PASSWORD_MAX
    },
  },
  ...Object.values(politicaTemporal.requisitos).map(({ patron, texto }) => {
    const expresion = new RegExp(patron, 'u')
    return { texto, valida: (valor: string) => expresion.test(valor) }
  }),
]

export const REGLAS_PASSWORD = [
  {
    texto: `De ${PASSWORD_MIN} a ${PASSWORD_MAX} caracteres`,
    valida: (valor: string) => {
      const longitud = Array.from(valor).length
      return longitud >= PASSWORD_MIN && longitud <= PASSWORD_MAX
    },
  },
  ...Object.values(politica.requisitos).map(({ patron, texto }) => {
    const expresion = new RegExp(patron, 'u')
    return { texto, valida: (valor: string) => expresion.test(valor) }
  }),
]
