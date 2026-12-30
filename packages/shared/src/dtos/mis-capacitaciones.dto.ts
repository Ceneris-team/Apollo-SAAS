/** HU-44: «Mis capacitaciones» del trabajador. */

/**
 * PENDIENTE: aún no la empieza · EN_CURSO: la empezó o desaprobó con intentos disponibles ·
 * SIN_INTENTOS: desaprobó y agotó los intentos · APROBADA: nota ≥ nota mínima.
 */
export type EstadoMiCapacitacion = 'PENDIENTE' | 'EN_CURSO' | 'SIN_INTENTOS' | 'APROBADA'

/** VENCIDA: pasó la fecha límite · HOY: vence hoy · PRONTO: vence en 7 días o menos. */
export type UrgenciaMiCapacitacion = 'VENCIDA' | 'HOY' | 'PRONTO'

export type EstadoCertificadoPdf = 'PENDIENTE' | 'GENERADO' | 'ERROR'

export interface MiCapacitacionDto {
  id: string
  titulo: string
  descripcion: string
  categoria: string
  duracionMinutos: number
  estado: EstadoMiCapacitacion
  /** El plazo de resolución del examen actual se agotó. */
  examenVencido?: boolean
  avance: { porcentaje: number; completadas: number; total: number }
  nota: {
    /** Mejor nota sobre 20; null si aún no rinde la evaluación. */
    mejor: number | null
    minima: number
    intentosUsados: number
    intentosMaximos: number
    intentosRestantes: number
  }
  /** Día límite AAAA-MM-DD (calendario de Perú); null si no tiene. */
  fechaLimite: string | null
  /** Días que faltan (negativo si ya venció); null sin fecha límite. */
  diasRestantes: number | null
  /** Solo para capacitaciones no aprobadas. */
  urgencia: UrgenciaMiCapacitacion | null
  aprobadoEn: string | null
  certificadoCodigo?: string
  /** Estado del PDF asociado exactamente al código de certificado devuelto. */
  certificadoEstadoPdf?: EstadoCertificadoPdf
  /** HU-62: aprobada sin identidad verificada; el certificado queda retenido hasta aprobarla. */
  certificadoRetenido?: boolean
  constancia?: { nota: number; aprobadoEn: string }
  /** HU-77: hay que volver a aprobarla porque venció ese día (AAAA-MM-DD). */
  recertificacion?: { vencioEn: string }
  /** HU-77: aprobada; día en que termina su vigencia (AAAA-MM-DD). */
  venceEn?: string
  completadoEn?: string
  /** De un puesto anterior (no asignada al actual): aprobada (historial) o solo consulta. */
  historial: boolean
  /** HU-16: asignada al puesto actual; solo estas cuentan como pendientes. */
  obligatoria: boolean
  /** HU-16: en curso en un puesto anterior; visible, pero ya no se puede terminar. */
  soloConsulta: boolean
}

export interface MisCapacitacionesDto {
  trabajador: { nombres: string; puesto: string | null }
  /** Fecha de hoy en Perú (AAAA-MM-DD) con la que se calcularon los vencimientos. */
  hoy: string
  /** El trabajador no tiene puesto: no puede tener capacitaciones asignadas. */
  sinPuesto: boolean
  resumen: {
    total: number
    pendientes: number
    enCurso: number
    sinIntentos: number
    aprobadas: number
    /** HU-16: en curso de un puesto anterior (no cuentan en el total). */
    soloConsulta: number
    proximoVencimiento: { id: string; titulo: string; diasRestantes: number } | null
  }
  /** Capacitación en curso tocada más recientemente («Continúa donde lo dejaste»). */
  continuarId: string | null
  /**
   * Ordenadas: pendientes, en curso, sin intentos y aprobadas; dentro de cada grupo, por fecha
   * límite. Las de solo consulta (HU-16) van al final.
   */
  capacitaciones: MiCapacitacionDto[]
}

/** HU-47: dónde quedó el trabajador dentro de una sección. */
export interface PosicionSeccionDto {
  /** Video: segundo donde quedó. */
  segundo?: number
  /** Video: preguntas ancladas ya respondidas. */
  respondidas?: string[]
  /** Diapositivas: número de la diapositiva abierta (desde 1). */
  diapositiva?: number
  /** Minijuego a medio jugar (atado a la revisión publicada). */
  juego?: { revisionId: string; estado: unknown }
}

export type EventoRecorridoDto = { clave: string; ocurridoEn: string } & (
  | { tipo: 'PANTALLA_VISTA'; capsulaId: string }
  | { tipo: 'DIAPOSITIVA_VISTA'; capsulaId: string; diapositiva: number }
  | { tipo: 'RESPUESTA_PREGUNTA'; preguntaId: string; ids: string[] }
)

/**
 * HU-47: último punto guardado del recorrido (PUT /mis-capacitaciones/:id/avance).
 * Solo vale para la misma `version` del recorrido y el mismo `intento`.
 */
