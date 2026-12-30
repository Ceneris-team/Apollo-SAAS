import type { CrearCapacitacionInput } from '@apollo/schemas'

export type CrearCapacitacionRequestDto = CrearCapacitacionInput

export interface CapacitacionDto extends CrearCapacitacionRequestDto {
  id: string
  empresaId: string
  creadoPorId: string
  notaMinima: number
  /** HU-53: preguntas al azar por intento de la evaluación final; null si falta configurarla. */
  preguntasEvaluacion: number | null
  /** Preguntas del banco final en el listado de gestión. */
  _count?: { preguntas: number }
  tiempoExamenMinutos?: number | null
  /** HU-54: horas de espera tras un intento desaprobado; 0: sin espera. */
  esperaIntentosHoras: number
  estado: 'DRAFT' | 'IN_REVIEW' | 'OBSERVED' | 'APPROVED' | 'PUBLISHED'
  creadoEn: string
  /** HU-12: solo en el listado del administrador y del supervisor. */
  creadoPor?: { nombres: string; apellidos: string; rol: string }
}

/** APO-43: GET/PUT /capacitaciones/:id/asignaciones (solo administrador). */
export interface AsignacionPuestoDto {
  puestoId: string
  puesto: string
  area: string | null
  /** AAAA-MM-DD en el calendario de Perú; null: sin fecha límite. */
  fechaLimite: string | null
  /** Trabajadores activos que hoy tienen ese puesto. */
  trabajadores: number
}
export interface AsignacionesCapacitacionDto {
  capacitacion: { id: string; titulo: string; estado: string }
  asignaciones: AsignacionPuestoDto[]
}
export interface AsignarPuestosRequestDto {
  puestos: { puestoId: string; fechaLimite?: string | null }[]
}

/** HU-52: regla para redondear la nota sobre 20 antes de compararla con la mínima. */
export type RedondeoNota = 'DOS_DECIMALES' | 'ENTERO_MEDIO_ARRIBA' | 'ENTERO_TRUNCADO'

/** HU-52: actividad que suma a la nota. `id` es la cápsula, o `EVALUACION`. */
export interface ActividadCalificableDto {
  id: string
  tipo: 'VIDEO' | 'PANTALLA' | 'JUEGO' | 'EVALUACION'
  titulo: string
  /** Preguntas o elementos del juego que la componen. */
  elementos: number
}

/** HU-52: GET y PUT /capacitaciones/:id/pesos-nota (administrador o supervisor creador). */
export interface PesosNotaDto {
  capacitacion: { id: string; titulo: string; estado: CapacitacionDto['estado']; editable: boolean }
  notaMinima: number
  redondeo: RedondeoNota
  actividades: ActividadCalificableDto[]
  /** Porcentaje por actividad; null: cada pregunta y cada juego pesa igual (`sinPesos`). */
  pesos: Record<string, number> | null
  /** Porcentaje que tiene hoy cada actividad sin pesos guardados: lo que calcula la API. */
  sinPesos: Record<string, number>
  /** Por qué los pesos guardados ya no sirven (cambiaron las actividades). */
  error: string | null
}

export interface GuardarPesosNotaDto {
  pesos: Record<string, number> | null
  redondeo: RedondeoNota
}

/** HU-29: registros AiGateway asociados a una capacitación. */
export interface GeneracionConsumoIaDto {
  id: string
  generacionId: string | null
  propuestaId: string | null
  proveedor: string
  modelo: string
  operacion: string
  tokensEntrada: number
  tokensSalida: number
  tokensCacheLectura: number
  tokensCacheEscritura: number
  tokensTotales: number
  costoEstimadoUsd: number
  creadoEn: string
}

export interface ConsumoIaCapacitacionDto {
  capacitacion: { id: string; titulo: string }
  generaciones: GeneracionConsumoIaDto[]
  totales: {
    llamadas: number
    tokensEntrada: number
    tokensSalida: number
    tokensCacheLectura: number
    tokensCacheEscritura: number
    tokensTotales: number
    costoEstimadoUsd: number
  }
}
export interface MatrizPuestosDto {
  capacitaciones: { id: string; titulo: string }[]
  puestos: {
    id: string
    nombre: string
    area: string | null
    disponible: boolean
    obligatorias: string[]
    fechasLimite?: Record<string, string | null>
  }[]
}

export interface CambioMatrizPuestosDto {
  puestoId: string
  capacitacionId: string
  obligatoria: boolean
  fechaLimite?: string | null
}
export interface ImagenSolicitadaJuegoDto {
  id: string
  descripcion: string
  juegoId: string
  juegoTitulo: string
  completada: boolean
  /** HU-31: URL interna de la imagen asignada al espacio cuando tiene foto. */
  imagenUrl?: string
  /** HU-34: true cuando el espacio se marcó como "Solo texto" (sin foto). */
  soloTexto?: boolean
  /** OBS-151: presente solo cuando la revisión de este juego no se puede modificar. */
  motivoSoloLectura?: string
}

export interface ImagenesJuegosDto {
  titulo: string
  /** OBS-151: presente solo cuando el curso no se puede modificar (en revisión o publicado para supervisor). */
  motivoSoloLectura?: string
  imagenes: ImagenSolicitadaJuegoDto[]
}

/** HU-34: respuesta de POST /api/capacitaciones/:cursoId/imagenes-juegos/:juegoId/:espacioId/solo-texto. */
export interface RespuestaSoloTextoImagenJuegoDto {
  espacioId: string
  juegoId: string
  completada: true
  soloTexto: true
}

/** HU-31 / HU-32: imagen optimizada en WebP almacenada en el banco de la empresa. */
export interface ImagenBancoDto {
  id: string
  url: string
  urlMovil?: string
  nombreOriginal: string
  descripcion: string | null
  etiquetas: string[]
  formato: 'webp'
  ancho: number
  alto: number
  bytes: number
  anchoMovil?: number
  altoMovil?: number
  bytesMovil?: number
  /** DEF-223: indica si la imagen coincidió con la búsqueda (`q`); omitido al listar sin búsqueda. */
  coincidencia?: boolean
  creadoEn: string
}

/** HU-32: cuerpo de POST /api/capacitaciones/:cursoId/imagenes-juegos/:juegoId/:espacioId/banco. */
export interface AsignarImagenBancoDto {
  imagenId: string
}

/** HU-31: respuesta de POST /api/capacitaciones/:cursoId/imagenes-juegos/:juegoId/:espacioId. */
export interface RespuestaSubidaImagenJuegoDto {
  espacioId: string
  juegoId: string
  imagen: ImagenBancoDto
  completada: true
}
