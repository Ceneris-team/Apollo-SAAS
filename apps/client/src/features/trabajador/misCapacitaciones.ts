import type {
  MiCapacitacionDto,
  MisCapacitacionesDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../shared/lib/sesion'

export async function cargarMisCapacitaciones(): Promise<MisCapacitacionesDto> {
  const r = await apiFetch('/api/mis-capacitaciones')
  const data = await r.json().catch(() => null)
  if (!r.ok) throw new Error(data?.message || 'No se pudieron cargar tus capacitaciones.')
  return data as MisCapacitacionesDto
}

/** CA2: texto humano del vencimiento. */
export function textoVencimiento(c: Pick<MiCapacitacionDto, 'diasRestantes' | 'estado'>) {
  const d = c.diasRestantes
  if (d === null) return null
  if (d < -1) return `Venció hace ${-d} días`
  if (d === -1) return 'Venció ayer'
  if (d === 0) return 'Vence hoy'
  if (d === 1) return 'Vence mañana'
  return `Vence en ${d} días`
}

/** "2026-12-04" → "4 dic" (sin desfase de zona horaria). */
export function fechaCorta(iso: string) {
  const [a, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(a, m - 1, d)))
}

export function duracion(min: number) {
  return min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`
}

export const nota = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1))
