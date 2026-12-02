// HU-16: cambio de sede, área y puesto de usuarios (individual o masivo)

/** Máximo de usuarios por cambio masivo (igual que en el API). */
export const MAX_USUARIOS_CAMBIO = 200

export interface CambiarPuestoRequestDto {
  sedeId: string
  areaId: string
  puestoId: string
}

export interface CambiarPuestoMasivoRequestDto extends CambiarPuestoRequestDto {
  usuarioIds: string[]
}

/** Efecto en las capacitaciones (sumado de todos los usuarios). */
export interface ImpactoCapacitacionesDto {
  /** Del puesto nuevo y sin aprobar: quedan por completar. */
  nuevas: number
  /** Están en ambos puestos: el avance sigue donde iba. */
  continuan: number
  /** En curso del puesto anterior: quedan solo para consulta. */
  soloConsulta: number
  /** Aprobadas en cualquier momento: se conservan en el historial. */
  aprobadas: number
}

/** POST /usuarios/puesto/impacto */
export interface VistaPreviaCambioPuestoDto extends ImpactoCapacitacionesDto {
  usuarios: number
  /** Ya están en ese puesto: sus capacitaciones no cambian. */
  mismoPuesto: number
}

/** PATCH /usuarios/:id/puesto y PATCH /usuarios/puesto */
export interface ResultadoCambioPuestoDto extends ImpactoCapacitacionesDto {
  cambiados: number
  /** Ya estaban en esa sede, área y puesto: se omitieron. */
  sinCambios: number
  destino: { sede: string; area: string; puesto: string }
}

/** GET /usuarios/:id/historial-puesto */
export interface HistorialPuestoDto {
  id: string
  realizadoEn: string
  masivo: boolean
  anterior: { sede: string | null; area: string | null; puesto: string | null }
  nuevo: { sede: string; area: string; puesto: string }
  realizadoPor: string
}
