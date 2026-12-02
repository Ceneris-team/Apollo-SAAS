export const MAX_UPLOAD_BYTES = 10 * 1024 ** 3
export const S3_PART_SIZE_BYTES = 64 * 1024 ** 2

export type EstadoSubidaArchivo = 'INICIADA' | 'COMPLETADA' | 'ABORTADA'

export interface SubidaArchivoDto {
  id: string
  nombreArchivo: string
  tipoContenido: string
  tamanoBytes: number
  tamanoParte: number
  cantidadPartes: number
  estado: EstadoSubidaArchivo
  expiraEn: string
  completadaEn: string | null
}

export interface ParteSubidaDto {
  numero: number
  tamanoBytes: number
}

export interface EstadoSubidaArchivoDto extends SubidaArchivoDto {
  partes: ParteSubidaDto[]
}
