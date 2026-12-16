// HU-03: límites de uso por empresa (planes, uso y notificaciones dentro del sistema)

export type RecursoLimite = 'USUARIOS' | 'ALMACENAMIENTO' | 'CREDITOS_IA' | 'SEDES'
export type PeriodoCreditosIa = 'DIARIO' | 'SEMANAL' | 'MENSUAL'

/** 1 GB = 1 000 000 000 bytes (igual que el límite por archivo). */
export const BYTES_POR_GB = 1_000_000_000

/** Los créditos del plan son mensuales; con periodo menor se prorratean (mes de 30 días). */
export function creditosDelPeriodo(mensuales: number, periodo: PeriodoCreditosIa): number {
  if (periodo === 'SEMANAL') return Math.floor((mensuales * 7) / 30)
  if (periodo === 'DIARIO') return Math.floor(mensuales / 30)
  return mensuales
}

export interface PlanDto {
  id: string
  nombre: string
  orden: number
  maxUsuarios: number
  maxAlmacenamientoBytes: number
  creditosIaMensuales: number
  /** HU-14 (DEF-59): sedes activas. */
  maxSedes: number
}

/** Uso de un recurso frente a su límite efectivo (excepción ?? plan). */
export interface UsoRecursoDto {
  recurso: RecursoLimite
  uso: number
  limite: number
}

/** GET /empresas/uso: una fila por empresa para la columna del listado. */
export interface UsoEmpresaDto {
  empresaId: string
  planId: string
  plan: string
  personalizado: boolean
  recursos: UsoRecursoDto[]
}

/** Excepciones de la empresa: null = usa el valor del plan. Créditos por mes. */
export interface ExcepcionesLimitesDto {
  limiteUsuarios: number | null
  limiteAlmacenamientoBytes: number | null
  limiteCreditosIa: number | null
  limiteSedes: number | null
}

export interface CambioLimitesDto {
  id: string
  planAnteriorId: string
  planNuevoId: string
  anterior: ExcepcionesLimitesDto
  nuevo: ExcepcionesLimitesDto
  realizadoPor: string
  realizadoEn: string
}

/** GET /empresas/:id/limites */
export interface LimitesEmpresaDto {
  empresaId: string
  planId: string
  excepciones: ExcepcionesLimitesDto
  uso: {
    usuarios: number
    almacenamientoBytes: number
    /** Créditos consumidos en el periodo actual. */
    creditosIa: number
    /** Sedes activas. */
    sedes: number
  }
  periodoCreditos: { tipo: PeriodoCreditosIa; periodo: string }
  planes: PlanDto[]
  historial: CambioLimitesDto[]
}

/** PATCH /empresas/:id/limites */
export type ActualizarLimitesRequestDto = { planId: string } & ExcepcionesLimitesDto

/** HU-16: CAMBIO_PUESTO avisa al usuario de su nueva ubicación y capacitaciones. */
export type TipoNotificacion =
  | 'LIMITE_CERCANO'
  | 'LIMITE_ALCANZADO'
  /** DEF-24: acción bloqueada por falta de cupo antes de llegar al 100 %. */
  | 'LIMITE_BLOQUEO'
  | 'CAMBIO_PUESTO'
  /** HU-57 (D3): un certificado salió sin documento; se avisa a los administradores. */
  | 'CERTIFICADO_SIN_DOCUMENTO'
  | 'CERTIFICADO_LIBERADO'
  /** HU-12: revisión de capacitaciones creadas por supervisores. */
  | 'CAPACITACION_EN_REVISION'
  | 'CAPACITACION_OBSERVADA'
  | 'CAPACITACION_PUBLICADA'

export interface NotificacionDto {
  id: string
  tipo: TipoNotificacion
  titulo: string
  mensaje: string
  leida: boolean
  creadaEn: string
  /** HU-12: capacitación a la que lleva el aviso, si corresponde. */
  capacitacionId?: string | null
}

/** GET /notificaciones: las más recientes y el total sin leer. */
export interface NotificacionesDto {
  items: NotificacionDto[]
  noLeidas: number
}
