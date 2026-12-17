import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ConfiguracionCertificado } from '../../firmas/ConfiguracionCertificado'
import type { FormEvent } from 'react'
import { RotateCcw, Search, SlidersHorizontal, Users } from 'lucide-react'
import type {
  OpcionesReproductorDto,
  RevisionCursoDto,
  TrabajadoresDelCursoDto,
} from '@apollo/shared/src/dtos/revision-curso.dto'
import { AsignarPuestosModal } from './AsignarPuestosModal'
import { PantallasEdicion } from './PantallasEdicion'
import { revisionCursoApi } from './revisionCursoApi'
import { revisionCursoConsulta } from './revisionCursoConsultas'
import { ReactivarCursoModal } from './ReactivarCursoModal'
import { Button } from '../../../shared/components/ui/Button'
import {
  Avatar,
  EstadoCapacitacionBadge,
  StatusBadge,
} from '../../../shared/components/ui/DataDisplay'
import { RevisionSupervisor } from './RevisionSupervisor'
import { Alerta } from '../../../shared/components/ui/Field'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'

const boton = 'rounded-ds-control border border-ds-border px-3 py-2 disabled:opacity-50'
const tarjeta =
  'grid content-start gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5'
const icono = 'size-9 rounded-ds-control bg-ds-accent-subtle p-2 text-ds-accent'
const fechaHora = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Lima',
})
const estados: Record<RevisionCursoDto['curso']['estado'], string> = {
  DRAFT: 'Modo demo',
  IN_REVIEW: 'En revisión',
  OBSERVED: 'Observada',
  APPROVED: 'Aprobada',
  PUBLISHED: 'Publicada',
}

