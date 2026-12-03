import type { RecursoLimite } from '@apollo/shared/src/dtos/limites.dto'
import { cn } from '../../lib/cn'
import {
  formatoValor,
  NOMBRE_CORTO,
  NOMBRE_RECURSO,
  nivelUso,
  porcentajeUso,
  type NivelUso,
} from '../../lib/usoLimite'

/** HU-03: barras de uso de un límite (verde < 80 %, ámbar desde 80 %, rojo al 100 %). */

const COLOR_BARRA: Record<NivelUso, string> = {
  normal: 'bg-ds-active',
  cercano: 'bg-amber-500',
  alcanzado: 'bg-ds-danger',
}

const COLOR_TEXTO: Record<NivelUso, string> = {
  normal: 'text-ds-text-secondary',
  cercano: 'text-amber-700 dark:text-amber-400',
  alcanzado: 'text-ds-danger',
}

/** Porcentaje entero, sin redondear hacia arriba a 100 % lo que aún no llega. */
const textoPorcentaje = (p: number) => `${Math.floor(p).toLocaleString('es-PE')} %`

function Barra({ porcentaje, className }: { porcentaje: number; className?: string }) {
  const nivel = nivelUso(porcentaje)
  return (
    <span
      aria-hidden
      className={cn('block h-1.5 overflow-hidden rounded-full bg-ds-secondary', className)}
    >
      <span
        className={cn('block h-full rounded-full transition-[width]', COLOR_BARRA[nivel])}
        style={{ width: `${Math.min(100, porcentaje)}%` }}
      />
    </span>
  )
}

/** Barra completa con etiqueta y «uso de límite» (modal de límites). */
export function BarraUso({
  recurso,
  uso,
  limite,
  etiqueta,
}: {
  recurso: RecursoLimite
  uso: number
  limite: number
  etiqueta?: string
}) {
  const porcentaje = porcentajeUso(uso, limite)
  const nivel = nivelUso(porcentaje)
  const detalle = `${formatoValor(recurso, uso)} de ${formatoValor(recurso, limite)}`
  return (
    <div
      role="meter"
      aria-label={etiqueta ?? NOMBRE_RECURSO[recurso]}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.min(100, Math.round(porcentaje))}
      aria-valuetext={`${detalle} (${textoPorcentaje(porcentaje)})`}
    >
      <div className="mb-1 flex items-baseline justify-between gap-2 text-[12px]">
        <span className="text-ds-text-secondary">{detalle}</span>
        <span className={cn('font-medium tabular-nums', COLOR_TEXTO[nivel])}>
          {textoPorcentaje(porcentaje)}
        </span>
      </div>
      <Barra porcentaje={porcentaje} />
    </div>
  )
}

/** Versión compacta para una celda de tabla: etiqueta corta, barra y porcentaje. */
export function BarraUsoCompacta({
  recurso,
  uso,
  limite,
}: {
  recurso: RecursoLimite
  uso: number
  limite: number
}) {
  const porcentaje = porcentajeUso(uso, limite)
  const nivel = nivelUso(porcentaje)
  const detalle = `${NOMBRE_RECURSO[recurso]}: ${formatoValor(recurso, uso)} de ${formatoValor(recurso, limite)}`
  return (
    <div className="flex items-center gap-2 text-[11px]" title={detalle}>
      <span className="w-[52px] shrink-0 text-ds-text-secondary">{NOMBRE_CORTO[recurso]}</span>
      <Barra porcentaje={porcentaje} className="w-16 shrink-0" />
      <span className={cn('w-9 shrink-0 text-right tabular-nums', COLOR_TEXTO[nivel])}>
        {textoPorcentaje(porcentaje)}
      </span>
      <span className="sr-only">{detalle}</span>
    </div>
  )
}
