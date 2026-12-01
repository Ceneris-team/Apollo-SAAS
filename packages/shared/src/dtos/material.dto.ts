export type EstadoMaterial = 'INICIANDO' | 'SUBIENDO' | 'COMPLETANDO' | 'PROCESANDO' | 'LISTO' | 'ERROR' | 'CANCELADO';
export interface MaterialDto {
  id: string;
  clienteId: string;
  nombre: string;
  bytes: number;
  estado: EstadoMaterial;
  motivo: string | null;
  hashes: string[];
  metadatos: Record<string, string | number | boolean> | null;
  creadoEn: string;
}
export interface MaterialesDto {
  capacitacion: { id: string; titulo: string; estado: string };
  maxArchivoBytes: number;
  parteBytes: number;
  materiales: MaterialDto[];
}
