import type { ReactNode } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '../../lib/cn'

/** Estado con punto de 6 px: verde suave (activo) o rosa grisáceo (inactivo/suspendido). */
export function StatusBadge({ activo, children }: { activo: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 whitespace-nowrap rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none',
        activo
          ? 'border-ds-active/15 bg-ds-active-bg text-ds-active'
          : 'border-ds-inactive/15 bg-ds-inactive-bg text-ds-inactive',
      )}
    >
      <span aria-hidden className="size-1.5 rounded-full bg-current" />
      {children}
    </span>
  )
}

/**
 * Tarjeta de indicador: etiqueta, icono y valor real (o «—» si no se pudo obtener).
 * `destacada`: superficie marina; como máximo una por vista (el dato más importante).
 */
export function StatCard({
  etiqueta,
  valor,
  icono,
  nota,
  destacada = false,
}: {
  etiqueta: string
  valor: number | null
  icono: ReactNode
  nota?: string
  destacada?: boolean
}) {
  return (
    <div
      className={cn(
        'min-w-0 rounded-ds-card p-6',
        destacada ? 'apollo-destacada' : 'bg-ds-surface',
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <p
          className={cn(
            'text-[14px] font-medium',
            destacada ? 'text-strong-muted' : 'text-ds-text-secondary',
          )}
        >
          {etiqueta}
        </p>
        <span
          aria-hidden
          className={cn(
            'flex size-10 items-center justify-center rounded-full [&_svg]:size-[19px]',
            destacada ? 'bg-white/10 text-white' : 'bg-ds-accent-subtle text-ds-accent',
          )}
        >
          {icono}
        </span>
      </div>
      <p
        className={cn(
          'mt-3 text-[30px] font-semibold leading-tight tracking-[-0.02em] tabular-nums',
          destacada ? 'text-white' : 'text-ds-text',
        )}
      >
        {valor === null ? (
          <span
            className="inline-block h-[30px] w-12 animate-pulse rounded bg-ds-secondary align-middle"
            aria-label="Cargando"
          />
        ) : (
          valor.toLocaleString('es-PE')
        )}
      </p>
      {nota && (
        <p
          className={cn(
            'mt-1 text-[12px]',
            destacada ? 'text-strong-muted' : 'text-ds-text-secondary',
          )}
        >
          {nota}
        </p>
      )}
    </div>
  )
}

/** Avatar de iniciales (32–34 px), sin imágenes externas. */
const TONOS = [
  'bg-ds-accent-subtle text-ds-accent',
  'bg-ds-inactive-bg text-ds-inactive',
  'bg-ds-active-bg text-ds-active',
]
export function Avatar({ texto, semilla }: { texto: string; semilla: string }) {
  let h = 0
  for (const c of semilla) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return (
    <span
      aria-hidden
      className={cn(
        'flex size-[34px] shrink-0 items-center justify-center rounded-full text-[12px] font-semibold',
        TONOS[h % TONOS.length],
      )}
    >
      {texto}
    </span>
  )
}

/** Panel blanco del listado: título, contador, barra de filtros, tabla y pie. */
export function DataPanel({
  titulo,
  contador,
  toolbar,
  children,
  pie,
}: {
  titulo: string
  contador?: ReactNode
  toolbar?: ReactNode
  children: ReactNode
  pie?: ReactNode
}) {
  return (
    <section aria-label={titulo} className="min-w-0 overflow-hidden rounded-ds-card bg-ds-surface">
      <div className="flex flex-wrap items-center justify-between gap-2 px-6 pt-6">
        <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ds-text">{titulo}</h2>
        {contador && (
          <p className="text-[12px] text-ds-text-secondary" aria-live="polite">
            {contador}
          </p>
        )}
      </div>
      {toolbar && <div className="px-6 pb-5 pt-4">{toolbar}</div>}
      {children}
      {pie && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-ds-border px-6 py-3.5">
          {pie}
        </div>
      )}
    </section>
  )
}

/** Tabla a ancho completo con scroll horizontal localizado en pantallas pequeñas. */
export function DataTable({
  etiqueta,
  columnas,
  children,
  ocupada = false,
  estado,
}: {
  etiqueta: string
  columnas: { titulo: string; className?: string; oculto?: boolean }[]
  children?: ReactNode
  ocupada?: boolean
  /** Carga, vacío o sin resultados: se muestra fuera del scroll horizontal para que siempre sea visible. */
  estado?: ReactNode
}) {
  return (
    <>
      <div className="apollo-table-viewport mx-3 mb-3 w-[calc(100%-1.5rem)] overflow-x-auto">
        <table
          aria-label={etiqueta}
          aria-busy={ocupada || undefined}
          className="apollo-table w-full min-w-[860px] border-collapse text-left text-[13px]"
        >
          <thead>
            <tr>
              {columnas.map((c) => (
                <th
                  key={c.titulo}
                  scope="col"
                  className={cn(
                    'h-12 whitespace-nowrap px-5 text-[13px] font-medium text-ds-text-secondary',
                    c.className,
                  )}
                >
                  {c.oculto ? <span className="sr-only">{c.titulo}</span> : c.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className={cn('transition-opacity', ocupada && 'opacity-60')}>{children}</tbody>
        </table>
      </div>
      {estado && <div>{estado}</div>}
    </>
  )
}

/** Estado de carga, vacío o sin resultados del listado. */
export function EmptyState({
  icono,
  titulo,
  descripcion,
  accion,
}: {
  icono?: ReactNode
  titulo: string
  descripcion?: ReactNode
  accion?: ReactNode
}) {
  return (
    <div role="status" className="px-4 py-12">
      <div className="mx-auto flex max-w-[384px] flex-col items-center text-center">
        {icono && (
          <span
            aria-hidden
            className="mb-3 flex size-14 items-center justify-center rounded-[18px] bg-ds-accent-subtle text-ds-accent [&_svg]:size-6"
          >
            {icono}
          </span>
        )}
        <p className="text-[16px] font-semibold text-ds-text">{titulo}</p>
        {descripcion && <p className="mt-1 text-[13px] text-ds-text-secondary">{descripcion}</p>}
        {accion && <div className="mt-4">{accion}</div>}
      </div>
    </div>
  )
}

/** Paginación real del backend: anterior, páginas (con elipsis) y siguiente. */
export function Pagination({
  pagina,
  paginas,
  onPagina,
  deshabilitada,
}: {
  pagina: number
  paginas: number
  onPagina: (p: number) => void
  deshabilitada?: boolean
}) {
  if (paginas <= 1) return null
  const numeros: (number | '…')[] = []
  for (let p = 1; p <= paginas; p++) {
    if (p === 1 || p === paginas || Math.abs(p - pagina) <= 1) numeros.push(p)
    else if (numeros[numeros.length - 1] !== '…') numeros.push('…')
  }
  const base =
    'inline-flex size-9 items-center justify-center rounded-full text-[13px] transition-colors duration-150 disabled:opacity-40'
  return (
    <nav aria-label="Paginación" className="flex items-center gap-1">
      <button
        type="button"
        className={cn(base, 'text-ds-text-secondary hover:bg-ds-secondary')}
        aria-label="Página anterior"
        disabled={deshabilitada || pagina <= 1}
        onClick={() => onPagina(pagina - 1)}
      >
        <ChevronLeft aria-hidden className="size-4" />
      </button>
      {numeros.map((n, i) =>
        n === '…' ? (
          <span key={`e${i}`} className="px-1 text-[13px] text-ds-text-secondary">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            disabled={deshabilitada}
            aria-current={n === pagina ? 'page' : undefined}
            aria-label={`Página ${n}`}
            onClick={() => n !== pagina && onPagina(n)}
            className={cn(
              base,
              n === pagina
                ? 'bg-strong font-semibold text-strong-foreground'
                : 'text-ds-text hover:bg-ds-secondary',
            )}
          >
            {n}
          </button>
        ),
      )}
      <button
        type="button"
        className={cn(base, 'text-ds-text-secondary hover:bg-ds-secondary')}
        aria-label="Página siguiente"
        disabled={deshabilitada || pagina >= paginas}
        onClick={() => onPagina(pagina + 1)}
      >
        <ChevronRight aria-hidden className="size-4" />
      </button>
    </nav>
  )
}

/** Título de página (26 px/600), descripción y acción principal a la derecha. */
export function PageHeader({
  titulo,
  descripcion,
  accion,
}: {
  titulo: string
  descripcion: string
  accion?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.025em] text-ds-text">
          {titulo}
        </h1>
        <p className="mt-1 text-[14px] text-ds-text-secondary">{descripcion}</p>
      </div>
      {accion}
    </div>
  )
}
