import { useEffect, useState } from 'react'
import { BookOpen, Clock3 } from 'lucide-react'
import type { CapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Alerta } from '../../../shared/components/ui/Field'
import { apiFetch } from '../../../shared/lib/sesion'

type CapacitacionTrabajador = Pick<
  CapacitacionDto,
  'id' | 'titulo' | 'descripcion' | 'categoria' | 'duracionMinutos'
>

function esCapacitacion(valor: unknown): valor is CapacitacionTrabajador {
  if (typeof valor !== 'object' || valor === null) return false
  return (
    'id' in valor &&
    typeof valor.id === 'string' &&
    'titulo' in valor &&
    typeof valor.titulo === 'string' &&
    'descripcion' in valor &&
    typeof valor.descripcion === 'string' &&
    'categoria' in valor &&
    typeof valor.categoria === 'string' &&
    'duracionMinutos' in valor &&
    typeof valor.duracionMinutos === 'number'
  )
}

export function MisCapacitacionesPage() {
  const [capacitaciones, setCapacitaciones] = useState<CapacitacionTrabajador[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true

    async function cargar() {
      try {
        const respuesta = await apiFetch('/api/capacitaciones')
        const datos: unknown = await respuesta.json().catch(() => null)
        if (!respuesta.ok) throw new Error('No se pudieron cargar tus capacitaciones.')
        if (!Array.isArray(datos) || !datos.every(esCapacitacion)) {
          throw new Error('El servidor devolvió una respuesta inválida.')
        }
        if (vigente) setCapacitaciones(datos)
      } catch (e) {
        if (vigente)
          setError(e instanceof Error ? e.message : 'No se pudieron cargar tus capacitaciones.')
      } finally {
        if (vigente) setCargando(false)
      }
    }

    void cargar()
    return () => {
      vigente = false
    }
  }, [])

  return (
    <AdminLayout rol="TRABAJADOR" modulo="Mis capacitaciones">
      <div>
        <h1 className="text-2xl font-semibold text-ds-text">Mis capacitaciones</h1>
        <p className="mt-1 text-sm text-ds-text-secondary">
          Capacitaciones publicadas por tu empresa.
        </p>
      </div>
      {error && <Alerta>{error}</Alerta>}
      {cargando ? (
        <p role="status" className="text-sm text-ds-text-secondary">
          Cargando capacitaciones…
        </p>
      ) : capacitaciones.length ? (
        <section aria-label="Capacitaciones publicadas" className="grid gap-4 md:grid-cols-2">
          {capacitaciones.map((capacitacion) => (
            <article
              key={capacitacion.id}
              className="rounded-ds-card border border-ds-border bg-ds-surface p-5"
            >
              <div className="flex items-start gap-3">
                <BookOpen aria-hidden className="mt-1 size-5 shrink-0 text-ds-accent" />
                <div className="min-w-0">
                  <h2 className="font-semibold text-ds-text">{capacitacion.titulo}</h2>
                  <p className="mt-1 text-sm text-ds-text-secondary">{capacitacion.descripcion}</p>
                  <div className="mt-4 flex flex-wrap items-center gap-3 text-xs text-ds-text-secondary">
                    <span>{capacitacion.categoria}</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock3 aria-hidden className="size-3.5" />
                      {capacitacion.duracionMinutos} min
                    </span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </section>
      ) : (
        !error && (
          <p className="rounded-ds-card border border-ds-border bg-ds-surface p-5 text-sm text-ds-text-secondary">
            Aún no hay capacitaciones publicadas para tu empresa.
          </p>
        )
      )}
    </AdminLayout>
  )
}
