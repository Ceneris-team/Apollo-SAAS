import type { EstadoMiCapacitacion, UrgenciaMiCapacitacion } from './mis-capacitaciones.dto.js'

export interface FilaReporteFormacionDto {
  id: string
  trabajador: string
  sede: string | null
  area: string | null
  capacitacion: string
  nota: number | null
  aprobada: boolean
  avance: number
  estado: EstadoMiCapacitacion
  fechaLimite: string | null
  diasRestantes: number | null
  urgencia: UrgenciaMiCapacitacion | null
}

export const ETIQUETA_ESTADO_FORMACION: Record<EstadoMiCapacitacion, string> = {
  PENDIENTE: 'Sin empezar',
  EN_CURSO: 'En progreso',
  SIN_INTENTOS: 'Sin intentos',
  APROBADA: 'Aprobada',
}
