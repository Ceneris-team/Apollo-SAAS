import type { MisCapacitacionesDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../shared/lib/sesion'

export const rutaCursoTrabajador = (cursoId: string) => `/trabajador/capacitaciones/${cursoId}`

export async function cargarMisCapacitaciones(): Promise<MisCapacitacionesDto> {
  const r = await apiFetch('/api/mis-capacitaciones', { cache: 'no-store' })
  const data = await r.json().catch(() => null)
  if (!r.ok) throw new Error(data?.message || 'No se pudieron cargar tus capacitaciones.')
  return data as MisCapacitacionesDto
}

/**
 * DEF-21: un instante (p. ej. la fecha de aprobación) se muestra en el día de
 * Lima. Cortar el ISO en UTC adelanta un día lo aprobado después de las 19:00.
 */
export function fechaCortaEnLima(iso: string) {
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'short',
    timeZone: 'America/Lima',
  }).format(new Date(iso))
}

/** "2026-12-04" → "4 dic 2026": los vencimientos (HU-77) pueden ser de otro año. */
export function fechaConAnio(iso: string) {
  return new Intl.DateTimeFormat('es-PE', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${iso}T00:00:00Z`))
}

/** "2026-12-04" → "4 dic" (sin desfase de zona horaria). Solo para fechas sin hora. */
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
