export type InformePropuestaIa = { intento: number; errores: { ruta: string; mensaje: string }[] }

export interface TrabajoPropuestaIaDto {
  id: string
  paso: 'EN_COLA' | 'VALIDANDO' | 'REINTENTANDO' | 'GUARDANDO' | 'COMPLETO' | 'FALLIDO'
  informe: InformePropuestaIa[]
  cursoId?: string
  mensaje?: string
  /** Última salida generada, disponible para revisar o corregir un fallo. */
  json?: string
  origen?: 'IA' | 'EJEMPLO'
  tema?: string
}
