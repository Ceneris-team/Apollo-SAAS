// HU-09: carga masiva de usuarios desde Excel

/** CA3: máximo de filas de datos por archivo. */
export const LIMITE_FILAS_CARGA = 5000;

/** OMITIDA: el documento ya está registrado o se repite en el archivo. ERROR: datos inválidos. */
export type EstadoFilaCarga = "OMITIDA" | "ERROR";

export interface FilaNoCreadaDto {
  /** Número de fila en la hoja de Excel (la cabecera es la fila 1). */
  fila: number;
  estado: EstadoFilaCarga;
  motivo: string;
  nombres: string;
  apellidos: string;
  numeroDocumento: string;
}

export interface ResultadoCargaDto {
  /** Filas con datos (sin cabecera, filas vacías ni la fila de ejemplo). */
  totalFilas: number;
  creados: number;
  omitidos: number;
  conError: number;
  /** Filas omitidas y con error, en el orden del archivo. */
  noCreadas: FilaNoCreadaDto[];
  /** APO-46: reporte .xlsx con el motivo de cada fila no creada (base64), o null si no hay. */
  reporte: string | null;
  /**
   * Detalle de conversación 1: contraseñas temporales en un .xlsx cifrado (base64).
   * La clave se entrega una sola vez y no se guarda en el servidor.
   */
  contrasenas: { archivo: string; clave: string } | null;
}
