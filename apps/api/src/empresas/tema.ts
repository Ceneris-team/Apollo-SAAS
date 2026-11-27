/**
 * HT-08 (APO-353): reglas del tema por empresa.
 * Misma lógica que `packages/shared/src/utils/tema.util.ts` (la usa el cliente para
 * avisar antes de guardar); aquí es la validación que manda.
 */

/** Color en formato #rrggbb (se guarda en minúsculas). */
export const COLOR_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

/** WCAG AA para texto normal. */
export const CONTRASTE_MINIMO = 4.5;

function luminancia(hex: string): number {
  const canal = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * canal(1) + 0.7152 * canal(3) + 0.0722 * canal(5);
}

/** Relación de contraste WCAG entre dos colores #rrggbb (1 a 21). */
export function contraste(a: string, b: string): number {
  const [l1, l2] = [luminancia(a), luminancia(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/**
 * Ambos colores se usan sobre blanco o con texto blanco encima (botón primario,
 * enlaces, foco), así que deben contrastar al menos 4.5:1 con el blanco.
 */
export function contrasteConBlancoSuficiente(hex: string): boolean {
  return contraste(hex, '#ffffff') >= CONTRASTE_MINIMO;
}
