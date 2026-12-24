import { useEffect, useMemo, useState } from 'react'
import type {
  AsignacionesCapacitacionDto,
  AsignarPuestosRequestDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import type { PuestoDto } from '@apollo/shared/src/dtos/area-puesto.dto'
import { Modal } from '../../../shared/components/ui/Modal'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { apiFetch } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'
import { listarPuestos } from '../organizacion/organizacionApi'

async function leer<T>(r: Response): Promise<T> {
  const data = await r.json().catch(() => null)
  if (!r.ok)
    throw new Error(
      Array.isArray(data?.message)
        ? data.message.join('. ')
        : data?.message || 'No se pudo completar la operación.',
    )
  return data as T
}

/** Fecha de hoy en Lima (AAAA-MM-DD), mínimo para la fecha límite. */
const hoyEnPeru = () =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date())

/**
 * APO-43 (HU-09, RQ-50): el administrador elige los puestos que deben completar
 * la capacitación. Todo trabajador con ese puesto la recibe, también los que se
 * crean o importan después; la ve en «Mis capacitaciones» cuando está publicada.
 */
export function AsignarPuestosModal({
  capacitacion,
  onCerrar,
}: {
  capacitacion: { id: string; titulo: string; estado: string } | null
  onCerrar: () => void
}) {
  const id = capacitacion?.id
  const [puestos, setPuestos] = useState<PuestoDto[] | null>(null)
  const [actual, setActual] = useState<AsignacionesCapacitacionDto | null>(null)
  /** puestoId → fecha límite ('' = sin fecha). */
  const [elegidos, setElegidos] = useState<Map<string, string>>(new Map())
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!id) return
    let activo = true
    setPuestos(null)
    setActual(null)
    setError('')
    void (async () => {
      try {
        const [lista, asignadas] = await Promise.all([
          listarPuestos(),
          leer<AsignacionesCapacitacionDto>(
            await apiFetch(`/api/capacitaciones/${id}/asignaciones`),
          ),
        ])
        if (!activo) return
        setPuestos(lista)
        setActual(asignadas)
        setElegidos(new Map(asignadas.asignaciones.map((a) => [a.puestoId, a.fechaLimite ?? ''])))
      } catch (e) {
        if (activo) setError(e instanceof Error ? e.message : 'No se pudieron cargar los puestos.')
      }
    })()
    return () => {
      activo = false
    }
  }, [id])

  // Se listan los puestos disponibles y, aunque ya no lo estén, los que ya estaban asignados.
  const visibles = useMemo(() => {
    const asignados = new Set(actual?.asignaciones.map((a) => a.puestoId))
    return (puestos ?? [])
      .filter((p) => p.disponible || asignados.has(p.id))
      .sort(
        (a, b) =>
          (a.area?.nombre ?? '').localeCompare(b.area?.nombre ?? '', 'es') ||
          a.nombre.localeCompare(b.nombre, 'es'),
      )
  }, [puestos, actual])
  const trabajadores = new Map(actual?.asignaciones.map((a) => [a.puestoId, a.trabajadores]))

  function alternar(puestoId: string) {
    setElegidos((m) => {
      const n = new Map(m)
      if (n.has(puestoId)) n.delete(puestoId)
      else n.set(puestoId, '')
      return n
    })
  }

  async function guardar() {
    if (!id || guardando) return
    setGuardando(true)
    setError('')
    try {
      const cuerpo: AsignarPuestosRequestDto = {
        puestos: [...elegidos].map(([puestoId, fecha]) => ({
          puestoId,
          fechaLimite: fecha || null,
        })),
      }
      const r = await leer<AsignacionesCapacitacionDto>(
        await apiFetch(`/api/capacitaciones/${id}/asignaciones`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(cuerpo),
        }),
      )
      const total = r.asignaciones.reduce((s, a) => s + a.trabajadores, 0)
      notify.success(
        'Asignación guardada',
        r.asignaciones.length
          ? `${r.asignaciones.length} puesto(s) · ${total} trabajador(es) activo(s)`
          : 'La capacitación no está asignada a ningún puesto.',
      )
      onCerrar()
    } catch (e) {
      const detalle = e instanceof Error ? e.message : 'No se pudo guardar la asignación.'
      setError(detalle)
      notify.error('No se pudo guardar la asignación', { message: detalle })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <Modal
      abierto={!!capacitacion}
      onCerrar={() => {
        if (!guardando) onCerrar()
      }}
      cierreLigero={!guardando}
      titulo="Asignar a puestos"
      subtitulo={capacitacion?.titulo}
      footer={
        <div className="flex justify-end gap-3">
          <Button variante="secondary" onClick={onCerrar} disabled={guardando}>
            Cancelar
          </Button>
          <Button onClick={() => void guardar()} cargando={guardando} disabled={!puestos}>
            Guardar asignación
          </Button>
        </div>
      }
    >
      <div className="space-y-3">
        {error && <Alerta>{error}</Alerta>}
        <p className="text-[13px] text-ds-text-secondary">
          Todos los trabajadores con estos puestos deberán completarla, también los que se creen o
          importen después.
          {capacitacion &&
            capacitacion.estado !== 'PUBLISHED' &&
            ' La verán en «Mis capacitaciones» cuando la capacitación esté publicada.'}
        </p>
        <p className="text-[13px] text-ds-text-secondary">
          La fecha de cada puesto tiene prioridad sobre la fecha límite general del curso. Si se
          deja vacía, se aplica la fecha del curso cuando exista.
        </p>
        {!puestos && !error ? (
          <p role="status" className="py-6 text-center text-sm text-ds-text-secondary">
            Cargando puestos…
          </p>
        ) : puestos && !visibles.length ? (
          <p className="py-6 text-center text-sm text-ds-text-secondary">
            No hay puestos disponibles. Créalos en «Áreas y puestos».
          </p>
        ) : (
          <ul className="max-h-[50vh] space-y-2 overflow-y-auto pr-1">
            {visibles.map((p) => {
              const marcado = elegidos.has(p.id)
              const idCampo = `asignar-${p.id}`
              return (
                <li key={p.id} className="rounded-ds-control bg-ds-secondary p-3">
                  <label htmlFor={idCampo} className="flex cursor-pointer items-start gap-3">
                    <input
                      id={idCampo}
                      type="checkbox"
                      className="mt-1 size-4"
                      checked={marcado}
                      onChange={() => alternar(p.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-sm font-medium text-ds-text">
                        {p.nombre}
                      </span>
                      <span className="block text-[12px] text-ds-text-secondary">
                        {p.area?.nombre ?? 'Sin área'} · {trabajadores.get(p.id) ?? p.usuarios}{' '}
                        trabajador(es)
                        {!p.disponible && ' · puesto inactivo'}
                      </span>
                    </span>
                  </label>
                  {marcado && (
                    <div className="mt-2 flex items-center gap-2 pl-7">
                      <label
                        htmlFor={`${idCampo}-fecha`}
                        className="text-[12px] text-ds-text-secondary"
                      >
                        Fecha límite del puesto (opcional)
                      </label>
                      <input
                        id={`${idCampo}-fecha`}
                        type="date"
                        min={hoyEnPeru()}
                        className={`${claseControl} h-9 max-w-[11rem]`}
                        value={elegidos.get(p.id) ?? ''}
                        onChange={(e) => setElegidos((m) => new Map(m).set(p.id, e.target.value))}
                      />
                    </div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}
