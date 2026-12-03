export interface CrearCapacitacionRequestDto {
  titulo: string
  descripcion: string
  categoria: string
  duracionMinutos: number
  notaMinima?: number
  intentos: number
}
export interface CapacitacionDto extends CrearCapacitacionRequestDto {
  id: string
  empresaId: string
  creadoPorId: string
  notaMinima: number
  estado: 'DRAFT' | 'IN_REVIEW' | 'OBSERVED' | 'APPROVED' | 'PUBLISHED'
  creadoEn: string
}

/** APO-43: GET/PUT /capacitaciones/:id/asignaciones (solo administrador). */
export interface AsignacionPuestoDto {
  puestoId: string
  puesto: string
  area: string | null
  /** AAAA-MM-DD en el calendario de Perú; null: sin fecha límite. */
  fechaLimite: string | null
  /** Trabajadores activos que hoy tienen ese puesto. */
  trabajadores: number
}
export interface AsignacionesCapacitacionDto {
  capacitacion: { id: string; titulo: string; estado: string }
  asignaciones: AsignacionPuestoDto[]
}
export interface AsignarPuestosRequestDto {
  puestos: { puestoId: string; fechaLimite?: string | null }[]
}