export interface PuntoGuardadoDto {
  version: string
  eventos?: EventoRecorridoDto[]
  intento?: string
  /** Pestaña que guardó y orden de sus envíos (el servidor descarta uno que llega tarde). */
  origen?: string
  secuencia?: number
  /** Sección abierta al guardar. */
  seccionId?: string
  completadas: string[]
  /** Respuestas de las pantallas de preguntas, por sección. */
  respuestas: Record<
    string,
    Record<
      string,
      {
        ids: string[]
        /** Corrección de las pantallas; la evaluación final (HU-53) solo guarda `ids`. */
        correcta?: boolean
        respuestas?: string[]
        opcionesCorrectas?: string[]
        explicacion?: string
      }
    >
  >
  posiciones: Record<string, PosicionSeccionDto>
}

/** DEF-16: GET /mis-capacitaciones/:id/capsulas. */
export interface CapsulasDeMiCapacitacionDto {
  /** HU-47: último punto guardado desde cualquier dispositivo. */
  puntoGuardado?: PuntoGuardadoDto
  /** HU-53: preguntas de la evaluación final (las que se sortean en cada intento). */
  preguntasSueltas?: number
  opcionesReproductor?: import('./revision-curso.dto.js').OpcionesReproductorDto
  juegosCompletados?: string[]
  /** HU-45: videos que el servidor validó como vistos completos en el intento actual. */
  videosCompletados?: string[]
  versionRecorrido?: string
  intento?: string
  puedeReintentar?: boolean
  /** HU-54: mientras corre la espera entre intentos, desde cuándo podrá empezar otro (ISO). */
  reintentarDesde?: string
  id: string
  titulo: string
  capsulas: {
    id: string
    titulo: string
    tipo: 'VIDEO' | 'DIAPOSITIVAS' | 'JUEGO'
    pantalla?: boolean
  }[]
}

/** HU-55: actividad calificada en el intento con la mejor nota. */
export interface ActividadResultadoDto {
  /** Id de la cápsula, o `EVALUACION` para la evaluación final. */
  id: string
  /** VIDEO: preguntas del video · PANTALLA: preguntas de una pantalla · JUEGO · EVALUACION. */
  tipo: 'VIDEO' | 'PANTALLA' | 'JUEGO' | 'EVALUACION'
  titulo: string
  /** Porcentaje de la nota final que representa (0 a 100). */
  peso: number
  /** Preguntas o elementos del juego resueltos bien. */
  aciertos: number
  total: number
  /** Nota de la actividad de 0 a 20. */
  nota: number
}

/** HU-55: GET /mis-capacitaciones/:id/resultado. La nota y el detalle son del mejor intento. */
export interface ResultadoMiCapacitacionDto {
  /** Mejor nota de 0 a 20. */
  nota: number
  notaMinima: number
  aprobada: boolean
  intentosUsados: number
  intentosMaximos: number
  /** Cuándo se calificó el intento con la mejor nota (ISO); null si no hay registro. */
  calificadoEn: string | null
  /** Vacío si el intento no dejó el detalle registrado. */
  actividades: ActividadResultadoDto[]
}

/** HU-45: GET/POST /mis-capacitaciones/:id/capsulas/:capsulaId/avance. */
export interface AvanceVideoDto {
  /** Segundo absoluto del material hasta donde puede llegar (lo ya visto). */
  segundoMaximo: number
  completada: boolean
}

/** HU-45: avance al abrir el video; `registra` es false si ya no admite avance. */
export interface AvanceVideoActualDto extends AvanceVideoDto {
  registra: boolean
}

/** HU-46: pregunta que pausa el video, tal como la recibe el trabajador (sin la correcta). */
export interface PreguntaVideoTrabajadorDto {
  id: string
  tipo: import('./pregunta.dto.js').TipoPregunta
  enunciado: string
  /** Segundo absoluto del material donde se pausa el video. */
  segundo: number
  opciones: { id: string; texto: string }[]
  /** Ya la respondió bien en el intento vigente: no vuelve a pausar. */
  resuelta: boolean
}

/** HU-46: GET /mis-capacitaciones/:id/capsulas/:capsulaId/preguntas. */
export interface PreguntasVideoTrabajadorDto {
  /** false si el curso ya no admite avance (aprobado o solo consulta): no se pausa. */
  registra: boolean
  preguntas: PreguntaVideoTrabajadorDto[]
}

/** HU-46: POST .../preguntas/:preguntaId/respuesta. */
export interface ResponderPreguntaVideoDto {
  /** UUID por envío: un reintento de red con la misma clave no duplica el evento. */
  clave: string
  opciones: string[]
}

/** HU-46: resultado de responder. Nunca incluye cuál era la correcta. */
export interface ResultadoPreguntaVideoDto {
  correcta: boolean
  explicacion: string
  numeroIntento: number
}

/**
 * HU-53: POST /mis-capacitaciones/:id/examen. Preguntas sorteadas del banco para
 * el intento actual, en el orden en que se muestran y sin las respuestas correctas.
 */
export interface ExamenFinalDto {
  venceEn?: string | null
  horaServidor?: string
  preguntas: {
    id: string
    enunciado: string
    tipo: 'OPCION_UNICA' | 'OPCION_MULTIPLE' | 'VERDADERO_FALSO'
    opciones: { id: string; texto: string }[]
  }[]
}
