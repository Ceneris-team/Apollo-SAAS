import type { RecursoLimite } from '@apollo/shared/src/dtos/limites.dto'
import { BYTES_POR_GB } from '@apollo/shared/src/dtos/limites.dto'

/** HU-03: textos y cálculos de uso de los límites del plan. */

export const NOMBRE_RECURSO: Record<RecursoLimite, string> = {
  USUARIOS: 'Usuarios activos',
  ALMACENAMIENTO: 'Almacenamiento',
  CREDITOS_IA: 'Créditos de IA',
  SEDES: 'Sedes activas',
}

export const NOMBRE_CORTO: Record<RecursoLimite, string> = {
  USUARIOS: 'Usuarios',
  ALMACENAMIENTO: 'Almac.',
  CREDITOS_IA: 'IA',
  SEDES: 'Sedes',
}

export function porcentajeUso(uso: number, limite: number) {
  if (limite <= 0) return uso > 0 ? 100 : 0
  return (uso / limite) * 100
}

export type NivelUso = 'normal' | 'cercano' | 'alcanzado'

export function nivelUso(porcentaje: number): NivelUso {
  if (porcentaje >= 100) return 'alcanzado'
  if (porcentaje >= 80) return 'cercano'
  return 'normal'
}

export function formatoBytes(bytes: number) {
  const [valor, unidad] = bytes >= BYTES_POR_GB ? [bytes / BYTES_POR_GB, 'GB'] : [bytes / 1e6, 'MB']
  return `${valor.toLocaleString('es-PE', { maximumFractionDigits: 2 })} ${unidad}`
}

export function formatoValor(recurso: RecursoLimite, n: number) {
  return recurso === 'ALMACENAMIENTO' ? formatoBytes(n) : n.toLocaleString('es-PE')
}
