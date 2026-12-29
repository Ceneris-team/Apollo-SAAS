import type { EstadoReporteFormacion } from './reporte-formacion.dto.js'

/** Resultado registrado al aprobar; los datos no dependen del curso vigente. */
export interface AprobacionHistoricaDto {
  titulo: string
  nota: number | null
  notaMinima: number | null
  version: string | null
  aprobadoEn: string
  completadoEn: string
  iniciadoEn: string | null
  asignadaEn: string | null
  intentosUsados: number | null
  intentosMaximos: number | null
}

export interface HistorialCapacitacionDto {
  id: string
  titulo: string
  estado: EstadoReporteFormacion
  avance: number
  nota: number | null
  intentosUsados: number | null
  intentosMaximos: number | null
  aprobaciones?: AprobacionHistoricaDto[]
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
    /** HU-77: terminó la vigencia de la capacitación. */
    vencido?: boolean
  }[]
}

export interface HistorialCapacitacionesDto {
  trabajador: string
  sede: string | null
  area: string | null
  puesto: string | null
  capacitaciones: HistorialCapacitacionDto[]
}
