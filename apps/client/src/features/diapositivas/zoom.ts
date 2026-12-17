/**
 * HU-20: geometría del visor (sin React), para poder probarla aparte.
 *
 * La diapositiva se dibuja centrada en el escenario con el tamaño «ajustado»
 * (contain) y se transforma con `translate(x, y) scale(escala)` y origen en su
 * centro. Todas las coordenadas de punto son relativas al centro del escenario.
 */
/**
 * DEF-42: 5120 px es para ampliar en pantallas de alta densidad (retina ×2,
 * monitores ×1,5). Los renders anteriores a DEF-42 solo tienen hasta 2560.
 */
export const ANCHOS = [480, 1280, 2560, 5120] as const
export type Ancho = (typeof ANCHOS)[number]
/**
 * DEF-42: zoom que el visor ofrece siempre, aunque la imagen más grande no dé un
 * píxel por píxel físico. Antes, en una pantalla densa sin la versión de 5120 px
 * el máximo caía por debajo del 100 % y el visor quedaba bloqueado sin poder
 * ampliar; ampliada la diapositiva se lee mejor que ajustada, y CA2 pide poder
 * ampliar y desplazar.
 */
export const ZOOM_GARANTIZADO = 2
/** Una imagen hasta 10 % menor que los píxeles físicos se ve igual (como en `elegirAncho`). */
export const TOLERANCIA_NITIDEZ = 0.9
export const ZOOM_MIN = 1
/** Tope absoluto; el real de cada diapositiva lo da `zoomMaximo` (DEF-17). */
export const ZOOM_MAX = 5
export const ZOOM_DOBLE_TOQUE = 2.5

export interface Tamano {
  ancho: number
  alto: number
}
/** Tamaño ajustado de la diapositiva y la escala máxima a la que sigue nítida. */
export interface Base extends Tamano {
  zoomMax?: number
}
export interface Punto {
  x: number
  y: number
}
export interface Vista {
  escala: number
  x: number
  y: number
}
export const VISTA_INICIAL: Vista = { escala: 1, x: 0, y: 0 }

const limitar = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

/** Tamaño en pantalla de la diapositiva completa dentro del escenario. */
export function ajustar(escenario: Tamano, imagen: Tamano): Tamano {
  if (!escenario.ancho || !escenario.alto || !imagen.ancho || !imagen.alto)
    return { ancho: 0, alto: 0 }
  const r = Math.min(escenario.ancho / imagen.ancho, escenario.alto / imagen.alto)
  return { ancho: imagen.ancho * r, alto: imagen.alto * r }
}

/**
 * DEF-17: escala a la que la imagen más grande disponible aún da un píxel por
 * píxel físico de pantalla. Más allá la imagen se estira y el texto se ve borroso,
 * así que el visor no amplía por encima de este valor.
 *
 * DEF-42: con la imagen de 5120 px las pantallas densas amplían con nitidez real.
 * Cuando esa versión no está (página fuera del presupuesto del render, o material
 * subido antes de DEF-42) el máximo nítido puede caer por debajo del 100 %: ahí se
 * aplica el suelo de ZOOM_GARANTIZADO para que el visor nunca quede bloqueado en
 * 100 %. El visor marca «· máx.» al llegar al tope, sea cual sea.
 */
export function zoomMaximo(
  anchoBase: number,
  dpr: number,
  anchoImagen: number,
  anchoMayor: number = ANCHOS[ANCHOS.length - 1],
): number {
  if (!anchoBase || !anchoImagen) return ZOOM_MIN
  const pixeles = Math.min(anchoImagen, anchoMayor)
  const nitido = pixeles / (anchoBase * Math.max(1, dpr))
  return limitar(Math.max(nitido, ZOOM_GARANTIZADO), ZOOM_MIN, ZOOM_MAX)
}

/**
 * DEF-42: anchos que tiene la diapositiva. Con sus URLs, los firmados; sin ellas,
 * se deduce del tamaño de la hoja (los renders anteriores llegan hasta 2560 px).
 */
export function anchosDisponibles(
  urls: Partial<Record<Ancho, string>> | undefined,
  anchoHoja: number,
): Ancho[] {
  if (urls) {
    const firmados = ANCHOS.filter((a) => !!urls[a])
    if (firmados.length) return firmados
  }
  return anchoHoja > 2560 ? [...ANCHOS] : ANCHOS.filter((a) => a <= 2560)
}

/** Impide desplazar la diapositiva ampliada más allá de sus bordes (sin franjas vacías). */
export function acotar(v: Vista, escenario: Tamano, base: Base): Vista {
  const escala = limitar(v.escala, ZOOM_MIN, base.zoomMax ?? ZOOM_MAX)
  const maxX = Math.max(0, (base.ancho * escala - escenario.ancho) / 2)
  const maxY = Math.max(0, (base.alto * escala - escenario.alto) / 2)
  return { escala, x: limitar(v.x, -maxX, maxX), y: limitar(v.y, -maxY, maxY) }
}

/** Cambia la escala manteniendo quieto el punto de la diapositiva que está bajo `punto`. */
export function zoomEn(
  v: Vista,
  escala: number,
  punto: Punto,
  escenario: Tamano,
  base: Base,
): Vista {
  const nueva = limitar(escala, ZOOM_MIN, base.zoomMax ?? ZOOM_MAX)
  const k = nueva / v.escala
  return acotar(
    { escala: nueva, x: punto.x - (punto.x - v.x) * k, y: punto.y - (punto.y - v.y) * k },
    escenario,
    base,
  )
}

/** Doble toque o doble clic: amplía en ese punto o vuelve a ver la diapositiva completa. */
export function alternarZoom(v: Vista, punto: Punto, escenario: Tamano, base: Base): Vista {
  return v.escala > 1.05 ? VISTA_INICIAL : zoomEn(v, ZOOM_DOBLE_TOQUE, punto, escenario, base)
}

/**
 * Ancho de imagen necesario para verse nítido: píxeles físicos que ocupa la
 * diapositiva a la escala actual. Con red lenta y sin zoom se conforma con 480.
 */
export function elegirAncho(
  anchoPantalla: number,
  dpr: number,
  escala: number,
  redLenta = false,
  disponibles: readonly Ancho[] = ANCHOS,
): Ancho {
  const lista = disponibles.length ? disponibles : ANCHOS
  if (redLenta && escala <= 1) return lista[0]
  const necesario = anchoPantalla * Math.max(1, dpr) * escala
  // Sin zoom, 10 % de tolerancia: una imagen apenas menor se ve igual y pesa mucho
  // menos. Ampliada no (DEF-17/DEF-42): si hay una imagen mayor, se usa la que da
  // al menos un píxel por píxel físico, para no mostrar la anterior estirada.
  const tolerancia = escala > 1 ? 1 : TOLERANCIA_NITIDEZ
  return lista.find((a) => a >= necesario * tolerancia) ?? lista[lista.length - 1]
}

/** Gesto de deslizar para cambiar de diapositiva: -1 anterior, 1 siguiente, 0 nada. */
export function direccionDeslizar(dx: number, dy: number, anchoEscenario: number): -1 | 0 | 1 {
  const umbral = Math.min(80, Math.max(40, anchoEscenario * 0.12))
  if (Math.abs(dx) < umbral || Math.abs(dx) < Math.abs(dy) * 1.2) return 0
  return dx < 0 ? 1 : -1
}
