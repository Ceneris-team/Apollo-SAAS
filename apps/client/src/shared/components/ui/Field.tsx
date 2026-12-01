import { cloneElement, forwardRef, isValidElement, type ReactElement, type ReactNode } from 'react'
import { ChevronDown } from 'lucide-react'
import { cn } from '../../lib/cn'
import { claseControl, claseLabel } from './estilos'

/** Select nativo con el estilo del design system y chevron Lucide. */
export const Select = forwardRef<HTMLSelectElement, React.SelectHTMLAttributes<HTMLSelectElement>>(
  function Select({ className, children, ...resto }, ref) {
    return (
      <div className="relative min-w-0 flex-1">
        <select
          ref={ref}
          className={cn(claseControl, 'appearance-none pr-9', className)}
          {...resto}
        >
          {children}
        </select>
        <ChevronDown
          aria-hidden
          className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 text-ds-text-secondary"
        />
      </div>
    )
  },
)

/**
 * Campo con etiqueta encima, mensaje de ayuda y error asociados al control
 * (aria-describedby / aria-invalid) para lectores de pantalla.
 */
export function Field({
  id,
  label,
  error,
  ayuda,
  children,
  className,
}: {
  id: string
  label: ReactNode
  error?: string | null
  ayuda?: ReactNode
  children: ReactNode
  className?: string
}) {
  const idAyuda = `${id}-ayuda`
  const idError = `${id}-error`
  const describedBy = error ? idError : ayuda ? idAyuda : undefined
  const control = isValidElement(children)
    ? cloneElement(children as ReactElement<Record<string, unknown>>, {
        'aria-describedby': describedBy,
        'aria-invalid': error ? true : undefined,
      })
    : children

  return (
    <div className={cn('min-w-0', className)}>
      <label htmlFor={id} className={claseLabel}>
        {label}
      </label>
      {control}
      {error ? (
        <p id={idError} className="mt-1 text-[12px] text-ds-danger">
          {error}
        </p>
      ) : (
        ayuda && (
          <p id={idAyuda} className="mt-1 text-[12px] text-ds-text-secondary">
            {ayuda}
          </p>
        )
      )}
    </div>
  )
}

/** Mensaje de error general de un formulario o diálogo. */
export function Alerta({ children }: { children: ReactNode }) {
  return (
    <p
      role="alert"
      className="rounded-ds-control border border-ds-danger/20 bg-ds-danger-bg px-3 py-2.5 text-[13px] text-ds-danger"
    >
      {children}
    </p>
  )
}
