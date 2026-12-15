import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, CheckCircle2, Clock3, FileText, Plus } from 'lucide-react'
import type { CapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import {
  EstadoCapacitacionBadge,
  Mosaico,
  StatCard,
} from '../../../shared/components/ui/DataDisplay'
import { TituloPagina } from '../../../shared/components/layout/TituloPagina'
import { obtenerUsuarioSesion, apiFetch } from '../../../shared/lib/sesion'

export const AdminDashboard = () => {
  const sesion = obtenerUsuarioSesion()
  const rol = sesion?.role
  const permitido = rol === 'ADMINISTRADOR_EMPRESA' || rol === 'SUPERVISOR'
  const ruta = rol === 'SUPERVISOR' ? '/supervisor/capacitaciones' : '/admin/capacitaciones'
  const [items, setItems] = useState<CapacitacionDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!permitido) return
    let vigente = true
    apiFetch('/api/capacitaciones')
      .then(async (respuesta) => {
        if (!respuesta.ok) throw new Error('No se pudieron cargar las capacitaciones.')
        return respuesta.json() as Promise<CapacitacionDto[]>
      })
      .then((data) => {
        if (vigente) setItems(data)
      })
      .catch(() => {
        if (vigente) setError('No se pudo cargar el resumen. Inténtalo nuevamente más tarde.')
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [permitido])

  if (rol !== 'ADMINISTRADOR_EMPRESA' && rol !== 'SUPERVISOR')
    return (
      <main className="ds-app min-h-screen p-8">
        <Alerta>Accede desde el módulo que corresponde a tu rol.</Alerta>
        <a href={rol === 'SUPERADMIN' ? '/superadmin/empresas' : '/login'}>Ir al inicio</a>
      </main>
    )

  const enRevision = items.filter((item) => item.estado === 'IN_REVIEW')
  const publicadas = items.filter((item) => item.estado === 'PUBLISHED')
  const borradores = items.filter((item) => item.estado === 'DRAFT')
  const resumen = [
    { etiqueta: 'Capacitaciones', valor: items.length, icono: BookOpen },
    { etiqueta: 'En revisión', valor: enRevision.length, icono: Clock3 },
    { etiqueta: 'Publicadas', valor: publicadas.length, icono: CheckCircle2 },
    { etiqueta: 'Borradores', valor: borradores.length, icono: FileText },
  ]
  const recientes = [...items].sort((a, b) => b.creadoEn.localeCompare(a.creadoEn)).slice(0, 5)

  return (
    <AdminLayout rol={rol} modulo="Inicio">
      <TituloPagina titulo="Inicio" />
      <div className="flex flex-wrap items-center justify-between gap-4">
        <p className="text-[14px] text-ds-text-secondary">
          Resumen de formación de {sesion?.empresa?.razonSocial ?? 'tu organización'}
        </p>
        <Button asChild>
          <a href={ruta}>
            <Plus aria-hidden />
            Gestionar capacitaciones
          </a>
        </Button>
      </div>
      {error && <Alerta>{error}</Alerta>}
      <section
        aria-label="Indicadores de formación"
        className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4"
      >
        {resumen.map(({ etiqueta, valor, icono: Icono }, i) => (
          <StatCard
            key={etiqueta}
            destacada={i === 0}
            etiqueta={etiqueta}
            valor={cargando ? null : valor}
            icono={<Icono />}
          />
        ))}
      </section>
      <div className="grid gap-5 xl:grid-cols-2">
        <section
          className="overflow-hidden rounded-ds-card bg-ds-surface p-6 text-ds-text"
          aria-label="Pendientes de revisión"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="text-[17px] font-semibold tracking-[-0.01em]">
                Pendientes de revisión
              </h2>
              <p className="mt-1 text-sm text-ds-text-secondary">
                Contenido que espera una decisión
              </p>
            </div>
            <span className="rounded-full bg-ds-accent-subtle px-3 py-1 text-xs font-semibold text-ds-accent">
              {cargando ? '…' : `${enRevision.length} capacitaciones`}
            </span>
          </div>
          <div className="mt-5 divide-y divide-ds-border">
            {enRevision.slice(0, 3).map((item) => (
              <div key={item.id} className="flex items-center gap-3 py-3">
                <FileText aria-hidden className="size-5 shrink-0 text-ds-accent" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-medium">{item.titulo}</span>
                  {item.creadoPor && (
                    <span className="block truncate text-xs text-ds-text-secondary">
                      {item.creadoPor.nombres} {item.creadoPor.apellidos}
                      {item.creadoPor.rol === 'SUPERVISOR' && ' · supervisor'}
                    </span>
                  )}
                </span>
                <a
                  className="shrink-0 rounded-full bg-ds-secondary px-3 py-1.5 text-xs font-semibold text-ds-text hover:bg-ds-secondary-hover"
                  href={`${ruta}/${item.id}/revision`}
                  aria-label={`Revisar ${item.titulo}`}
                >
                  Revisar <span aria-hidden>→</span>
                </a>
              </div>
            ))}
            {enRevision.length > 3 && (
              <a
                className="block pt-3 text-sm font-medium text-ds-accent hover:underline"
                href={`${ruta}?estado=IN_REVIEW`}
              >
                Ver las {enRevision.length} en revisión
              </a>
            )}
            {!cargando && !enRevision.length && (
              <p className="py-7 text-sm text-ds-text-secondary">
                No hay capacitaciones en revisión.
              </p>
            )}
            {cargando && (
              <p role="status" className="py-7 text-sm text-ds-text-secondary">
                Cargando pendientes…
              </p>
            )}
          </div>
        </section>
        <section className="rounded-ds-card bg-ds-surface p-6" aria-label="Distribución por estado">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em] text-ds-text">
            Estado de la formación
          </h2>
          <p className="mt-1 text-sm text-ds-text-secondary">
            Distribución de las capacitaciones registradas
          </p>
          <div className="mt-7 space-y-5">
            {[
              { etiqueta: 'Publicadas', cantidad: publicadas.length },
              { etiqueta: 'En revisión', cantidad: enRevision.length },
              { etiqueta: 'Borradores', cantidad: borradores.length },
            ].map(({ etiqueta, cantidad }) => (
              <div key={etiqueta}>
                <div className="mb-2 flex justify-between text-sm">
                  <span>{etiqueta}</span>
                  <strong>{cargando ? '—' : cantidad}</strong>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-ds-secondary-hover">
                  <div
                    className="h-full rounded-full bg-strong"
                    style={{
                      width:
                        !cargando && items.length
                          ? `${Math.round((cantidad / items.length) * 100)}%`
                          : '0%',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
      <section
        className="overflow-hidden rounded-ds-card bg-ds-surface"
        aria-label="Capacitaciones recientes"
      >
        <div className="flex items-center justify-between gap-3 p-5">
          <h2 className="text-[17px] font-semibold tracking-[-0.01em]">Capacitaciones recientes</h2>
          <a
            href={ruta}
            className="inline-flex items-center gap-1 text-sm font-semibold text-ds-accent hover:underline"
          >
            Ver todas <ArrowRight aria-hidden className="size-4" />
          </a>
        </div>
        {cargando ? (
          <p role="status" className="px-5 pb-7 text-sm text-ds-text-secondary">
            Cargando capacitaciones…
          </p>
        ) : !recientes.length ? (
          <p className="px-5 pb-7 text-sm text-ds-text-secondary">
            Aún no hay capacitaciones. Crea la primera desde el módulo de formación.
          </p>
        ) : (
          <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto">
            <table className="apollo-table w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr>
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    Capacitación
                  </th>
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    Categoría
                  </th>
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    Estado
                  </th>
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    Duración
                  </th>
                </tr>
              </thead>
              <tbody>
                {recientes.map((item) => (
                  <tr key={item.id}>
                    <td className="px-4 py-3">
                      <span className="flex items-center gap-3.5">
                        <Mosaico>
                          <FileText />
                        </Mosaico>
                        <span className="font-semibold">{item.titulo}</span>
                      </span>
                    </td>
                    <td className="px-4 py-3">{item.categoria}</td>
                    <td className="px-4 py-3">
                      <EstadoCapacitacionBadge estado={item.estado} />
                    </td>
                    <td className="px-4 py-3">{item.duracionMinutos} min</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </AdminLayout>
  )
}
