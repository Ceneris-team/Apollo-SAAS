import { cn } from '../../lib/cn'

/** Clases de inputs y selects: 42 px, fondo gris claro, borde sutil, radio 6 px. */
export const claseControl = cn(
  'h-[42px] w-full min-w-0 rounded-ds-control border border-ds-input-border bg-ds-input px-3 text-[14px] text-ds-text',
  'placeholder:text-ds-text-secondary/80 transition-colors duration-150',
  'hover:border-muted-foreground/50 focus:border-ds-accent focus:bg-ds-surface focus:outline-none focus-visible:outline-none',
  'focus:ring-[3px] focus:ring-ds-accent/15',
  'aria-[invalid=true]:border-ds-danger aria-[invalid=true]:focus:ring-ds-danger/15',
  'disabled:cursor-not-allowed disabled:opacity-60',
)

export const claseLabel = 'mb-1.5 block text-[13px] font-medium text-ds-text'

/** Filas de tabla de 62 px con hover sutil y celdas con padding horizontal de 16 px. */
export const claseFila = 'h-[62px] transition-colors duration-150 hover:bg-ds-bg'
export const claseCelda = 'px-4 py-2.5 align-middle text-ds-text'

/** Iniciales para avatares (máximo 2 letras). */
export function iniciales(...partes: (string | null | undefined)[]) {
  return (
    partes
      .map((p) => p?.trim().charAt(0) ?? '')
      .join('')
      .toUpperCase()
      .slice(0, 2) || '?'
  )
}
