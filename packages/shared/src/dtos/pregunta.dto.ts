/** HU-26: banco de preguntas de una capacitación. */
export type TipoPregunta = 'OPCION_UNICA' | 'OPCION_MULTIPLE' | 'VERDADERO_FALSO'
export type OrigenPregunta = 'MANUAL' | 'IA'

export interface OpcionPreguntaDto {
  /** Asignado por la API según la posición: a, b, c… (V/F: v, f). */
  id: string
  texto: string
  correcta: boolean
}

export interface PreguntaDto {
  id: string
  tipo: TipoPregunta
  origen: OrigenPregunta
  enunciado: string
  opciones: OpcionPreguntaDto[]
  explicacion: string
  /** Cápsula de video o pantalla propia; null si la pregunta está suelta en el banco. */
  capsulaId: string | null
  /** Segundo absoluto del material de video (dentro del fragmento de la cápsula). */
  segundo: number | null
  orden: number
  actualizadoEn: string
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
