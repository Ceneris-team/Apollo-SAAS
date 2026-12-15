import { LoaderCircle } from 'lucide-react'
import { cn } from '../../lib/cn'

export function Esqueleto({ className }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'rounded-lg bg-[var(--curso-borde,var(--secondary-hover))] motion-safe:animate-pulse',
        className,
      )}
    />
  )
}

export function EstadoCarga({ mensaje }: { mensaje: string }) {
  return (
    <p role="status" className="flex items-center gap-2 text-sm font-medium">
      <LoaderCircle className="size-4 shrink-0 motion-safe:animate-spin" aria-hidden="true" />
      {mensaje}
    </p>
  )
}

export function CargaContenido({ mensaje, className }: { mensaje: string; className?: string }) {
  return (
    <section
      className={cn(
        'space-y-5 rounded-ds-card bg-[var(--curso-panel,var(--card))] p-5 text-[var(--curso-texto,var(--foreground))] sm:p-6',
        className,
      )}
    >
      <EstadoCarga mensaje={mensaje} />
      <div className="space-y-3" aria-hidden="true">
        <Esqueleto className="h-6 w-2/5" />
        <Esqueleto className="h-3 w-3/4" />
        <div className="grid grid-cols-2 gap-3 pt-2">
          <Esqueleto className="h-20" />
          <Esqueleto className="h-20" />
        </div>
      </div>
    </section>
  )
}

export function CargaPagina({ mensaje }: { mensaje: string }) {
  return (
    <main className="ds-app min-h-dvh bg-ds-bg px-4 py-8 sm:px-8 sm:py-12">
      <div className="mx-auto max-w-5xl space-y-5">
        <Esqueleto className="h-12 w-full" />
        <CargaContenido mensaje={mensaje} />
      </div>
    </main>
  )
}
