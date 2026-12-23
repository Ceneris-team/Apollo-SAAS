/** HU-20: generación de imágenes por diapositiva. */
export type EstadoRender = 'NO_APLICA' | 'PENDIENTE' | 'PROCESANDO' | 'LISTO' | 'ERROR'
export type EstadoTranscripcion = 'NO_APLICA' | 'PENDIENTE' | 'PROCESANDO' | 'LISTO' | 'ERROR'
export type EstadoVideo = 'NO_APLICA' | 'PENDIENTE' | 'PROCESANDO' | 'LISTO' | 'ERROR'
export type EstadoMaterial =
  'INICIANDO' | 'SUBIENDO' | 'COMPLETANDO' | 'PROCESANDO' | 'LISTO' | 'ERROR' | 'CANCELADO'
export interface MaterialDto {
  id: string
  clienteId: string
  nombre: string
  extension: string
  bytes: number
  estado: EstadoMaterial
  motivo: string | null
  hashes: string[]
  metadatos: Record<string, string | number | boolean> | null
  creadoEn: string
  renderEstado: EstadoRender
  renderMotivo: string | null
  /** DEF-184: el render es anterior a la versión de 5120 px y se puede volver a generar. */
  renderReprocesable: boolean
  transcripcionDisponible: boolean
  transcripcionEstado: EstadoTranscripcion
  transcripcionMotivo: string | null
  transcripcionReintentable: boolean
  videoEstado: EstadoVideo
  videoMotivo: string | null
  videoJobId: string | null
  videoManifestKey: string | null
  videoThumbnailKey: string | null
  videoIntentos: number
}
export interface MaterialesDto {
  capacitacion: { id: string; titulo: string; estado: string }
  maxArchivoBytes: number
  parteBytes: number
  materiales: MaterialDto[]
}