export default function RevisionCursoPage({
  cursoId,
  administrador,
}: {
  cursoId: string
  administrador: boolean
}) {
  const base = `/${administrador ? 'admin' : 'supervisor'}/capacitaciones/${cursoId}`
  const consulta = revisionCursoConsulta(cursoId)
  const consultas = useQueryClient()
  const { data: datos, error: errorConsulta, isPending, refetch } = useQuery(consulta)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [observaciones, setObservaciones] = useState('')
  const [puestos, setPuestos] = useState(false)
  const [reactivar, setReactivar] = useState(false)
  const [modo, setModo] = useState<'demo' | 'revision' | null>(null)

  const cargar = () => {
    void refetch()
  }

  async function accion(tipo: 'enviar' | 'devolver' | 'publicar' | 'demo' | 'revision') {
    setError('')
    setOcupado(true)
    try {
      const cambioModo = tipo === 'demo' || tipo === 'revision'
      const actualizado = await revisionCursoApi<RevisionCursoDto>(
        cursoId,
        cambioModo ? 'revision/modo' : `revision/${tipo}`,
        'POST',
        cambioModo ? { modo: tipo } : tipo === 'devolver' ? { observaciones } : undefined,
      )
      consultas.setQueryData(consulta.queryKey, actualizado)
      setObservaciones('')
      setModo(null)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar el estado.')
    } finally {
      setOcupado(false)
    }
  }

  const editable = datos?.curso.estado === 'DRAFT' || datos?.curso.estado === 'OBSERVED'
  const enRevision = datos?.curso.estado === 'IN_REVIEW'
  return (
    <section
      aria-label="Administración de la capacitación"
      className="grid w-full content-start gap-5"
    >
      <header className="grid gap-3">
        <div className="flex flex-wrap items-center gap-3">
          {datos &&
            (administrador ? (
              <StatusBadge activo={datos.curso.estado === 'PUBLISHED'}>
                {estados[datos.curso.estado]}
              </StatusBadge>
            ) : (
              <EstadoCapacitacionBadge estado={datos.curso.estado} />
            ))}
          {/* HU-12: el administrador ve quién se la envió. */}
          {administrador && datos?.creadoPor.rol === 'SUPERVISOR' && (
            <p className="text-sm text-ds-text-secondary">
              Creada por <strong className="text-ds-text">{datos.creadoPor.nombre}</strong>{' '}
              (supervisor)
              {datos.curso.estado === 'IN_REVIEW' && datos.enviadaRevisionEn && (
                <>
                  {' · '}enviada el{' '}
                  <time dateTime={datos.enviadaRevisionEn}>
                    {fechaHora.format(new Date(datos.enviadaRevisionEn))}
                  </time>
                </>
              )}
            </p>
          )}
        </div>
        {datos?.publicadaEn && (
          <p className="text-sm text-ds-text-secondary">
            {datos.curso.estado === 'PUBLISHED' ? 'Publicada' : 'Última publicación'}{' '}
            {datos.publicadaPor && (
              <>
                por <strong>{datos.publicadaPor}</strong>{' '}
              </>
            )}
            el{' '}
            <time dateTime={datos.publicadaEn}>
              {new Date(datos.publicadaEn).toLocaleDateString('es-PE', {
                timeZone: 'America/Lima',
              })}
            </time>
            .
          </p>
        )}
      </header>
      {(error || errorConsulta) && <Alerta>{error || errorConsulta?.message}</Alerta>}
      {isPending && (
        <div
          role="status"
          aria-label="Cargando configuración"
          className="h-32 rounded-ds-card bg-ds-secondary motion-safe:animate-pulse"
        />
      )}
      {datos && !administrador && (
        <>
          <RevisionSupervisor
            datos={datos}
            ocupado={ocupado}
            onEnviar={() => void accion('enviar')}
          />
          <PantallasEdicion cursoId={cursoId} base={base} editable={editable} onGuardar={cargar} />
        </>
      )}
      {datos && administrador && (
        <>
          <section className={tarjeta}>
            <h2 className="text-lg font-semibold">Modo de la capacitación</h2>
            <p className="text-sm text-ds-text-secondary">
              {datos.curso.estado === 'PUBLISHED'
                ? 'Los trabajadores asignados pueden abrir el curso y responder actividades.'
                : editable
                  ? 'Puedes editar las cápsulas, pantallas, preguntas y juegos. Las respuestas de trabajadores están deshabilitadas.'
                  : 'El curso está pendiente de publicación y las respuestas de trabajadores están deshabilitadas.'}
            </p>
            {editable && (
              <div className="grid justify-items-start gap-2">
                <Button
                  cargando={ocupado}
                  disabled={datos.faltantes.length > (datos.destinatariosPendientes ? 1 : 0)}
                  onClick={() => void accion('enviar')}
                >
                  {datos.publicadaEn
                    ? 'Enviar a revisión para volver a publicar'
                    : 'Enviar a revisión'}
                </Button>
                <p className="text-sm text-ds-text-secondary">
                  En revisión, el administrador podrá aprobar y publicar el curso.
                </p>
              </div>
            )}
            {enRevision && administrador && (
              <Button
                className="w-fit"
                cargando={ocupado}
                disabled={!!datos.faltantes.length}
                onClick={() => void accion('publicar')}
              >
                {datos.publicadaEn ? 'Aprobar y volver a publicar' : 'Aprobar y publicar'}
              </Button>
            )}
            {datos.faltantes.length > 0 && (
              <div>
                <h3 className="font-semibold">Pendientes para publicar</h3>
                <ul className="mt-1 list-disc pl-5 text-sm">
                  {datos.faltantes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              </div>
            )}
            {administrador && (datos.curso.estado === 'PUBLISHED' || enRevision) && (
              <div className="flex flex-wrap gap-2">
                <Button variante="outline" disabled={ocupado} onClick={() => setModo('demo')}>
                  Pasar a modo demo
                </Button>
                {datos.curso.estado === 'PUBLISHED' && (
                  <Button variante="outline" disabled={ocupado} onClick={() => setModo('revision')}>
                    Volver a revisión
                  </Button>
                )}
              </div>
            )}
            <ConfirmDialog
              abierto={!!modo}
              titulo={modo === 'demo' ? '¿Pasar a modo demo?' : '¿Volver a revisión?'}
              textoConfirmar={modo === 'demo' ? 'Pasar a demo' : 'Volver a revisión'}
              cargando={ocupado}
              error={error || undefined}
              onCerrar={() => {
                setModo(null)
                setError('')
              }}
              onConfirmar={() => {
                if (modo) void accion(modo)
              }}
            >
              <p>
                El curso quedará fuera de publicación. Los trabajadores dejarán de tener acceso
                hasta que lo publiques nuevamente. Se conservarán sus notas y certificados.
              </p>
            </ConfirmDialog>
          </section>
          {datos.observaciones && (
            <aside className="rounded-ds-card border border-ds-border p-3">
              <h2 className="font-semibold">Observaciones de revisión</h2>
              <p className="whitespace-pre-wrap">{datos.observaciones}</p>
            </aside>
          )}
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="grid gap-5">
              {administrador && <ConfiguracionCertificado key={cursoId} cursoId={cursoId} />}
              {administrador && (
                <OpcionesDelCurso
                  key={cursoId}
                  cursoId={cursoId}
                  inicial={datos.opcionesReproductor}
                  intentos={datos.intentos}
                />
              )}
              <PantallasEdicion
                cursoId={cursoId}
                base={base}
                editable={editable}
                onGuardar={cargar}
              />
            </div>
            {administrador && (
              <section className={tarjeta}>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ds-border pb-4">
                  <div className="grid gap-3">
                    <h2 className="flex items-center gap-2 text-lg font-semibold">
                      <Users className={icono} /> Asignaciones de la empresa
                    </h2>
                    <div className="flex flex-wrap gap-2 text-xs font-medium">
                      <span className="rounded-ds-control bg-ds-secondary px-2.5 py-1.5">
                        {datos.puestosAsignados} puestos
                      </span>
                      <span className="rounded-ds-control bg-ds-accent-subtle px-2.5 py-1.5 text-ds-accent">
                        {datos.trabajadoresAsignados} trabajadores directos
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variante="outline" onClick={() => setPuestos(true)}>
                      Asignar a puestos
                    </Button>
                    {datos.curso.estado === 'PUBLISHED' && (
                      <Button onClick={() => setReactivar(true)}>
                        <RotateCcw /> Reactivar curso
                      </Button>
                    )}
                  </div>
                </div>
                <TrabajadoresCurso cursoId={cursoId} onCambio={cargar} />
              </section>
            )}
          </div>
          {enRevision && administrador && (
            <section className="space-y-3 rounded-ds-card border border-ds-border p-4">
              <label className="grid gap-1">
                Observaciones para devolver
                <textarea
                  className="rounded-ds-control border border-ds-border p-2"
                  maxLength={2000}
                  rows={3}
                  value={observaciones}
                  onChange={(e) => setObservaciones(e.target.value)}
                />
              </label>
              <div className="flex flex-wrap gap-3">
                <button
                  type="button"
                  className={boton}
                  disabled={ocupado || !observaciones.trim()}
                  onClick={() => void accion('devolver')}
                >
                  Devolver con observaciones
                </button>
              </div>
            </section>
          )}
          <AsignarPuestosModal
            capacitacion={puestos ? datos.curso : null}
            onCerrar={() => {
              setPuestos(false)
              cargar()
            }}
          />
          {reactivar && (
            <ReactivarCursoModal curso={datos.curso} onCerrar={() => setReactivar(false)} />
          )}
        </>
      )}
    </section>
  )
}

function OpcionesDelCurso({
  cursoId,
  inicial,
  intentos,
}: {
  cursoId: string
  inicial?: OpcionesReproductorDto
  intentos: number
}) {
  const consultas = useQueryClient()
  const [opciones, setOpciones] = useState(
    inicial ?? {
      permitirRetroceder: true,
      permitirRepetirJuegos: false,
    },
  )
  const [guardando, setGuardando] = useState(false)
  const [estado, setEstado] = useState('')
  const [error, setError] = useState('')

  async function guardar() {
    setEstado('')
    setError('')
    setGuardando(true)
    try {
      const guardadas = await revisionCursoApi<OpcionesReproductorDto>(
        cursoId,
        'revision/reproductor',
        'PUT',
        opciones,
      )
      setOpciones(guardadas)
      consultas.setQueryData(
        revisionCursoConsulta(cursoId).queryKey,
        (actual) => actual && { ...actual, opcionesReproductor: guardadas },
      )
      setEstado('Opciones guardadas.')
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudieron guardar las opciones.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form
      className={tarjeta}
      onSubmit={(event) => {
        event.preventDefault()
        void guardar()
      }}
    >
      <h2 className="flex items-center gap-2 text-lg font-semibold">
        <SlidersHorizontal className={icono} /> Opciones del reproductor
      </h2>
      {(
        [
          ['permitirRetroceder', 'Permitir volver a secciones y preguntas anteriores'],
          ['permitirRepetirJuegos', 'Permitir repetir minijuegos dentro del mismo intento'],
        ] as const
      ).map(([clave, texto]) => (
        <label
          key={clave}
          className="flex cursor-pointer items-center justify-between gap-3 rounded-ds-control border border-ds-border bg-ds-bg p-3 text-sm font-medium"
        >
          {texto}
          <input
            type="checkbox"
            role="switch"
            className="peer sr-only"
            checked={opciones[clave]}
            disabled={guardando}
            onChange={(event) => {
              setEstado('')
              setOpciones({ ...opciones, [clave]: event.target.checked })
            }}
          />
          <span
            aria-hidden
            className="relative h-6 w-11 shrink-0 rounded-full border border-ds-border bg-ds-secondary after:absolute after:left-0.5 after:top-0.5 after:size-[18px] after:rounded-full after:bg-ds-text-secondary after:transition-transform peer-checked:bg-ds-accent peer-checked:after:translate-x-5 peer-checked:after:bg-white peer-focus-visible:ring-2 peer-focus-visible:ring-ds-accent peer-disabled:opacity-50"
          />
        </label>
      ))}
      <p className="text-sm text-ds-text-secondary">
        El curso permite {intentos} {intentos === 1 ? 'intento' : 'intentos'} de evaluación. Cada
        nuevo intento empieza desde la primera sección.
      </p>
      <Button type="submit" className="w-fit" cargando={guardando}>
        Guardar opciones
      </Button>
      {estado && <p role="status">{estado}</p>}
      {error && <p role="alert">{error}</p>}
    </form>
  )
}

function TrabajadoresCurso({ cursoId, onCambio }: { cursoId: string; onCambio: () => void }) {
  const [q, setQ] = useState('')
  const [personas, setPersonas] = useState<TrabajadoresDelCursoDto>({
    asignados: [],
    coincidencias: [],
  })
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [busqueda, setBusqueda] = useState('')
  const endpoint = 'revision/trabajadores'
  useEffect(() => {
    void revisionCursoApi<TrabajadoresDelCursoDto>(cursoId, endpoint)
      .then(setPersonas)
      .catch((err: Error) => setError(err.message))
  }, [cursoId])

  async function buscar(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setOcupado(true)
    setError('')
    try {
      setPersonas(await revisionCursoApi(cursoId, `${endpoint}?q=${encodeURIComponent(q.trim())}`))
      setBusqueda(q.trim())
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo buscar.')
    } finally {
      setOcupado(false)
    }
  }

  async function asignar(id: string, agregar: boolean) {
    setOcupado(true)
    setError('')
    try {
      const siguiente = await revisionCursoApi<TrabajadoresDelCursoDto>(
        cursoId,
        `${endpoint}/${id}`,
        agregar ? 'PUT' : 'DELETE',
      )
      setPersonas((anterior) => ({ ...anterior, asignados: siguiente.asignados }))
      onCambio()
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo cambiar la asignación.')
    } finally {
      setOcupado(false)
    }
  }

  const asignados = new Set(personas.asignados.map(({ id }) => id))
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => void buscar(e)}>
        <label className="grid min-w-0 flex-1 gap-1 text-sm font-medium">
          Buscar trabajador
          <input
            className="rounded-ds-control border border-ds-border bg-ds-bg p-2"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Nombre, usuario o DNI"
          />
        </label>
        <Button variante="secondary" type="submit" disabled={ocupado || q.trim().length < 2}>
          <Search /> Buscar
        </Button>
      </form>
      {error && <p role="alert">{error}</p>}
      {busqueda && !personas.coincidencias.length && <p role="status">Sin coincidencias.</p>}
      <ul aria-label="Resultados de búsqueda" className="space-y-2 text-sm">
        {personas.coincidencias.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3">
            <span>
              {p.nombres} {p.apellidos} · {p.usuario}
            </span>
            <button
              type="button"
              className="text-ds-accent underline disabled:opacity-50"
              disabled={ocupado || asignados.has(p.id)}
              onClick={() => void asignar(p.id, true)}
            >
              {asignados.has(p.id) ? 'Asignado' : 'Asignar'}
            </button>
          </li>
        ))}
      </ul>
      <h3 className="text-xs font-semibold uppercase tracking-wide text-ds-text-secondary">
        Asignados directamente
      </h3>
      {!personas.asignados.length && (
        <p className="text-sm text-ds-text-secondary">
          Aún no hay trabajadores asignados directamente.
        </p>
      )}
      <ul className="space-y-2 text-sm">
        {personas.asignados.map((p) => (
          <li
            key={p.id}
            className="flex flex-wrap items-center justify-between gap-3 rounded-ds-control border border-ds-border bg-ds-bg p-3"
          >
            <div className="flex min-w-0 items-center gap-3">
              <Avatar texto={`${p.nombres[0] ?? ''}${p.apellidos[0] ?? ''}`} semilla={p.id} />
              <div className="min-w-0">
                <p className="break-words font-medium">
                  {p.nombres} {p.apellidos}
                </p>
                <p className="text-xs text-ds-text-secondary">@{p.usuario}</p>
              </div>
            </div>
            <Button
              variante="outline"
              type="button"
              disabled={ocupado}
              onClick={() => void asignar(p.id, false)}
            >
              Quitar
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}
