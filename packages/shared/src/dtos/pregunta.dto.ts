/** HU-26: banco de preguntas de una capacitación. */
export type TipoPregunta = 'OPCION_UNICA' | 'OPCION_MULTIPLE' | 'VERDADERO_FALSO'
export type OrigenPregunta = 'MANUAL' | 'IA'

export interface OpcionPreguntaDto {
  /** Asignado por la API según la posición: a, b, c… (V/F: v, f). */
  id: string
  texto: string
  correcta: boolean
}

export interface FuentePreguntaResumenDto {
  tipo: 'VIDEO' | 'DIAPOSITIVA' | 'MANUAL' | 'IA_SIN_FUENTE'
  etiqueta: string
  capsulaId: string | null
  materialId?: string | null
  numero?: number | null
  desde?: number | null
  hasta?: number | null
  segundo?: number | null
  inicioSeg?: number | null
  finSeg?: number | null
  texto?: string | null
  aproximada?: boolean
}

export interface FuentePreguntaDetalleDto {
  tipo: 'VIDEO' | 'DIAPOSITIVA' | 'MANUAL' | 'IA_SIN_FUENTE'
  etiqueta: string
  aproximada?: boolean
  capsula?: { id: string; titulo: string } | null
  video?: {
    materialId: string
    materialDisponible: boolean
    inicioSeg: number
    finSeg: number
    segundo: number | null
    fraseOrigen: string | null
    segmentos: Array<{ inicioSeg: number; finSeg: number; texto: string; resaltado: boolean }>
  } | null
  diapositiva?: {
    materialId: string
    numero: number | null
    desde: number
    hasta: number | null
    totalPaginas: number | null
    lqip: string | null
    ancho: number | null
    alto: number | null
    url: string | null
    texto: string | null
  } | null
}

export interface PreguntaDto {
  id: string
  tipo: TipoPregunta
  origen: OrigenPregunta
  enunciado: string
  opciones: OpcionPreguntaDto[]
  explicacion: string
  /** Cápsula de video, diapositivas o pantalla propia; null si la pregunta está suelta en el banco. */
  capsulaId: string | null
  /** Segundo absoluto del material de video (dentro del fragmento de la cápsula). */
  segundo: number | null
  orden: number
  actualizadoEn: string
  fuente?: FuentePreguntaResumenDto | null
  regeneraciones?: number
  editadaPorHumano?: boolean
  revisada?: boolean
}

/** Cápsula de video a la que se puede anclar una pregunta. */
export interface CapsulaVideoParaPreguntaDto {
  id: string
  titulo: string
  orden: number
  inicioSeg: number
  finSeg: number
  material: { id: string; nombre: string }
}

/** Cápsula de diapositivas con material (PDF/PPTX) a la que puede pertenecer una pregunta IA. */
export interface CapsulaDiapositivasParaPreguntaDto {
  id: string
  titulo: string
  orden: number
  materialId: string
  desde: number
  hasta: number | null
  material: { id: string; nombre: string } | null
}

export interface LimitesPreguntasDto {
  maxPreguntas: number
  maxPorCapsula: number
  /** Separación mínima entre dos preguntas de la misma cápsula. */
  separacionMinSeg: number
  minOpciones: number
  maxOpciones: number
}

export interface PreguntasDto {
  capacitacion: { id: string; titulo: string; estado: string; editable: boolean }
  /** Enviar en cada cambio; si el banco cambió en otra pestaña, la API responde 409. */
  version: number
  limites: LimitesPreguntasDto
  preguntas: PreguntaDto[]
  capsulasVideo: CapsulaVideoParaPreguntaDto[]
  capsulasPantalla?: { id: string; titulo: string; orden: number }[]
  capsulasDiapositivas?: CapsulaDiapositivasParaPreguntaDto[]
  iaDisponible?: boolean
  iaMotivo?: string | null
}

export interface RegenerarPreguntaDto {
  version: number
  instruccion?: string
}

/**
 * Crear o reemplazar una pregunta.
 * - OPCION_UNICA / OPCION_MULTIPLE: `opciones` con su marca de correcta.
 * - VERDADERO_FALSO: sin `opciones`; `esVerdadera` indica si el enunciado es verdadero.
 * Para anclarla al video se envían `capsulaId` y `segundo` juntos.
 */
export interface GuardarPreguntaDto {
  tipo: TipoPregunta
  enunciado: string
  opciones?: Array<{ texto: string; correcta: boolean }>
  esVerdadera?: boolean
  explicacion: string
  capsulaId?: string | null
  segundo?: number | null
  version?: number
}

/** 409 al recortar, cambiar de material o borrar una cápsula con preguntas ancladas fuera del nuevo fragmento. */
export interface ConflictoPreguntasAncladasDto {
  statusCode: 409
  codigo: 'PREGUNTAS_ANCLADAS'
  message: string
  preguntas: Array<{ id: string; enunciado: string; segundo: number | null }>
}
