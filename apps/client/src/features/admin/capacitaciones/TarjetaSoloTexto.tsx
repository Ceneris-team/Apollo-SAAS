import { FileText } from 'lucide-react'
import { cn } from '../../../shared/lib/cn'

export interface TarjetaSoloTextoProps {
  descripcion: string
  className?: string
}

/**
 * HU-34: diseño de tarjeta solo texto con la misma proporción 4:3 que las tarjetas con foto.
 */
export function TarjetaSoloTexto({ descripcion, className }: TarjetaSoloTextoProps) {
  return (
    <div
      role="region"
      aria-label="Tarjeta solo texto"
      className={cn(
        'flex size-full flex-col justify-between bg-gradient-to-br from-ds-surface-subtle via-ds-surface to-ds-accent/10 p-3 text-left',
        className,
      )}
    >
      <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-ds-accent">
        <FileText aria-hidden className="size-3.5 shrink-0" />
        <span>Solo texto</span>
      </div>
      <p className="line-clamp-3 break-words text-xs font-medium leading-snug text-ds-text">
        {descripcion}
      </p>
    </div>
  )
}
