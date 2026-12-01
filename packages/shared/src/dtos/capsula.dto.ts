/** HU-19: cápsulas que forman el recorrido de una capacitación. */
export type TipoCapsula = 'VIDEO' | 'DIAPOSITIVAS' | 'JUEGO';

/** VIDEO: fragmento en segundos · DIAPOSITIVAS: páginas (hasta=null: hasta el final, PPT sin conteo) · JUEGO: vacío. */
export type ContenidoCapsula =
  | { inicioSeg: number; finSeg: number }
  | { desde: number; hasta: number | null }
  | Record<string, never>;

export interface CapsulaDto {
  id: string;
  tipo: TipoCapsula;
  titulo: string;
  descripcion: string | null;
  orden: number;
  contenido: ContenidoCapsula;
  material: { id: string; nombre: string; extension: string } | null;
  actualizadoEn: string;
}

export interface MaterialParaCapsulaDto {
  id: string;
  nombre: string;
  extension: string;
  metadatos: Record<string, string | number | boolean> | null;
}

export interface CapsulasDto {
  capacitacion: { id: string; titulo: string; estado: string; editable: boolean };
  /** Enviar en cada cambio; si otra pestaña modificó el recorrido, la API responde 409. */
  version: number;
  maxCapsulas: number;
  capsulas: CapsulaDto[];
  /** Solo materiales LISTO de esta capacitación. */
  materiales: MaterialParaCapsulaDto[];
}

export interface CrearCapsulaDto {
  tipo: TipoCapsula;
  titulo: string;
  descripcion?: string;
  materialId?: string;
  inicioSeg?: number;
  finSeg?: number;
  desde?: number;
  hasta?: number;
  version?: number;
}

export type ActualizarCapsulaDto = Partial<Omit<CrearCapsulaDto, 'tipo'>> & { descripcion?: string | null };

export interface ReordenarCapsulasDto {
  version: number;
  ids: string[];
}

/** Vista del recorrido tal como lo seguirá el trabajador. */
export interface RecorridoDto {
  capacitacion: { id: string; titulo: string };
  duracionVideoSeg: number;
  pasos: Array<Omit<CapsulaDto, 'actualizadoEn'>>;
}
