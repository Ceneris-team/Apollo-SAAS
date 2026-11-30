export interface CrearCapacitacionRequestDto {
  titulo: string;
  descripcion: string;
  categoria: string;
  duracionMinutos: number;
  notaMinima?: number;
  intentos: number;
}
export interface CapacitacionDto extends CrearCapacitacionRequestDto {
  id: string;
  empresaId: string;
  creadoPorId: string;
  notaMinima: number;
  estado: 'DRAFT' | 'IN_REVIEW' | 'OBSERVED' | 'APPROVED' | 'PUBLISHED';
  creadoEn: string;
}
