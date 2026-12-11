import { ArrowUpRight } from 'lucide-react'

/**
 * v2 (prototipo): marca de la interfaz. Cuadro marino con la flecha y el nombre «Apollo».
 * `nombreClassName` permite ocultar el nombre en la barra plegada o en tableta.
 */
export function MarcaApollo({
  conNombre = true,
  nombreClassName = '',
  claro = false,
}: {
  conNombre?: boolean
  nombreClassName?: string
  /** Sobre fondo marino (login): cuadro translúcido. */
  claro?: boolean
}) {
  return (
    <span className="flex items-center gap-2.5">
      <span
        aria-hidden
        className={
          'grid size-9 shrink-0 place-items-center rounded-[11px] text-white ' +
          (claro ? 'bg-white/10' : 'apollo-destacada')
        }
      >
        <ArrowUpRight className="size-[18px]" strokeWidth={2.4} />
      </span>
      {conNombre && (
        <span
          className={
            'text-[20px] font-bold tracking-[-0.03em] ' +
            (claro ? 'text-white ' : 'text-ds-text ') +
            nombreClassName
          }
        >
          Apollo
        </span>
      )}
    </span>
  )
}
