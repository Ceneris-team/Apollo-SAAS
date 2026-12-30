import type { EstadoReporteFormacion } from './reporte-formacion.dto.js'

/**
 * HU-74: estado operativo del envío semanal a un supervisor.
 * `ACEPTADO_PROVEEDOR` significa que Amazon SES (HT-30) aceptó la solicitud;
 * nunca confirma la entrega al buzón del destinatario.
 */
export type EstadoEnvioResumenSemanal =
  'ACEPTADO_PROVEEDOR' | 'SIN_CORREO_VALIDO' | 'SIN_ALCANCE' | 'FALLIDO'

export const ETIQUETA_ESTADO_ENVIO_RESUMEN: Record<EstadoEnvioResumenSemanal, string> = {
  ACEPTADO_PROVEEDOR: 'Aceptado por el proveedor',
  SIN_CORREO_VALIDO: 'Sin correo válido',
  SIN_ALCANCE: 'Sin sede ni área',
  FALLIDO: 'Fallo al enviar',
}

export interface PendienteResumenSemanalDto {
  trabajadorId: string
  trabajador: string
  sede: string | null
  area: string | null
  capacitacionId: string
  capacitacion: string
  estado: Exclude<EstadoReporteFormacion, 'APROBADA'>
  avance: number
  fechaLimite: string | null
  diasRestantes: number | null
  vencida: boolean
}

export interface ProgramacionResumenSemanalDto {
  diaSemana: string
  hora: string
  zonaHoraria: 'America/Lima'
  periodoActual: string
  periodoEtiqueta: string
  maxIntentos: number
}

export interface VistaPreviaResumenSemanalDto {
  periodo: string
  periodoEtiqueta: string
  alcance: { sede: string | null; area: string | null }
  correoDestino: string | null
  correoValido: boolean
  totalPendientes: number
  totalVencidas: number
  totalTrabajadores: number
  pendientes: PendienteResumenSemanalDto[]
}

export interface EnvioResumenSemanalItemDto {
  id: string
  periodo: string
  periodoEtiqueta: string
  supervisorId: string
  supervisorNombre: string
  supervisorUsuario: string
  correoDestino: string | null
  sedeNombre: string | null
  areaNombre: string | null
  estado: EstadoEnvioResumenSemanal
  estadoEtiqueta: string
  totalPendientes: number
  totalVencidas: number
  intentos: number
  proveedorIntentoId: string | null
  proveedorMensajeId: string | null
  codigoError: string | null
  motivoError: string | null
  procesadoEn: string
}

export interface RespuestaHistorialResumenSemanalDto {
  programacion: ProgramacionResumenSemanalDto
  notaProveedor: string
  vistaPrevia: VistaPreviaResumenSemanalDto | null
  items: EnvioResumenSemanalItemDto[]
}
