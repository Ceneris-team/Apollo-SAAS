import { useSyncExternalStore } from 'react'
import { CalendarClock, CalendarX2 } from 'lucide-react'
import { cn } from '../../shared/lib/cn'
import { fechaCorta } from './misCapacitaciones'

const oyentes = new Set<() => void>()
let reloj: number | undefined
const ahoraEnSegundos = () => Math.floor(Date.now() / 1000)

function suscribir(avisar: () => void) {
  oyentes.add(avisar)
  if (reloj === undefined) {
    reloj = window.setInterval(() => oyentes.forEach((oyente) => oyente()), 1000)
  }
  return () => {
    oyentes.delete(avisar)
    if (!oyentes.size) {
      window.clearInterval(reloj)
      reloj = undefined
    }
  }
}

function textoRestante(restante: number) {
  const dias = Math.floor(restante / 86_400)
  const horas = Math.floor(restante / 3600) % 24
  const minutos = Math.floor(restante / 60) % 60
  const segundos = restante % 60
  if (dias) return `${dias} d ${horas} h ${minutos} min`
  if (horas) return `${horas} h ${minutos} min`
  return minutos ? `${minutos} min ${segundos} s` : `${segundos} s`
}

export function PlazoCurso({ fecha, destacado = false }: { fecha: string; destacado?: boolean }) {
  const ahora = useSyncExternalStore(suscribir, ahoraEnSegundos)
  // El plazo incluye todo el día en Perú (UTC-05:00), incluso en navegadores con otra zona.
  const vence = Date.parse(`${fecha}T23:59:59-05:00`) / 1000 + 1
  const restante = vence - ahora
  const vencido = restante <= 0
  const Icono = vencido ? CalendarX2 : CalendarClock

  if (!Number.isFinite(vence)) return null
  return (
    <span className="inline-flex items-start gap-1.5">
      <Icono
        aria-hidden
        className={cn('mt-0.5 size-4 shrink-0', vencido && !destacado && 'text-ds-danger')}
      />
      <span className="grid leading-snug">
        <span
          role={vencido ? undefined : 'timer'}
          className={cn(
            'font-semibold tabular-nums',
            !destacado &&
              (restante <= 86_400
                ? 'text-ds-danger'
                : restante <= 8 * 86_400
                  ? 'text-ds-warning'
                  : 'text-ds-text'),
          )}
        >
          {vencido ? 'Plazo vencido' : `Tiempo restante · ${textoRestante(restante)}`}
        </span>
        <time
          dateTime={fecha}
          className={cn(
            'text-xs font-normal',
            destacado ? 'text-strong-muted' : 'text-ds-text-secondary',
          )}
        >
          Fecha límite {fechaCorta(fecha)} · hora de Perú
        </time>
      </span>
    </span>
  )
}
