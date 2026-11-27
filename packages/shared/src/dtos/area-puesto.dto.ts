// HU-15: áreas y puestos de la empresa

export interface AreaDto {
  id: string;
  nombre: string;
  activa: boolean;
  /** Puestos registrados en el área (activos e inactivos). */
  puestos: number;
  /** Usuarios asignados al área (activos e inactivos). */
  usuarios: number;
  creadoEn: string;
}

export interface PuestoDto {
  id: string;
  nombre: string;
  activo: boolean;
  /** Null solo en puestos anteriores a HU-15 a los que aún no se les eligió área. */
  area: { id: string; nombre: string; activa: boolean } | null;
  /** Admite usuarios nuevos: puesto activo dentro de un área activa. */
  disponible: boolean;
  /** Trabajadores asignados (activos e inactivos). */
  usuarios: number;
  creadoEn: string;
}

export interface GuardarAreaRequestDto {
  nombre: string;
}

export interface GuardarPuestoRequestDto {
  nombre: string;
  areaId: string;
}
