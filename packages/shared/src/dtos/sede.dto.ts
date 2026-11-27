// HU-14: sedes de la empresa

/**
 * ACTIVA: admite usuarios nuevos. INACTIVA: desactivada a mano. PROGRAMADA: su
 * vigencia aún no empieza. VENCIDA: su vigencia ya terminó.
 */
export type EstadoSede = 'ACTIVA' | 'INACTIVA' | 'PROGRAMADA' | 'VENCIDA';

export interface SedeDto {
  id: string;
  nombre: string;
  ubicacion: string | null;
  /** AAAA-MM-DD */
  vigenciaDesde: string | null;
  /** AAAA-MM-DD */
  vigenciaHasta: string | null;
  activa: boolean;
  estado: EstadoSede;
  /** Usuarios asignados (activos e inactivos). */
  usuarios: number;
  creadoEn: string;
}

export interface GuardarSedeRequestDto {
  nombre: string;
  ubicacion?: string | null;
  vigenciaDesde?: string | null;
  vigenciaHasta?: string | null;
}
