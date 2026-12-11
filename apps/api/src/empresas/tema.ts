/**
 * HT-08 (APO-353): reglas del tema por empresa.
 * Misma lógica que `packages/shared/src/utils/tema.util.ts` (la usa el cliente para
 * avisar antes de guardar); aquí es la validación que manda. tema.spec.ts comprueba
 * que ambas den el mismo resultado.
 */

/** Color en formato #rrggbb (se guarda en minúsculas). */
export const COLOR_HEX_REGEX = /^#[0-9a-fA-F]{6}$/;

/** WCAG AA para texto normal. */
export const CONTRASTE_MINIMO = 4.5;

/** Lienzo de las pantallas (--background en modo claro). */
export const FONDO_LIENZO = '#eef1f6';

export type CampoTema = 'colorPrimario' | 'colorAcento';

function rgb(hex: string): [number, number, number] {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as [number, number, number];
}

function luminancia(hex: string): number {
  const [r, g, b] = rgb(hex).map((c) => {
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

/** Mezcla `a` con `b` (peso = proporción de `b`, 0 a 1). */
export function mezclar(a: string, b: string, peso: number): string {
  const [ca, cb] = [rgb(a), rgb(b)];
  return `#${[0, 1, 2]
    .map((i) =>
      Math.round(ca[i] + (cb[i] - ca[i]) * peso)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
}

/** Fondo del menú activo, chips y tintes del acento (--accent). */
export const fondoAcento = (acento: string) => mezclar(acento, '#ffffff', 0.9);

/** Botón primario al pasar el mouse (--primary-hover). */
export const hoverPrimario = (primario: string) =>
  luminancia(primario) < 0.04
    ? mezclar(primario, '#ffffff', 0.18)
    : mezclar(primario, '#000000', 0.15);

/**
 * DEF-36: pares texto/fondo donde de verdad se dibuja cada color de marca (no
 * solo el blanco). Primario: texto blanco sobre el botón, en reposo y al pasar
 * el mouse. Acento: texto sobre tarjetas, sobre el lienzo y sobre su propio
 * tinte (menú activo, etiquetas).
 */
export function usosDelColor(campo: CampoTema, color: string) {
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
      ];
}

/** Mensaje de error del color, o null si es válido (mismo texto que el formulario). */
export function errorColorTema(campo: CampoTema, color: string): string | null {
  if (!COLOR_HEX_REGEX.test(color)) return 'Usa el formato #RRGGBB';
  const peor = usosDelColor(campo, color)
    .map((uso) => ({ ...uso, ratio: contraste(uso.texto, uso.fondo) }))
    .reduce((a, b) => (b.ratio < a.ratio ? b : a));
  if (peor.ratio >= CONTRASTE_MINIMO) return null;
  // Se trunca: 4.48 no debe mostrarse como «4.5:1» si no alcanza el mínimo.
  const ratio = Math.floor(peor.ratio * 10) / 10;
  return `Contraste insuficiente en ${peor.donde}: ${ratio.toFixed(1)}:1 (mínimo ${CONTRASTE_MINIMO}:1)`;
}
