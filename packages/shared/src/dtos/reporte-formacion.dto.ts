import type { EstadoMiCapacitacion, UrgenciaMiCapacitacion } from './mis-capacitaciones.dto.js'

export type EstadoReporteFormacion = EstadoMiCapacitacion | 'DESAPROBADA'

export interface FilaReporteFormacionDto {
  id: string
  trabajador: string
  sede: string | null
  area: string | null
  capacitacion: string
  nota: number | null
  aprobada: boolean
  avance: number
  estado: EstadoReporteFormacion
  fechaLimite: string | null
  diasRestantes: number | null
  urgencia: UrgenciaMiCapacitacion | null
}

export const ETIQUETA_ESTADO_FORMACION: Record<EstadoReporteFormacion, string> = {
  PENDIENTE: 'Sin empezar',
  EN_CURSO: 'En progreso',
  SIN_INTENTOS: 'Sin intentos',
  APROBADA: 'Aprobada',
  DESAPROBADA: 'Desaprobada',
}
