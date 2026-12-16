import { useEffect, useState } from 'react'
import type {
  CambioMatrizPuestosDto,
  MatrizPuestosDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { TituloPagina } from '../../../shared/components/layout/TituloPagina'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { apiFetch, obtenerUsuarioSesion } from '../../../shared/lib/sesion'

const endpoint = '/api/capacitaciones/matriz-puestos'
const mensaje = (error: unknown) =>
  error instanceof Error ? error.message : 'No se pudo comunicar con el servidor.'

async function comprobar(respuesta: Response) {
  if (respuesta.ok) return
  const cuerpo = await respuesta.json().catch(() => null)
  const detalle = Array.isArray(cuerpo?.message) ? cuerpo.message[0] : cuerpo?.message
  throw new Error(typeof detalle === 'string' ? detalle : 'No se pudo cargar o guardar la matriz.')
}

export function MatrizPuestosPage() {
  const permitido = obtenerUsuarioSesion()?.role === 'ADMINISTRADOR_EMPRESA'
  const [datos, setDatos] = useState<MatrizPuestosDto>()
  const [cambios, setCambios] = useState(new Map<string, CambioMatrizPuestosDto>())
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [exito, setExito] = useState(false)

  useEffect(() => {
    if (!permitido) return
    const abort = new AbortController()
    void (async () => {
      try {
        const respuesta = await apiFetch(endpoint, { signal: abort.signal })
        await comprobar(respuesta)
        const matriz: MatrizPuestosDto = await respuesta.json()
        if (!abort.signal.aborted) setDatos(matriz)
      } catch (error) {
        if (!abort.signal.aborted) setError(mensaje(error))
      }
    })()
    return () => abort.abort()
  }, [permitido])

  async function guardar() {
    if (!datos || !cambios.size || guardando) return
    setGuardando(true)
    setError('')
    setExito(false)
    try {
      const respuesta = await apiFetch(endpoint, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cambios: [...cambios.values()] }),
      })
      await comprobar(respuesta)
      setDatos({
        ...datos,
        puestos: datos.puestos.map((puesto) => ({
          ...puesto,
          obligatorias: datos.capacitaciones
            .filter(
              ({ id }) =>
                cambios.get(`${puesto.id}:${id}`)?.obligatoria ?? puesto.obligatorias.includes(id),
            )
            .map(({ id }) => id),
        })),
      })
      setCambios(new Map())
      setExito(true)
    } catch (error) {
      setError(mensaje(error))
    } finally {
      setGuardando(false)
    }
  }

  if (!permitido)
    return <Alerta>No tienes permiso para gestionar las asignaciones por puesto.</Alerta>

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Capacitaciones">
      <a
        className="text-sm font-semibold text-ds-active hover:underline"
        href="/admin/capacitaciones"
      >
        Volver a capacitaciones
      </a>
      <TituloPagina titulo="Capacitaciones obligatorias por puesto" />
      {error && <Alerta>{error}</Alerta>}
      {exito && <p role="status">Se guardaron las asignaciones.</p>}
      {!datos && !error && <p role="status">Cargando matriz…</p>}
      {datos && (!datos.puestos.length || !datos.capacitaciones.length) && (
        <p>
          {datos.capacitaciones.length
            ? 'No hay puestos disponibles.'
            : 'No hay capacitaciones publicadas.'}
        </p>
      )}
      {datos && datos.puestos.length > 0 && datos.capacitaciones.length > 0 && (
        <section className="grid gap-4">
          <div
            className="max-h-[60vh] overflow-auto rounded-ds-card border border-ds-border"
            tabIndex={0}
            role="region"
            aria-label="Matriz de asignaciones"
          >
            <table className="w-full border-separate border-spacing-0 text-sm">
              <thead className="sticky top-0 z-20 bg-ds-secondary">
                <tr>
                  <th scope="col" className="sticky left-0 z-10 bg-ds-secondary p-3 text-left">
                    Puesto
                  </th>
                  {datos.capacitaciones.map((curso) => (
                    <th key={curso.id} scope="col" className="min-w-36 p-3">
                      {curso.titulo}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datos.puestos.map((puesto) => (
                  <tr key={puesto.id}>
                    <th
                      scope="row"
                      className="sticky left-0 z-10 min-w-40 border-t border-ds-border bg-ds-surface p-3 text-left"
                    >
                      {puesto.nombre}
                      <small className="block font-normal text-ds-text-secondary">
                        {[
                          puesto.area,
                          !puesto.disponible && 'No disponible para nuevas asignaciones',
                        ]
                          .filter(Boolean)
                          .join(' · ')}
                      </small>
                    </th>
                    {datos.capacitaciones.map((curso) => {
                      const clave = `${puesto.id}:${curso.id}`
                      const inicial = puesto.obligatorias.includes(curso.id)
                      return (
                        <td key={curso.id} className="border-t border-ds-border p-3 text-center">
                          <input
                            type="checkbox"
                            className="size-5 cursor-pointer accent-ds-accent disabled:cursor-not-allowed"
                            aria-label={`${curso.titulo} para ${puesto.nombre}${puesto.area ? ` (${puesto.area})` : ''}`}
                            checked={cambios.get(clave)?.obligatoria ?? inicial}
                            disabled={guardando || (!puesto.disponible && !inicial)}
                            onChange={(evento) => {
                              const obligatoria = evento.currentTarget.checked
                              setExito(false)
                              setCambios((previos) => {
                                const siguientes = new Map(previos)
                                if (obligatoria === inicial) siguientes.delete(clave)
                                else
                                  siguientes.set(clave, {
                                    puestoId: puesto.id,
                                    capacitacionId: curso.id,
                                    obligatoria,
                                  })
                                return siguientes
                              })
                            }}
                          />
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="justify-self-end">
            <Button disabled={!cambios.size} cargando={guardando} onClick={() => void guardar()}>
              Guardar cambios
            </Button>
          </div>
        </section>
      )}
    </AdminLayout>
  )
}
