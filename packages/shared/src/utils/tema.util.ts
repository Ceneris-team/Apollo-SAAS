// HT-08 (APO-353): tema por empresa. Utilidades puras de color (sin DOM).
// La API valida con la misma lógica en apps/api/src/empresas/tema.ts.

/** Color en formato #rrggbb. */
export const COLOR_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

/** WCAG AA para texto normal. */
export const CONTRASTE_MINIMO = 4.5;

/** Colores de marca por defecto (tema Apollo). */
export const TEMA_APOLLO = { colorPrimario: '#142a44', colorAcento: '#155ba1' } as const;

export interface TemaEmpresa {
  colorPrimario: string | null;
  colorAcento: string | null;
}

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function hex([r, g, b]: [number, number, number]): string {
  return `#${[r, g, b].map((c) => Math.round(c).toString(16).padStart(2, '0')).join('')}`;
}

function luminancia(color: string): number {
  const [r, g, b] = rgb(color).map((c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Relación de contraste WCAG entre dos colores #rrggbb (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Primario y acento se usan con texto blanco encima o como texto sobre blanco. */
export function contrasteConBlancoSuficiente(color: string): boolean {
  return contraste(color, '#ffffff') >= CONTRASTE_MINIMO;
}

/** Mezcla `a` con `b` (peso = proporción de `b`, 0 a 1). */
export function mezclar(a: string, b: string, peso: number): string {
  const [ca, cb] = [rgb(a), rgb(b)];
  return hex([0, 1, 2].map((i) => ca[i] + (cb[i] - ca[i]) * peso) as [number, number, number]);
}

/**
 * Variables CSS que cambia el tema de una empresa (capa semántica de index.css).
 * Solo se derivan de los dos colores de marca; los estados (éxito, peligro…) no cambian.
 * Devuelve {} para el tema por defecto.
 */
export function variablesTema(tema: TemaEmpresa | null | undefined): Record<string, string> {
  const vars: Record<string, string> = {};
  const primario = tema?.colorPrimario;
  const acento = tema?.colorAcento;
  if (primario && COLOR_HEX_REGEX.test(primario)) {
    vars['--primary'] = primario;
    // Hover: más claro si el color es muy oscuro, más oscuro en otro caso.
    vars['--primary-hover'] =
      luminancia(primario) < 0.04 ? mezclar(primario, '#ffffff', 0.18) : mezclar(primario, '#000000', 0.15);
  }
  if (acento && COLOR_HEX_REGEX.test(acento)) {
    vars['--accent-strong'] = acento;
    vars['--accent'] = mezclar(acento, '#ffffff', 0.9);
  }
  return vars;
}
