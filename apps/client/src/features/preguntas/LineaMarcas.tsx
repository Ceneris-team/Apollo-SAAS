import { cn } from '../../shared/lib/cn'
import { tiempoCorto } from './preguntas'

export interface MarcaLinea {
  clave: string
  segundo: number
  estado: 'actual' | 'otra' | 'respondida'
  etiqueta: string
}

/**
 * Línea de tiempo del fragmento con un punto por pregunta. Hacer clic en la barra
 * o en un punto lleva el video a ese momento.
 */
export function LineaMarcas({
  inicio,
  fin,
  actual,
  marcas,
  onBuscar,
}: {
  inicio: number
  fin: number
  actual: number | null
  marcas: MarcaLinea[]
  onBuscar?: (segundo: number) => void
}) {
  const largo = Math.max(fin - inicio, 0.001)
  const pos = (s: number) => `${Math.min(100, Math.max(0, ((s - inicio) / largo) * 100))}%`
  function clic(e: React.MouseEvent<HTMLDivElement>) {
    if (!onBuscar) return
    const r = e.currentTarget.getBoundingClientRect()
    onBuscar(inicio + ((e.clientX - r.left) / r.width) * largo)
  }
  return (
    <div className="select-none">
      <div className={cn('relative h-7', onBuscar && 'cursor-pointer')} onClick={clic}>
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ds-secondary" />
        {actual !== null && (
          <div
            className="absolute left-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-ds-accent/35"
            style={{ width: pos(actual) }}
          />
        )}
        {marcas.map((m) => (
          <button
            key={m.clave}
            type="button"
            title={`${m.etiqueta} · ${tiempoCorto(m.segundo)}`}
            aria-label={`${m.etiqueta}, en ${tiempoCorto(m.segundo)}`}
            onClick={(e) => {
              e.stopPropagation()
              onBuscar?.(m.segundo)
            }}
            className={cn(
              'absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-ds-surface transition-transform hover:scale-125 focus-visible:outline-2 focus-visible:outline-ds-accent',
              m.estado === 'actual'
                ? 'z-[2] size-4 bg-ds-accent shadow'
                : m.estado === 'respondida'
                  ? 'size-3 bg-ds-active'
                  : 'size-3 bg-ds-text-secondary',
            )}
            style={{ left: pos(m.segundo) }}
          />
        ))}
        {actual !== null && (
          <span
            aria-hidden
            className="pointer-events-none absolute top-0 h-full w-0.5 -translate-x-1/2 bg-ds-text"
            style={{ left: pos(actual) }}
          />
        )}
      </div>
      <div className="flex justify-between text-[11px] tabular-nums text-ds-text-secondary">
        <span>{tiempoCorto(inicio)}</span>
        <span>{tiempoCorto(fin)}</span>
      </div>
    </div>
  )
}
