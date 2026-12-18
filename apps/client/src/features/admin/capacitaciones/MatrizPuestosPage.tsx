import { useEffect, useRef, useState } from 'react'
import { ArrowLeft, ArrowLeftRight, CalendarDays } from 'lucide-react'
import type {
  CambioMatrizPuestosDto,
  MatrizPuestosDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { TituloPagina } from '../../../shared/components/layout/TituloPagina'
import { Button } from '../../../shared/components/ui/Button'
import { Modal } from '../../../shared/components/ui/Modal'
import { Alerta } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { apiFetch, obtenerUsuarioSesion } from '../../../shared/lib/sesion'

const endpoint = '/api/capacitaciones/matriz-puestos'
const normalizar = (texto: string) =>
  texto
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase()
    .trim()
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
  const [busqueda, setBusqueda] = useState('')
  const [hayDesbordamiento, setHayDesbordamiento] = useState(false)
  const [plazo, setPlazo] = useState<{
    puestoId: string
    capacitacionId: string
    fechaOriginal: string | null
  } | null>(null)
  const [fecha, setFecha] = useState('')
  const contenedor = useRef<HTMLDivElement>(null)
  const filtro = normalizar(busqueda)
  const cursosVisibles =
    datos?.capacitaciones.filter(({ titulo }) => normalizar(titulo).includes(filtro)) ?? []
  const columnasVisibles = cursosVisibles.length
  const hayPuestos = Boolean(datos?.puestos.length)
  const mostrarBuscador = (datos?.capacitaciones.length ?? 0) >= 10
  const mostrarAviso = columnasVisibles > 0 && hayDesbordamiento
  const estadoGuardado = exito
    ? 'Se guardaron las asignaciones.'
    : cambios.size === 1
      ? '1 cambio pendiente'
      : cambios.size > 1
        ? `${cambios.size} cambios pendientes`
        : ''

  const hoy = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Lima' }).format(new Date())
  const fechaPasada = !!fecha && fecha < hoy && fecha !== plazo?.fechaOriginal

  function configurarPlazo(puesto: MatrizPuestosDto['puestos'][number], capacitacionId: string) {
    const original = puesto.fechasLimite?.[capacitacionId] ?? null
    const cambio = cambios.get(`${puesto.id}:${capacitacionId}`)
    setFecha((cambio?.fechaLimite !== undefined ? cambio.fechaLimite : original) ?? '')
    setPlazo({ puestoId: puesto.id, capacitacionId, fechaOriginal: original })
  }

  function cambiarAsignacion(
    puestoId: string,
    capacitacionId: string,
    obligatoria: boolean,
    fechaLimite?: string | null,
  ) {
    const puesto = datos?.puestos.find((p) => p.id === puestoId)
    const inicial = puesto?.obligatorias.includes(capacitacionId) ?? false
    const fechaInicial = puesto?.fechasLimite?.[capacitacionId] ?? null
    const clave = `${puestoId}:${capacitacionId}`
    setExito(false)
    setCambios((previos) => {
      const siguientes = new Map(previos)
      if (obligatoria === inicial && (!obligatoria || fechaLimite === fechaInicial))
        siguientes.delete(clave)
      else
        siguientes.set(clave, {
          puestoId,
          capacitacionId,
          obligatoria,
          ...(obligatoria && { fechaLimite: fechaLimite ?? null }),
        })
      return siguientes
    })
  }

  useEffect(() => {
    const region = contenedor.current
    if (!region || !columnasVisibles || !hayPuestos) return
    const medir = () => setHayDesbordamiento(region.scrollWidth > region.clientWidth)
    medir()
    const observador = new ResizeObserver(medir)
    observador.observe(region)
    return () => observador.disconnect()
  }, [columnasVisibles, hayPuestos])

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
        puestos: datos.puestos.map((puesto) => {
          const obligatorias = datos.capacitaciones
            .filter(
              ({ id }) =>
                cambios.get(`${puesto.id}:${id}`)?.obligatoria ?? puesto.obligatorias.includes(id),
            )
            .map(({ id }) => id)
          return {
            ...puesto,
            obligatorias,
            fechasLimite: Object.fromEntries(
              obligatorias.map((id) => {
                const cambio = cambios.get(`${puesto.id}:${id}`)
                return [
                  id,
                  cambio?.fechaLimite !== undefined
                    ? cambio.fechaLimite
                    : (puesto.fechasLimite?.[id] ?? null),
                ]
              }),
            ),
          }
        }),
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
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button asChild variante="ghost">
          <a href="/admin/capacitaciones">
            <ArrowLeft aria-hidden />
            Volver a capacitaciones
          </a>
        </Button>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-2 sm:gap-3">
          <p
            role="status"
            className={estadoGuardado ? 'text-sm text-ds-text-secondary' : 'sr-only'}
          >
            {estadoGuardado}
          </p>
          {cambios.size > 0 && (
            <Button cargando={guardando} onClick={() => void guardar()}>
              Guardar cambios
            </Button>
          )}
        </div>
      </div>
      <TituloPagina titulo="Matriz de asignaciones por puesto" />
      {error && <Alerta>{error}</Alerta>}
      {!datos && !error && <p role="status">Cargando matriz…</p>}
      {datos && (!datos.puestos.length || !datos.capacitaciones.length) && (
        <p>
          {datos.capacitaciones.length
            ? 'No hay puestos disponibles.'
            : 'No hay capacitaciones publicadas.'}
        </p>
      )}
      {datos && datos.puestos.length > 0 && datos.capacitaciones.length > 0 && (
        <section className="min-w-0 rounded-ds-card bg-ds-surface">
          {(mostrarBuscador || mostrarAviso) && (
            <div className="flex flex-wrap items-center justify-end gap-3 px-4 py-4 sm:px-5">
              {mostrarBuscador && (
                <input
                  type="search"
                  aria-label="Buscar capacitación"
                  placeholder="Buscar capacitación"
                  className={`${claseControl} sm:max-w-64`}
                  value={busqueda}
                  onChange={(evento) => setBusqueda(evento.currentTarget.value)}
                />
              )}
              {mostrarAviso && (
                <p className="flex w-full items-center gap-2 text-sm text-ds-text-secondary">
                  <ArrowLeftRight aria-hidden className="size-4" />
                  Desplaza la tabla para ver más capacitaciones.
                </p>
              )}
            </div>
          )}
          <div
            ref={contenedor}
            hidden={!columnasVisibles}
            className={`max-h-[min(55vh,36rem)] max-w-full overflow-auto [scrollbar-color:var(--input)_transparent] ${mostrarBuscador || mostrarAviso ? 'rounded-b-ds-card' : 'rounded-ds-card'}`}
            tabIndex={0}
            role="region"
            aria-label="Matriz de asignaciones"
          >
            <table
              className="w-full table-fixed border-separate border-spacing-0 text-sm"
              style={{ minWidth: `${13 + columnasVisibles * 11}rem` }}
            >
              <colgroup>
                <col className="w-40 sm:w-52" />
                {cursosVisibles.map(({ id }) => (
                  <col key={id} />
                ))}
              </colgroup>
              <thead className="sticky top-0 z-20 bg-ds-secondary text-ds-text">
                <tr>
                  <th
                    scope="col"
                    className="sticky left-0 z-10 border-r border-ds-border bg-ds-secondary px-4 py-3 text-left"
                  >
                    Puesto
                  </th>
                  {cursosVisibles.map((curso) => (
                    <th key={curso.id} scope="col" className="p-3" title={curso.titulo}>
                      <span className="line-clamp-2 wrap-anywhere">{curso.titulo}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datos.puestos.map((puesto) => (
                  <tr key={puesto.id} className="group">
                    <th
                      scope="row"
                      className="sticky left-0 z-10 wrap-anywhere border-r border-t border-ds-border bg-ds-surface px-4 py-3 text-left text-ds-text group-hover:bg-ds-secondary"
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
                    {cursosVisibles.map((curso) => {
                      const clave = `${puesto.id}:${curso.id}`
                      const inicial = puesto.obligatorias.includes(curso.id)
                      const cambio = cambios.get(clave)
                      const asignada = cambio?.obligatoria ?? inicial
                      const fechaAsignada =
                        cambio?.fechaLimite !== undefined
                          ? cambio.fechaLimite
                          : puesto.fechasLimite?.[curso.id]
                      return (
                        <td
                          key={curso.id}
                          className="border-t border-ds-border p-3 text-center group-hover:bg-ds-secondary"
                        >
                          <input
                            type="checkbox"
                            className="size-5 cursor-pointer align-middle accent-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed"
                            aria-label={`${curso.titulo} para ${puesto.nombre}${puesto.area ? ` (${puesto.area})` : ''}`}
                            checked={asignada}
                            disabled={guardando || (!puesto.disponible && !inicial)}
                            onChange={(evento) => {
                              if (evento.currentTarget.checked) configurarPlazo(puesto, curso.id)
                              else cambiarAsignacion(puesto.id, curso.id, false)
                            }}
                          />
                          {asignada && (
                            <button
                              type="button"
                              disabled={guardando}
                              onClick={() => configurarPlazo(puesto, curso.id)}
                              aria-label={`Editar fecha límite de ${curso.titulo} para ${puesto.nombre}`}
                              className="mx-auto mt-2 flex items-center justify-center gap-1 text-xs font-medium text-ds-accent hover:underline"
                            >
                              <CalendarDays aria-hidden className="size-3.5 shrink-0" />
                              {fechaAsignada
                                ? fechaAsignada.split('-').reverse().join('/')
                                : 'Sin fecha propia'}
                            </button>
                          )}
                        </td>
                      )
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {!columnasVisibles && (
            <p role="status" className="px-4 py-6 text-sm text-ds-text-secondary sm:px-5">
              No hay capacitaciones que coincidan con la búsqueda.
            </p>
          )}
        </section>
      )}
      <Modal
        abierto={!!plazo}
        onCerrar={() => setPlazo(null)}
        titulo="Configurar fecha límite"
        ancho={440}
        subtitulo={
          plazo &&
          `${datos?.capacitaciones.find((c) => c.id === plazo.capacitacionId)?.titulo} · ${datos?.puestos.find((p) => p.id === plazo.puestoId)?.nombre}`
        }
        footer={
          <>
            <Button variante="secondary" bloque onClick={() => setPlazo(null)}>
              Cancelar
            </Button>
            <Button
              bloque
              disabled={fechaPasada}
              onClick={() => {
                if (!plazo) return
                cambiarAsignacion(plazo.puestoId, plazo.capacitacionId, true, fecha || null)
                setPlazo(null)
              }}
            >
              {fecha ? 'Aplicar fecha' : 'Aplicar sin fecha'}
            </Button>
          </>
        }
      >
        <div className="grid gap-3">
          <p className="text-sm text-ds-text-secondary">
            ¿Deseas establecer un plazo para este puesto? Es opcional. Si no asignas una fecha
            propia, se aplica la fecha general del curso cuando exista.
          </p>
          <label className="grid gap-2 text-sm font-medium">
            Fecha límite del puesto (opcional)
            <input
              className={claseControl}
              type="date"
              min={plazo?.fechaOriginal && plazo.fechaOriginal < hoy ? plazo.fechaOriginal : hoy}
              value={fecha}
              onChange={(e) => setFecha(e.target.value)}
            />
          </label>
          {fechaPasada && <Alerta>La fecha límite no puede ser anterior a hoy.</Alerta>}
          {fecha && (
            <Button variante="ghost" className="w-fit" onClick={() => setFecha('')}>
              Quitar fecha límite
            </Button>
          )}
          <p className="text-xs text-ds-text-secondary">
            Guarda los cambios de la matriz para confirmar la asignación.
          </p>
        </div>
      </Modal>
    </AdminLayout>
  )
}
