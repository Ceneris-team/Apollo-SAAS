/** HU-19: cápsulas que forman el recorrido de una capacitación. */
export type TipoCapsula = 'VIDEO' | 'DIAPOSITIVAS' | 'JUEGO'

export interface PantallaCapsulaDto {
  texto: string
  imagenUrl?: string
  imagenRequerida?: boolean
}

/** VIDEO: fragmento en segundos · DIAPOSITIVAS: páginas (hasta=null: hasta el final, PPT sin conteo) · JUEGO: vacío. */
export type ContenidoCapsula =
  | { inicioSeg: number; finSeg: number }
  | { desde: number; hasta: number | null }
  | PantallaCapsulaDto
  | Record<string, never>

export interface CapsulaDto {
  id: string
  tipo: TipoCapsula
  generadaPorIa: boolean
  titulo: string
  descripcion: string | null
  orden: number
  contenido: ContenidoCapsula
  material: { id: string; nombre: string; extension: string } | null
  actualizadoEn: string
}

export interface MaterialParaCapsulaDto {
  id: string
  nombre: string
  extension: string
  metadatos: Record<string, string | number | boolean> | null
  transcripcionDisponible: boolean
  transcripcionEstado?: 'NO_APLICA' | 'PENDIENTE' | 'PROCESANDO' | 'LISTO' | 'ERROR'
  transcripcionMotivo?: string | null
}

export interface CapsulasDto {
  capacitacion: { id: string; titulo: string; estado: string; editable: boolean }
  /** Enviar en cada cambio; si otra pestaña modificó el recorrido, la API responde 409. */
  version: number
  maxCapsulas: number
  capsulas: CapsulaDto[]
  /** Solo materiales LISTO de esta capacitación. */
  materiales: MaterialParaCapsulaDto[]
}

export interface CrearCapsulaDto {
  tipo: TipoCapsula
  titulo: string
  descripcion?: string
  materialId?: string
  pantalla?: PantallaCapsulaDto
  inicioSeg?: number
  finSeg?: number
  desde?: number
  hasta?: number
  version?: number
}

export type ActualizarCapsulaDto = Partial<Omit<CrearCapsulaDto, 'tipo'>> & {
  descripcion?: string | null
  /** HU-26: conserva en el banco las preguntas que el nuevo fragmento dejaría fuera. */
  desanclarPreguntas?: boolean
}

export interface ReordenarCapsulasDto {
  version: number
  ids: string[]
}

/** Vista del recorrido tal como lo seguirá el trabajador. */
export interface RecorridoDto {
  capacitacion: { id: string; titulo: string }
  duracionVideoSeg: number
  preguntasSueltas?: number
  opcionesReproductor?: import('./revision-curso.dto.js').OpcionesReproductorDto
  pasos: Array<Omit<CapsulaDto, 'actualizadoEn'>>
}

/** HU-20: tamaños disponibles de cada diapositiva (px de ancho). */
/** DEF-42: 5120 para ampliar en pantallas densas (no existe en renders anteriores). */
export type AnchoDiapositiva = 480 | 1280 | 2560 | 5120

/** HU-20: diapositivas de una cápsula listas para mostrar. */
export interface DiapositivasDto {
  capsula: { id: string; titulo: string }
  /** PROCESANDO: las imágenes aún se generan; volver a consultar en unos segundos. */
  estado: 'LISTO' | 'PROCESANDO' | 'ERROR'
  motivo: string | null
  /** Número de diapositivas de la cápsula (no del archivo completo). */
  total: number
  anchos: AnchoDiapositiva[]
  /** Las URLs firmadas dejan de funcionar en este momento. */
  expiraEn: string | null
  diapositivas: Array<{
    /** Posición dentro de la cápsula, desde 1. */
    numero: number
    /** Página del archivo original. */
    pagina: number
    ancho: number
    alto: number
    /**
     * Vista previa diminuta (data URL) para mostrar al instante.
     * DEF-183: solo viaja en el tramo pedido; el visor conserva las que ya recibió.
     */
    lqip?: string
    /** Solo en el tramo pedido con `desde` y `cantidad`. */
    /** Solo los anchos que tiene el render (ver `anchos`). */
    urls?: Partial<Record<AnchoDiapositiva, string>>
  }>
}

/** HT-12: video HLS de una cápsula; el reproductor se limita al fragmento. */
export interface VideoCapsulaDto {
  capsula: { id: string; titulo: string }
  estado: 'PROCESANDO' | 'LISTO' | 'ERROR'
  motivo: string | null
  url: string | null
  thumbnailUrl: string | null
  tipo: 'application/vnd.apple.mpegurl' | 'video/mp4' | 'video/quicktime'
  inicioSeg: number
  finSeg: number
  expiraEn: string | null
}

/** HU-25: reproducción de una fuente de video que no pertenece a una cápsula. */
export type VideoMaterialDto = Omit<VideoCapsulaDto, 'capsula'> & { capsula: null }
