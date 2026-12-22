import type { EstadoReporteFormacion } from './reporte-formacion.dto.js'

export interface HistorialCapacitacionDto {
  id: string
  titulo: string
  estado: EstadoReporteFormacion
  avance: number
  nota: number | null
  intentosUsados: number
  intentosMaximos: number
  evaluaciones: { id: string; fecha: string; nota: number | null }[]
  asignadaEn: string | null
  iniciadoEn: string | null
  completadoEn: string | null
  aprobadoEn: string | null
  certificados: {
    codigo: string
    titulo: string
    nota: number | null
    aprobadoEn: string
    emitidoEn: string | null
    vigente: boolean
  }[]
}

export interface HistorialCapacitacionesDto {
  trabajador: string
  sede: string | null
  area: string | null
  puesto: string | null
  capacitaciones: HistorialCapacitacionDto[]
}
