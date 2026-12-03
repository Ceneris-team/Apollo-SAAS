import { BookOpen } from 'lucide-react'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'

export function WorkerDashboard() {
  const usuario = obtenerUsuarioSesion()

  return (
    <AdminLayout rol="TRABAJADOR" modulo="Inicio">
      <section
        aria-labelledby="inicio-trabajador"
        className="rounded-ds-card border border-ds-border bg-ds-surface p-6 sm:p-8"
      >
        <div className="mb-5 grid size-11 place-items-center rounded-ds-control bg-ds-accent-subtle text-ds-accent">
          <BookOpen aria-hidden className="size-5" />
        </div>
        <p className="text-sm font-medium text-ds-accent">Espacio de trabajador</p>
        <h1
          id="inicio-trabajador"
          className="mt-1 text-2xl font-semibold tracking-tight text-ds-text"
        >
          Hola, {usuario?.username ?? 'bienvenido'}
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-ds-text-secondary">
          Este es tu inicio en Apollo. Aquí verás las opciones y actividades disponibles para tu
          rol.
        </p>
        {usuario?.empresa?.razonSocial && (
          <p className="mt-6 border-t border-ds-border pt-4 text-sm text-ds-text-secondary">
            Empresa: <span className="font-medium text-ds-text">{usuario.empresa.razonSocial}</span>
          </p>
        )}
        <a
          href="/trabajador/capacitaciones"
          className="mt-6 inline-flex items-center gap-2 rounded-ds-control bg-ds-accent px-4 py-2 text-sm font-medium text-white hover:opacity-90"
        >
          <BookOpen aria-hidden className="size-4" />
          Ver mis capacitaciones
        </a>
      </section>
    </AdminLayout>
  )
}
