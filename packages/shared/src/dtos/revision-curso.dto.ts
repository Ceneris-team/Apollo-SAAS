import type { CapacitacionDto } from './capacitacion.dto.js'

export interface OpcionesReproductorDto {
  permitirRetroceder: boolean
  permitirRepetirJuegos: boolean
}

export interface PendienteRevisionDto {
  mensaje: string
  destino:
    | 'capsulas'
    | 'capsula'
    | 'juego'
    | 'pantalla'
    | 'pregunta-control'
    | 'banco'
    | 'evaluacion'
    | 'nota'
    | 'asignaciones'
  capsulaId?: string
}

export interface RevisionCursoDto {
  curso: Pick<CapacitacionDto, 'id' | 'titulo' | 'estado' | 'creadoPorId'>
  /** HU-12: quién la creó, para que el administrador sepa si viene de un supervisor. */
  creadoPor: { nombre: string; rol: 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR' }
  /** Indica si devolver el curso enviará una notificación a su creador. */
  notificaCreadorAlDevolver?: boolean
  observaciones: string | null
  /** HU-12: cuándo se envió a revisión (null fuera de revisión). */
  enviadaRevisionEn: string | null
  publicadaEn: string | null
  publicadaPor: string | null
  faltantes: string[]
  pendientes?: PendienteRevisionDto[]
  /** HU-12: aún no tiene puestos ni trabajadores; lo resuelve el administrador. */
  destinatariosPendientes: boolean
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

export interface ResultadosCursoDto {
  total: number
  aprobados: number
  promedio: number | null
  notaMinima: number
  pagina: number
  paginas: number
  trabajadores: (TrabajadorParaCursoDto & {
    mejorNota: number | null
    intentosUsados: number
    aprobado: boolean
    completadoEn: string | null
    certificadoCodigo: string | null
    certificadoRetenido: boolean
  })[]
}
