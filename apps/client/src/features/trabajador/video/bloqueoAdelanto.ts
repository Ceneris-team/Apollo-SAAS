/**
 * HU-45 (CA1): reglas puras del reproductor del trabajador. Solo se puede
 * retroceder; nunca ir más allá de lo que ya vio.
 */

export interface Fragmento {
  inicioSeg: number
  finSeg: number
}

/** Holgura para no rebotar por décimas que el navegador redondea al buscar. */
export const TOLERANCIA_BUSQUEDA = 0.5
/** Holgura del avance natural entre dos lecturas del reloj del video. */
export const HOLGURA_NATURAL = 0.75
/** Cada cuánto se informa el avance al servidor mientras reproduce (milisegundos). */
export const INTERVALO_REPORTE_MS = 10_000
/**
 * Lo máximo que se deja avanzar sin que el servidor haya guardado el avance.
 * El servidor acumula como máximo ~35 s de saldo (SALDO_MAXIMO_SEG en la API):
 * si se acumulara más sin conexión, lo rechazaría y el trabajador perdería lo visto.
 */
export const MAXIMO_SIN_GUARDAR_SEG = 20
/** Tiempo máximo de espera de un reporte antes de darlo por perdido (milisegundos). */
export const ESPERA_REPORTE_MS = 15_000
/** Cada cuánto se reintenta guardar mientras el video está en pausa por falta de conexión. */
export const REINTENTO_GUARDADO_MS = 4_000

const acotar = (t: number, f: Fragmento) => Math.min(f.finSeg, Math.max(f.inicioSeg, t))

/**
 * Posición a la que hay que devolver el video tras una búsqueda, o null si la
 * búsqueda es válida (retroceder o quedarse dentro de lo visto).
 */
export function destinoBusqueda(t: number, maximo: number, f: Fragmento): number | null {
  if (!Number.isFinite(t)) return acotar(maximo, f)
  if (t > maximo + TOLERANCIA_BUSQUEDA) return acotar(maximo, f)
  if (t < f.inicioSeg - 0.05) return f.inicioSeg
  return null
}

export interface Lectura {
  /** Posición del video (s). */
  t: number
  /** Reloj de pared en ms (performance.now()). */
  reloj: number
}

/**
 * Nuevo máximo visto tras una lectura durante la reproducción. Solo crece si el
 * video avanzó de forma natural: no más que el tiempo real transcurrido (a 1×)
 * y partiendo de una posición ya vista. Un salto, aunque se cuele, no cuenta.
 */
export function maximoTrasLectura(
  anterior: Lectura,
  actual: Lectura,
  maximo: number,
  f: Fragmento,
): number {
  const avance = actual.t - anterior.t
  const transcurrido = Math.max(0, (actual.reloj - anterior.reloj) / 1000)
  const natural =
    avance >= 0 &&
    avance <= transcurrido + HOLGURA_NATURAL &&
    anterior.t <= maximo + TOLERANCIA_BUSQUEDA
  if (!natural || actual.t <= maximo) return maximo
  return Math.min(f.finSeg, actual.t)
}

/**
 * true si lo visto en el reproductor supera lo guardado en el servidor en más de
 * lo que el servidor aceptaría de una vez: hay que pausar hasta poder guardarlo.
 */
export function excedeSinGuardar(maximo: number, guardado: number) {
  return maximo - guardado > MAXIMO_SIN_GUARDAR_SEG
}

/** Lo visto dentro del fragmento, de 0 a 1, para la barra de avance. */
export function fraccionVista(maximo: number, f: Fragmento) {
  const total = f.finSeg - f.inicioSeg
  if (total <= 0) return 1
  return Math.min(1, Math.max(0, (maximo - f.inicioSeg) / total))
}

/** Dónde retomar al abrir el video: donde se quedó, salvo que ya lo terminó. */
export function posicionInicial(maximo: number, completada: boolean, f: Fragmento) {
  if (completada || maximo >= f.finSeg - 1) return f.inicioSeg
  return acotar(maximo, f)
}
