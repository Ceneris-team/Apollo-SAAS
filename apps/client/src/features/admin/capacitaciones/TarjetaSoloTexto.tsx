import { FileText } from 'lucide-react'
import { cn } from '../../../shared/lib/cn'

export interface TarjetaSoloTextoProps {
  descripcion: string
  miniatura?: boolean
}

export function TarjetaSoloTexto({ descripcion, miniatura = false }: TarjetaSoloTextoProps) {
  return (
    <div
      role="region"
      aria-label="Tarjeta solo texto"
      className={cn(
        'flex min-w-0 flex-col gap-2 bg-gradient-to-br from-ds-surface-subtle via-ds-surface to-ds-accent/10 p-3 text-left',
        miniatura ? 'size-full justify-between' : 'rounded-ds-control',
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ds-accent">
        <FileText aria-hidden className="size-3.5 shrink-0" />
        <span>Solo texto</span>
      </div>
      <p
        className={cn(
          'wrap-anywhere text-xs font-medium leading-snug text-ds-text',
          miniatura && 'line-clamp-3',
        )}
      >
        {descripcion}
      </p>
    </div>
  )
}
