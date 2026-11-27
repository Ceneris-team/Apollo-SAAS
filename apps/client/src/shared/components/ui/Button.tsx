import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

type Variante = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline'

const VARIANTES: Record<Variante, string> = {
  primary: 'bg-ds-primary text-white hover:bg-ds-primary-hover',
  secondary: 'bg-ds-secondary text-ds-text hover:bg-ds-secondary-hover',
  danger: 'bg-ds-danger text-white hover:bg-ds-danger-hover',
  ghost: 'bg-transparent text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text',
  outline: 'border border-ds-input-border bg-ds-surface text-ds-text hover:bg-ds-input',
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  /** Muestra un indicador de carga y bloquea el botón (evita envíos duplicados). */
  cargando?: boolean
  /** Ocupa todo el ancho disponible (footers de modal con botones iguales). */
  bloque?: boolean
}

/** Botón del design system: 42 px de alto, radio 6 px, texto 14 px/500. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variante = 'primary', cargando = false, bloque = false, className, children, disabled, type = 'button', ...resto },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={cn(
        'inline-flex h-[42px] shrink-0 items-center justify-center gap-2 rounded-ds-control px-4 text-[14px] font-medium',
        'transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-[18px]',
        VARIANTES[variante],
        bloque && 'w-full flex-1',
        className,
      )}
      {...resto}
    >
      {cargando && <LoaderCircle aria-hidden className='animate-spin' />}
      {children}
    </button>
  )
})

/** Botón cuadrado de solo icono; exige un nombre accesible. */
export const IconButton = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & {
  etiqueta: string
  tamano?: 'sm' | 'md'
}>(function IconButton({ etiqueta, tamano = 'md', className, type = 'button', children, ...resto }, ref) {
  return (
    <button
      ref={ref}
      type={type}
      aria-label={etiqueta}
      title={etiqueta}
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-ds-control text-ds-text-secondary transition-colors duration-150',
        'hover:bg-ds-secondary hover:text-ds-text disabled:cursor-not-allowed disabled:opacity-50',
        tamano === 'sm' ? 'size-8 [&_svg]:size-4' : 'size-[42px] [&_svg]:size-[18px]',
        className,
      )}
      {...resto}
    >
      {children}
    </button>
  )
})
