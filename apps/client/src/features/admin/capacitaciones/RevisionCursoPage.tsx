import { useEffect, useState } from 'react'
import { notify } from '../../../shared/lib/toast'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ConfiguracionCertificado } from '../../firmas/ConfiguracionCertificado'
import type { FormEvent } from 'react'
import { Bell, RotateCcw, Search, SlidersHorizontal, Undo2, Users } from 'lucide-react'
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
import { Avatar } from '../../../shared/components/ui/DataDisplay'
import { ResumenRevision, RevisionSupervisor } from './RevisionSupervisor'
import { PendientesRevision } from './PendientesRevision'
import { VigenciaCurso } from './VigenciaCurso'
import { Alerta } from '../../../shared/components/ui/Field'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Modal } from '../../../shared/components/ui/Modal'

const tarjeta =
  'grid content-start gap-4 rounded-ds-card border border-ds-border bg-ds-surface p-4 sm:p-5'
const icono = 'size-9 rounded-ds-control bg-ds-accent-subtle p-2 text-ds-accent'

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
  const [modo, setModo] = useState<'demo' | 'revision' | 'devolver' | null>(null)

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
      notify.success('Estado de la capacitación actualizado')
    } catch (err) {
      const detalle = err instanceof Error ? err.message : 'No se pudo cambiar el estado.'
      setError(detalle)
      notify.error('No se pudo cambiar el estado', { message: detalle })
    } finally {
      setOcupado(false)
    }
  }

  const editable = datos?.curso.estado === 'DRAFT' || datos?.curso.estado === 'OBSERVED'
  const enRevision = datos?.curso.estado === 'IN_REVIEW'
  const notificaCreador = datos?.notificaCreadorAlDevolver ?? datos?.creadoPor.rol === 'SUPERVISOR'

  function cerrarModal() {
    setModo(null)
    setError('')
    setObservaciones('')
  }
  return (
    <section
      aria-label="Administración de la capacitación"
      className="grid w-full content-start gap-5"
    >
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
          <section aria-labelledby="revision-supervisor" className={tarjeta}>
            <ResumenRevision datos={datos} />
            <p className="text-sm text-ds-text-secondary">
              {datos.curso.estado === 'PUBLISHED'
                ? 'Los trabajadores asignados pueden abrir el curso y responder actividades.'
                : editable
                  ? 'Puedes editar las cápsulas, pantallas, preguntas y juegos. Las respuestas de trabajadores están deshabilitadas.'
                  : 'El curso está pendiente de publicación y las respuestas de trabajadores están deshabilitadas.'}
            </p>
            {datos.observaciones && (
              <div className="rounded-ds-control bg-ds-warning-bg p-4">
                <h3 className="font-semibold text-ds-warning">Observaciones de revisión</h3>
                <p className="mt-1 whitespace-pre-wrap text-sm">{datos.observaciones}</p>
              </div>
            )}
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
            {enRevision && (
              <div className="flex flex-wrap gap-3 border-t border-ds-border pt-4">
                <Button
                  cargando={ocupado}
                  disabled={!!datos.faltantes.length}
                  onClick={() => void accion('publicar')}
                >
                  {datos.publicadaEn ? 'Aprobar y volver a publicar' : 'Aprobar y publicar'}
                </Button>
                <Button
                  variante="outline"
                  disabled={ocupado}
                  onClick={() => {
                    setError('')
                    setModo('devolver')
                  }}
                >
                  <Undo2 aria-hidden /> Devolver con observaciones
                </Button>
              </div>
            )}
            {datos.faltantes.length > 0 && (
              <div>
                <h3 className="font-semibold">Pendientes para publicar</h3>
                <PendientesRevision datos={datos} administrador />
              </div>
            )}
            {datos.curso.estado === 'PUBLISHED' && (
              <div className="grid gap-3 border-t border-ds-border pt-4 sm:grid-cols-2">
                <div className="grid content-start justify-items-start gap-2 rounded-ds-control border border-ds-border p-3">
                  <Button
                    variante="outline"
                    disabled={ocupado}
                    onClick={() => {
                      setError('')
                      setModo('demo')
                    }}
                  >
                    <Undo2 aria-hidden /> Pasar a modo demo
                  </Button>
                  <p className="text-sm text-ds-text-secondary">
                    Retira la publicación y vuelve a borrador editable. Conserva notas y
                    certificados.
                  </p>
                </div>
                <div className="grid content-start justify-items-start gap-2 rounded-ds-control border border-ds-border p-3">
                  <Button
                    variante="outline"
                    disabled={ocupado}
                    onClick={() => {
                      setError('')
                      setModo('revision')
                    }}
                  >
                    <RotateCcw aria-hidden /> Volver a revisión
                  </Button>
                  <p className="text-sm text-ds-text-secondary">
                    Retira temporalmente la publicación para que el administrador vuelva a revisar y
                    decidir.
                  </p>
                </div>
              </div>
            )}
            <ConfirmDialog
              abierto={modo === 'demo' || modo === 'revision'}
              titulo={modo === 'demo' ? '¿Pasar a modo demo?' : '¿Volver a revisión?'}
              textoConfirmar={modo === 'demo' ? 'Pasar a demo' : 'Volver a revisión'}
              cargando={ocupado}
              error={error || undefined}
              onCerrar={cerrarModal}
              onConfirmar={() => {
                if (modo === 'demo' || modo === 'revision') void accion(modo)
              }}
            >
              <p>
                El curso quedará fuera de publicación. Los trabajadores dejarán de tener acceso
                hasta que lo publiques nuevamente. Se conservarán sus notas y certificados.
              </p>
            </ConfirmDialog>
            <Modal
              abierto={modo === 'devolver'}
              titulo="Devolver capacitación"
              subtitulo="La capacitación volverá a borrador con observaciones para que el creador pueda corregirla."
              ancho={520}
              cierreLigero={!ocupado}
              onCerrar={() => {
                if (!ocupado) cerrarModal()
              }}
              footer={
                <>
                  <Button variante="secondary" bloque disabled={ocupado} onClick={cerrarModal}>
                    Cancelar
                  </Button>
                  <Button
                    bloque
                    cargando={ocupado}
                    disabled={!observaciones.trim()}
                    onClick={() => void accion('devolver')}
                  >
                    Devolver capacitación
                  </Button>
                </>
              }
            >
              <div className="grid gap-4">
                <div className="flex items-start gap-3 rounded-ds-control bg-ds-secondary p-3">
                  <Bell aria-hidden className="mt-0.5 size-5 shrink-0 text-ds-accent" />
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-ds-text-secondary">
                      {notificaCreador
                        ? 'Persona que recibirá la notificación'
                        : 'Creador de la capacitación'}
                    </p>
                    <p className="mt-1 break-words font-semibold">{datos.creadoPor.nombre}</p>
                    <p className="text-sm text-ds-text-secondary">
                      {datos.creadoPor.rol === 'SUPERVISOR' ? 'Supervisor' : 'Administrador'} ·{' '}
                      {notificaCreador
                        ? 'Notificación interna'
                        : 'La observación quedará en la configuración del curso'}
                    </p>
                  </div>
                </div>
                <label className="grid gap-2 text-sm font-medium">
                  Observación obligatoria
                  <textarea
                    className="min-h-28 resize-y rounded-ds-control border border-ds-border bg-ds-bg p-3 font-normal"
                    required
                    maxLength={2000}
                    rows={5}
                    value={observaciones}
                    disabled={ocupado}
                    onChange={(e) => setObservaciones(e.target.value)}
                    placeholder="Describe qué debe corregirse antes de publicar."
                  />
                </label>
                <p className="text-right text-xs text-ds-text-secondary">
                  {observaciones.length}/2000 caracteres
                </p>
                {error && <Alerta>{error}</Alerta>}
              </div>
            </Modal>
          </section>
          <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <div className="grid gap-5">
              {administrador && <ConfiguracionCertificado key={cursoId} cursoId={cursoId} />}
              <VigenciaCurso key={cursoId} cursoId={cursoId} />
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
              <section id="asignaciones" className={tarjeta}>
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-ds-border pb-4">
                  <div className="grid gap-3">
                    <h2 className="flex items-center gap-2 text-lg font-semibold">
                      <Users className={icono} /> Asignaciones de la empresa
                    </h2>
                    <div className="flex flex-wrap gap-2 text-xs font-medium">
                      <span className="rounded-ds-control bg-ds-secondary px-2.5 py-1.5">
                        {datos.puestosAsignados}{' '}
                        {datos.puestosAsignados === 1 ? 'puesto' : 'puestos'}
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
      notify.success('Opciones del reproductor guardadas correctamente')
    } catch (fallo) {
      const detalle =
        fallo instanceof Error ? fallo.message : 'No se pudieron guardar las opciones.'
      setError(detalle)
      notify.error('No se pudieron guardar las opciones', { message: detalle })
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
      notify.success(
        agregar ? 'Trabajador asignado correctamente' : 'Asignación retirada correctamente',
      )
      onCambio()
    } catch (err) {
      const detalle = err instanceof Error ? err.message : 'No se pudo cambiar la asignación.'
      setError(detalle)
      notify.error('No se pudo cambiar la asignación', { message: detalle })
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
