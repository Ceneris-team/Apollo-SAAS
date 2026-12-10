// HT-08 (APO-353): tema por empresa. Utilidades puras de color (sin DOM).
// La API valida con la misma lógica en apps/api/src/empresas/tema.ts.

/** Color en formato #rrggbb. */
export const COLOR_HEX_REGEX = /^#[0-9a-fA-F]{6}$/

/** WCAG AA para texto normal. */
export const CONTRASTE_MINIMO = 4.5

/**
 * Colores de marca por defecto (tema Apollo «Soft Blue»). Deben coincidir con los
 * valores por defecto de --marca-primary y --marca-accent-strong en
 * apps/client/src/index.css (lo comprueba tema.test.ts).
 */
export const TEMA_APOLLO = { colorPrimario: '#1a5fd0', colorAcento: '#1a5fd0' } as const

/** Lienzo de las pantallas (--background en modo claro): enlaces y textos de acento también van encima. */
export const FONDO_LIENZO = '#eef1f6'

export interface TemaEmpresa {
  colorPrimario: string | null
  colorAcento: string | null
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number]
}

function hex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`
}

function luminancia(color: string): number {
  const [r, g, b] = rgb(color).map((c) => {
    const s = c / 255
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Relación de contraste WCAG entre dos colores #rrggbb (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x)
  return (l1 + 0.05) / (l2 + 0.05)
}

/** Primario y acento se usan con texto blanco encima o como texto sobre blanco. */
export function contrasteConBlancoSuficiente(color: string): boolean {
  return contraste(color, '#ffffff') >= CONTRASTE_MINIMO
}

/** Fondo de la pastilla del menú activo, chips y tintes del acento (--accent). */
export function fondoAcento(acento: string): string {
  return mezclar(acento, '#ffffff', 0.9)
}

/** Color al pasar el mouse sobre el botón primario (--primary-hover). */
export function hoverPrimario(primario: string): string {
  // Más claro si el color es muy oscuro, más oscuro en otro caso.
  return luminancia(primario) < 0.04
    ? mezclar(primario, '#ffffff', 0.18)
    : mezclar(primario, '#000000', 0.15)
}

export type CampoTema = 'colorPrimario' | 'colorAcento'

export interface UsoColor {
  texto: string
  fondo: string
  /** Dónde se ve, para explicar el error («el texto del menú activo»). */
  donde: string
}

/**
 * DEF-36: pares texto/fondo donde de verdad se dibuja cada color de marca, para
 * medir el contraste ahí y no solo contra el blanco:
 * - primario: texto blanco sobre el botón, en reposo y al pasar el mouse.
 * - acento: texto e iconos sobre tarjetas blancas, sobre el lienzo y sobre su
 *   propio tinte (menú activo, chips). El texto blanco sobre el acento sólido
 *   es el mismo par que el acento sobre blanco.
 */
export function usosDelColor(campo: CampoTema, color: string): UsoColor[] {
  return campo === 'colorPrimario'
    ? [
        { texto: '#ffffff', fondo: color, donde: 'el texto blanco del botón principal' },
        {
          texto: '#ffffff',
          fondo: hoverPrimario(color),
          donde: 'el botón principal al pasar el mouse',
        },
      ]
    : [
        { texto: color, fondo: '#ffffff', donde: 'los enlaces sobre las tarjetas' },
        { texto: color, fondo: FONDO_LIENZO, donde: 'los enlaces sobre el fondo de la pantalla' },
        { texto: color, fondo: fondoAcento(color), donde: 'el menú activo y las etiquetas' },
      ]
}

/** El uso con menos contraste del color (el que decide si se acepta). */
export function peorUso(campo: CampoTema, color: string): UsoColor & { ratio: number } {
  return usosDelColor(campo, color)
    .map((uso) => ({ ...uso, ratio: contraste(uso.texto, uso.fondo) }))
    .reduce((peor, uso) => (uso.ratio < peor.ratio ? uso : peor))
}

/** Mensaje de error del color, o null si es válido. Lo comparten el formulario y la API. */
export function errorColorTema(campo: CampoTema, color: string): string | null {
  if (!COLOR_HEX_REGEX.test(color)) return 'Usa el formato #RRGGBB'
  const uso = peorUso(campo, color)
  if (uso.ratio >= CONTRASTE_MINIMO) return null
  // Se trunca (no se redondea): 4.48 no debe mostrarse como «4.5:1» si no alcanza.
  const ratio = Math.floor(uso.ratio * 10) / 10
  return `Contraste insuficiente en ${uso.donde}: ${ratio.toFixed(1)}:1 (mínimo ${CONTRASTE_MINIMO}:1)`
}

/** Mezcla `a` con `b` (peso = proporción de `b`, 0 a 1). */
export function mezclar(a: string, b: string, peso: number): string {
  const [ca, cb] = [rgb(a), rgb(b)]
  return hex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * peso) as [number, number, number])
}

/**
 * Variables CSS que cambia el tema de una empresa (capa semántica de index.css).
 * Solo se derivan de los dos colores de marca; los estados (éxito, peligro…) no cambian.
 * Devuelve {} para el tema por defecto.
 */
export function variablesTema(tema: TemaEmpresa | null | undefined): Record<string, string> {
  const vars: Record<string, string> = {}
  const primario = tema?.colorPrimario
  const acento = tema?.colorAcento
  if (primario && COLOR_HEX_REGEX.test(primario)) {
    vars['--primary'] = primario
    vars['--primary-hover'] = hoverPrimario(primario)
  }
  if (acento && COLOR_HEX_REGEX.test(acento)) {
    vars['--accent-strong'] = acento
    vars['--accent'] = fondoAcento(acento)
  }
  return vars
}
