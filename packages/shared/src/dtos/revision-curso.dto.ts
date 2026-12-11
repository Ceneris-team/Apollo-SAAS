import type { CapacitacionDto } from './capacitacion.dto.js'

export interface OpcionesReproductorDto {
  permitirRetroceder: boolean
  permitirRepetirJuegos: boolean
}

export interface RevisionCursoDto {
  curso: Pick<CapacitacionDto, 'id' | 'titulo' | 'estado' | 'creadoPorId'>
  observaciones: string | null
  publicadaEn: string | null
  publicadaPor: string | null
  faltantes: string[]
  puestosAsignados: number
  trabajadoresAsignados: number
  intentos: number
  opcionesReproductor?: OpcionesReproductorDto
}

export interface TrabajadorParaCursoDto {
  id: string
  nombres: string
  apellidos: string
  usuario: string
}

export interface TrabajadoresDelCursoDto {
  asignados: TrabajadorParaCursoDto[]
  coincidencias: TrabajadorParaCursoDto[]
}

export interface IntentosTrabajadorDto extends TrabajadorParaCursoDto {
  intentosUsados: number
  intentosMaximos: number
  estado: 'Aprobado' | 'Sin intentos' | 'Evaluado' | 'Disponible'
}

export interface IntentosDelCursoDto {
  masResultados: boolean
  trabajadores: IntentosTrabajadorDto[]
}
