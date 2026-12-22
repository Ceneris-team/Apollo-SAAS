import type { RecorteImagenJuego } from './imagenesJuegosApi'

/** Proporción uniforme 4:3 (960×720) usada por todas las tarjetas de los juegos. */
export const PROPORCION_TARJETA_JUEGO = 4 / 3
export const ZOOM_MIN = 1
export const ZOOM_MAX = 3

function clamp(valor: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, valor))
}

function redondear(valor: number): number {
  return Math.round(valor * 1_000_000) / 1_000_000
}

export function tieneOtrasProporciones(
  anchoNatural: number,
  altoNatural: number,
  proporcion = PROPORCION_TARJETA_JUEGO,
): boolean {
  if (anchoNatural <= 0 || altoNatural <= 0) return false
  return Math.abs(anchoNatural / altoNatural - proporcion) > 0.01
}

/**
 * Calcula el mayor recorte centrado con proporción 4:3 dentro de una imagen de
 * dimensiones naturales dadas (coordenadas normalizadas en [0, 1]).
 */
export function calcularRecorteAutomatico(
  anchoNatural: number,
  altoNatural: number,
  proporcion = PROPORCION_TARJETA_JUEGO,
): RecorteImagenJuego {
  if (anchoNatural <= 0 || altoNatural <= 0) {
    return { x: 0, y: 0, ancho: 1, alto: 1 }
  }
  const relacion = anchoNatural / altoNatural
  if (Math.abs(relacion - proporcion) <= 0.005) {
    return { x: 0, y: 0, ancho: 1, alto: 1 }
  }
  if (relacion > proporcion) {
    const ancho = proporcion / relacion
    return {
      x: redondear((1 - ancho) / 2),
      y: 0,
      ancho: redondear(ancho),
      alto: 1,
    }
  }
  const alto = relacion / proporcion
  return {
    x: 0,
    y: redondear((1 - alto) / 2),
    ancho: 1,
    alto: redondear(alto),
  }
}

/**
 * Calcula el recorte normalizado 4:3 aplicando zoom [1, 3] y posición
 * horizontal/vertical normalizada [0, 1] (0.5 = centrado).
 */
export function calcularRecorteAjustado(
  anchoNatural: number,
  altoNatural: number,
  zoom: number,
  desplazamientoX: number,
  desplazamientoY: number,
  proporcion = PROPORCION_TARJETA_JUEGO,
): RecorteImagenJuego {
  const base = calcularRecorteAutomatico(anchoNatural, altoNatural, proporcion)
  const zoomSeguro = clamp(zoom, ZOOM_MIN, ZOOM_MAX)
  const ancho = clamp(base.ancho / zoomSeguro, 0.05, 1)
  const alto = clamp(base.alto / zoomSeguro, 0.05, 1)
  const maxX = Math.max(0, 1 - ancho)
  const maxY = Math.max(0, 1 - alto)
  const x = maxX * clamp(desplazamientoX, 0, 1)
  const y = maxY * clamp(desplazamientoY, 0, 1)

  return {
    x: redondear(x),
    y: redondear(y),
    ancho: redondear(ancho),
    alto: redondear(alto),
  }
}

/**
 * Convierte un recorte normalizado en estilos CSS para renderizar exactamente
 * la región recortada dentro de un marco `aspect-[4/3] overflow-hidden relative`.
 */
export function estiloImagenEnMarco(recorte: RecorteImagenJuego) {
  return {
    width: `${(100 / recorte.ancho).toFixed(4)}%`,
    height: `${(100 / recorte.alto).toFixed(4)}%`,
    left: `${((-recorte.x / recorte.ancho) * 100).toFixed(4)}%`,
    top: `${((-recorte.y / recorte.alto) * 100).toFixed(4)}%`,
  }
}
