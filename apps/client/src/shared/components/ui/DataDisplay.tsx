import type { ReactNode } from 'react'
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock3 } from 'lucide-react'
import { cn } from '../../lib/cn'
import { TituloPagina, type Miga } from '../layout/TituloPagina'

/** Estado en pastilla (prototipo): verde con ícono si está activo, gris si no. */
export function StatusBadge({ activo, children }: { activo: boolean; children: ReactNode }) {
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold',
        activo ? 'bg-ds-active-bg text-ds-active' : 'bg-ds-inactive-bg text-ds-inactive',
      )}
    >
      {activo && <CheckCircle2 aria-hidden className="size-3.5" />}
      {children}
    </span>
  )
}

export type TonoPastilla = 'exito' | 'aviso' | 'peligro' | 'primario' | 'neutro' | 'marino'

const TONOS_PASTILLA: Record<TonoPastilla, string> = {
  exito: 'bg-ds-active-bg text-ds-active',
  aviso: 'bg-ds-warning-bg text-ds-warning',
  peligro: 'bg-ds-danger-bg text-ds-danger',
  primario: 'bg-ds-accent-subtle text-ds-accent',
  neutro: 'bg-ds-secondary-hover text-ds-text-secondary',
  marino: 'bg-strong text-strong-foreground',
}

/** Pastilla de estado del prototipo (28 px): color de estado siempre con texto y, si aplica, ícono. */
export function Pastilla({
  tono = 'neutro',
  icono,
  children,
  className,
}: {
  tono?: TonoPastilla
  icono?: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <span
      className={cn(
        'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[12px] font-semibold [&_svg]:size-3.5',
        TONOS_PASTILLA[tono],
        className,
      )}
    >
      {icono}
      {children}
    </span>
  )
}

export type EstadoCapacitacion = 'DRAFT' | 'IN_REVIEW' | 'OBSERVED' | 'APPROVED' | 'PUBLISHED'

export const ESTADO_CAPACITACION: Record<
  EstadoCapacitacion,
  { etiqueta: string; tono: TonoPastilla; icono?: ReactNode }
> = {
  DRAFT: { etiqueta: 'Borrador', tono: 'neutro' },
  IN_REVIEW: { etiqueta: 'En revisión', tono: 'aviso', icono: <Clock3 aria-hidden /> },
  OBSERVED: {
    etiqueta: 'Borrador · con observaciones',
    tono: 'peligro',
    icono: <AlertTriangle aria-hidden />,
  },
  APPROVED: { etiqueta: 'Aprobada', tono: 'primario', icono: <CheckCircle2 aria-hidden /> },
  PUBLISHED: { etiqueta: 'Publicada', tono: 'exito', icono: <CheckCircle2 aria-hidden /> },
}

/** Estado de una capacitación (HU-17) con su color y su ícono. */
export function EstadoCapacitacionBadge({ estado }: { estado: EstadoCapacitacion }) {
  const e = ESTADO_CAPACITACION[estado]
  return (
    <Pastilla tono={e.tono} icono={e.icono}>
      {e.etiqueta}
    </Pastilla>
  )
}

/** Filtro en pastillas (el activo en marino), con contador opcional. */
export function FiltroPastillas<T extends string>({
  etiqueta,
  opciones,
  valor,
  onCambiar,
}: {
  etiqueta: string
  opciones: { valor: T; etiqueta: string; cantidad?: number }[]
  valor: T
  onCambiar: (v: T) => void
}) {
  return (
    <div role="group" aria-label={etiqueta} className="flex flex-wrap gap-2">
      {opciones.map((o) => (
        <button
          key={o.valor}
          type="button"
          aria-pressed={valor === o.valor}
          onClick={() => onCambiar(o.valor)}
          className={cn(
            'inline-flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-medium transition-colors',
            valor === o.valor
              ? 'bg-strong text-strong-foreground'
              : 'bg-ds-surface text-ds-text hover:bg-ds-secondary',
          )}
        >
          {o.etiqueta}
          {o.cantidad !== undefined && (
            <span
              className={cn(
                'tabular-nums',
                valor === o.valor ? 'text-strong-muted' : 'text-ds-text-secondary',
              )}
            >
              {o.cantidad}
            </span>
          )}
        </button>
      ))}
    </div>
  )
}

/** Mosaico cuadrado con ícono (tipos de contenido, filas de tabla). */
export function Mosaico({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        'grid size-11 shrink-0 place-items-center rounded-ds-control bg-ds-accent-subtle text-ds-accent [&_svg]:size-[18px]',
        className,
      )}
    >
      {children}
    </span>
  )
}

/**
 * Fondo y color del icono de un indicador. `marca` sigue el tema de la empresa;
 * los estados usan su propio par fijo (DEF-35): un icono verde sobre el tinte de
 * una marca verde quedaba casi invisible.
 */
const TONOS_ICONO = {
  marca: 'bg-ds-accent-subtle text-ds-accent',
  exito: 'bg-ds-active-bg text-ds-active',
  inactivo: 'bg-ds-inactive-bg text-ds-inactive',
} as const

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
  tono = 'marca',
}: {
  etiqueta: string
  valor: number | string | null
  icono: ReactNode
  nota?: string
  destacada?: boolean
  tono?: keyof typeof TONOS_ICONO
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
            destacada ? 'bg-white/10 text-white' : TONOS_ICONO[tono],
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
      <div
        tabIndex={0}
        role="region"
        aria-label={etiqueta}
        className="apollo-table-viewport mx-3 mb-3 w-[calc(100%-1.5rem)] overflow-x-auto rounded-ds-control focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ds-accent"
      >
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

/**
 * Cabecera de página v2 (prototipo): el título va a la barra superior del layout y aquí
 * queda la descripción a la izquierda y la acción principal a la derecha.
 */
export function PageHeader({
  titulo,
  descripcion,
  accion,
  migas,
}: {
  titulo: string
  descripcion: string
  accion?: ReactNode
  migas?: Miga[]
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <TituloPagina titulo={titulo} migas={migas} />
      <p className="min-w-0 max-w-2xl text-[14px] text-ds-text-secondary">{descripcion}</p>
      {accion && <div className="flex flex-wrap items-center gap-2.5">{accion}</div>}
    </div>
  )
}
