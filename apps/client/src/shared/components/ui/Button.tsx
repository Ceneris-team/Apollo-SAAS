import { forwardRef, type ButtonHTMLAttributes } from 'react'
import { cva } from 'class-variance-authority'
import { LoaderCircle } from 'lucide-react'
import { Slot } from 'radix-ui'
import { cn } from '../../lib/cn'

type Variante = 'primary' | 'secondary' | 'danger' | 'ghost' | 'outline'

const respuestaAlPulsar =
  'motion-safe:transition-[background-color,border-color,color,scale] motion-safe:duration-150 motion-safe:ease-out motion-safe:enabled:active:scale-[0.98]'

/** Variantes del botón (cva, mismo patrón que shadcn/ui) sobre la capa semántica de tokens. */
const boton = cva(
  [
    'inline-flex h-[42px] items-center justify-center gap-2 rounded-ds-control px-4 text-[14px] font-medium',
    respuestaAlPulsar,
    'disabled:cursor-not-allowed disabled:opacity-60 [&_svg]:size-[18px]',
  ],
  {
    variants: {
      variante: {
        primary: 'bg-primary text-primary-foreground hover:bg-primary-hover',
        secondary: 'bg-secondary text-secondary-foreground hover:bg-secondary-hover',
        danger: 'bg-destructive text-destructive-foreground hover:bg-destructive-hover',
        ghost: 'bg-transparent text-muted-foreground hover:bg-secondary hover:text-foreground',
        outline: 'border border-input bg-card text-foreground hover:bg-field',
      } satisfies Record<Variante, string>,
      bloque: {
        true: 'w-full min-w-0 shrink',
        false: 'shrink-0',
      },
    },
    defaultVariants: { variante: 'primary', bloque: false },
  },
)

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variante?: Variante
  /** Muestra un indicador de carga y bloquea el botón (evita envíos duplicados). */
  cargando?: boolean
  /** Ocupa todo el ancho disponible (footers de modal con botones iguales). */
  bloque?: boolean
  /** Aplica el estilo al hijo en lugar de renderizar un <button> (p. ej. un enlace). */
  asChild?: boolean
}

/** Botón del design system: 42 px de alto, radio 6 px, texto 14 px/500. */
export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variante = 'primary', cargando = false, bloque = false, asChild = false, className, children, disabled, type = 'button', ...resto },
  ref,
) {
  const clases = cn(boton({ variante, bloque }), className)
  if (asChild) {
    return <Slot.Root ref={ref} className={clases} {...resto}>{children}</Slot.Root>
  }
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || cargando}
      aria-busy={cargando || undefined}
      className={clases}
      {...resto}
    >
      {cargando && <LoaderCircle aria-hidden className='motion-safe:animate-spin' />}
      {children}
    </button>
  )
})

const botonIcono = cva(
  [
    'inline-flex shrink-0 items-center justify-center rounded-ds-control text-muted-foreground',
    respuestaAlPulsar,
    'hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50',
  ],
  {
    variants: {
      tamano: {
        sm: 'size-8 [&_svg]:size-4',
        md: 'size-[42px] [&_svg]:size-[18px]',
      },
    },
    defaultVariants: { tamano: 'md' },
  },
)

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
      className={cn(botonIcono({ tamano }), className)}
      {...resto}
    >
      {children}
    </button>
  )
})
