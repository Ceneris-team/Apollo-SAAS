import { cn } from '../../lib/cn'

/** Clases de inputs y selects: 48 px, fondo suave, borde sutil, radio 14 px; al enfocar pasan a blanco. */
export const claseControl = cn(
  'h-12 w-full min-w-0 rounded-ds-control border border-ds-border bg-ds-input px-4 text-[14px] text-ds-text',
  'placeholder:text-ds-text-secondary/80 transition-colors duration-150',
  'hover:border-ds-input-border focus:border-primary focus:bg-ds-surface focus:outline-none focus-visible:outline-none',
  'focus:ring-4 focus:ring-ds-accent-subtle',
  'aria-[invalid=true]:border-ds-danger aria-[invalid=true]:focus:ring-ds-danger/15',
  'disabled:cursor-not-allowed disabled:opacity-60',
)

export const claseLabel = 'mb-2 block text-[13px] font-semibold text-ds-text'

/** Filas con espacio suficiente para la información y alineación consistente. */
export const claseFila = 'min-h-[68px] transition-colors duration-150'
export const claseCelda = 'px-5 py-3.5 align-middle text-ds-text'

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
