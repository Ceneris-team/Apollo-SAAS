import { useCallback, useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  closestCenter,
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { restrictToParentElement, restrictToVerticalAxis } from '@dnd-kit/modifiers'
import {
  ArrowDown,
  ArrowUp,
  Eye,
  FileUp,
  GripVertical,
  Layers,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import type { CapsulaDto, CapsulasDto } from '@apollo/shared/src/dtos/capsula.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { ActionMenu } from '../../../shared/components/ui/ActionMenu'
import { Button } from '../../../shared/components/ui/Button'
import { EmptyState } from '../../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../shared/components/ui/Field'
import { cn } from '../../../shared/lib/cn'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'
import {
  capsulasApi,
  duracionTexto,
  ErrorApi,
  resumen,
  rutaBase,
  segundosVideo,
  TIPOS,
} from './capsulas'
import { CapsulaModal } from './CapsulaModal'
import { OrdenPreguntas } from './OrdenPreguntas'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import { AmpliarContenidoIa } from './AmpliarContenidoIa'

const mensaje = (e: unknown, alterno: string) => (e instanceof Error ? e.message : alterno)

export function CapsulasPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'SUPERVISOR' || sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const [data, setData] = useState<CapsulasDto | null>(null)
  const [orden, setOrden] = useState<string[]>([])
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [generarMaterialId, setGenerarMaterialId] = useState('')
  const [generando, setGenerando] = useState(false)
  const [arrastrando, setArrastrando] = useState<string | null>(null)
  const [modal, setModal] = useState<{ capsula: CapsulaDto | null } | null>(null)
  const [capsulaInicial, setCapsulaInicial] = useState(() =>
    new URLSearchParams(window.location.search).get('capsula'),
  )
  const [borrar, setBorrar] = useState<CapsulaDto | null>(null)
  const [borrando, setBorrando] = useState(false)
  const [ancladas, setAncladas] = useState<number | null>(null)

  const aplicar = useCallback((r: CapsulasDto) => {
    setData(r)
    setOrden(r.capsulas.map((c) => c.id))
  }, [])
  const cargar = useCallback(async () => {
    try {
      setError('')
      aplicar(await capsulasApi<CapsulasDto>(cursoId))
    } catch (e) {
      setError(mensaje(e, 'No se pudo cargar el recorrido.'))
    }
  }, [cursoId, aplicar])
  useEffect(() => {
    if (permitido) void cargar()
  }, [permitido, cargar])

  const porId = useMemo(() => new Map(data?.capsulas.map((c) => [c.id, c]) ?? []), [data])
  const lista = orden.map((id) => porId.get(id)).filter((c): c is CapsulaDto => !!c)
  const guardado = data?.capsulas.map((c) => c.id) ?? []
  const sinGuardar = orden.some((id, i) => id !== guardado[i])
  const editable = !!data?.capacitacion.editable
  const posicion = (id: string) => orden.indexOf(id) + 1

  useEffect(() => {
    if (!data || !capsulaInicial) return
    const capsula = data.capsulas.find((c) => c.id === capsulaInicial)
    if (capsula) {
      document.getElementById(`capsula-${capsula.id}`)?.scrollIntoView?.({ block: 'center' })
      if (data.capacitacion.editable && !('texto' in capsula.contenido)) setModal({ capsula })
    }
    setCapsulaInicial(null)
  }, [data, capsulaInicial])

  useEffect(() => {
    if (!sinGuardar) return
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [sinGuardar])

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )
  const titulo = (id: string | number) => porId.get(String(id))?.titulo ?? 'la cápsula'
  const anuncios: Announcements = {
    onDragStart: ({ active }) =>
      `Tomaste «${titulo(active.id)}», en la posición ${posicion(String(active.id))}.`,
    onDragOver: ({ active, over }) =>
      over
        ? `«${titulo(active.id)}» pasaría a la posición ${posicion(String(over.id))}.`
        : `«${titulo(active.id)}» está fuera de la lista.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `«${titulo(active.id)}» quedó en la posición ${posicion(String(over.id))}. Recuerda guardar el orden.`
        : `«${titulo(active.id)}» volvió a su lugar.`,
    onDragCancel: ({ active }) => `Movimiento cancelado. «${titulo(active.id)}» volvió a su lugar.`,
  }

  function alSoltar({ active, over }: DragEndEvent) {
    setArrastrando(null)
    if (!over || active.id === over.id) return
    setOrden((o) => arrayMove(o, o.indexOf(String(active.id)), o.indexOf(String(over.id))))
  }
  function mover(id: string, paso: -1 | 1) {
    setOrden((o) => {
      const i = o.indexOf(id)
      const j = i + paso
      return j < 0 || j >= o.length ? o : arrayMove(o, i, j)
    })
  }

  /** Ante un 409 (otra pestaña cambió el recorrido) se recarga sin perder el aviso. */
  async function conflicto(e: unknown, alterno: string) {
    const texto = mensaje(e, alterno)
    if (e instanceof ErrorApi && e.status === 409) {
      const concurrencia = /recorrido cambió|otra pestaña|ya no es editable/i.test(texto)
      if (concurrencia) {
        await cargar()
        notify.error('El recorrido cambió', {
          message:
            'Alguien lo modificó en otra pestaña o la capacitación ya no es editable. Cargamos la versión más reciente; revisa y vuelve a aplicar tu cambio.',
        })
      } else {
        notify.error(alterno, { message: texto })
      }
    } else notify.error(alterno, { message: texto })
  }
  async function guardarOrden() {
    if (!data) return
    setGuardando(true)
    try {
      aplicar(
        await capsulasApi<CapsulasDto>(cursoId, 'capsulas/orden', 'PUT', {
          version: data.version,
          ids: orden,
        }),
      )
      notify.success('Orden guardado', 'El trabajador verá las cápsulas en este orden.')
    } catch (e) {
      await conflicto(e, 'No se pudo guardar el orden.')
    } finally {
      setGuardando(false)
    }
  }
  async function eliminar() {
    if (!data || !borrar) return
    setBorrando(true)
    try {
      aplicar(
        await capsulasApi<CapsulasDto>(
          cursoId,
          `capsulas/${borrar.id}?version=${data.version}${ancladas ? '&desanclarPreguntas=true' : ''}`,
          'DELETE',
        ),
      )
      notify.success(
        'Cápsula eliminada',
        ancladas ? 'Sus preguntas quedaron en el banco, fuera del video.' : undefined,
      )
      setBorrar(null)
      setAncladas(null)
    } catch (e) {
      const datos = e instanceof ErrorApi ? e.datos : undefined
      if (
        e instanceof ErrorApi &&
        e.code === 'PREGUNTAS_ANCLADAS' &&
        datos &&
        typeof datos === 'object' &&
        'preguntas' in datos &&
        Array.isArray(datos.preguntas)
      ) {
        setAncladas(datos.preguntas.length)
        return
      }
      setBorrar(null)
      setAncladas(null)
      await conflicto(e, 'No se pudo eliminar la cápsula.')
    } finally {
      setBorrando(false)
    }
  }

  if (!permitido)
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para organizar capacitaciones.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )
  const base = rutaBase(sesion.role, cursoId)
  const activa = arrastrando ? porId.get(arrastrando) : null
  const sinMateriales = !!data && !data.materiales.length
  const lleno = !!data && data.capsulas.length >= data.maxCapsulas
  const videosConTranscripcion =
    data?.materiales.filter(
      (m) => ['mp4', 'mov'].includes(m.extension) && m.transcripcionDisponible,
    ) ?? []
  const hayVideos = data?.materiales.some((m) => ['mp4', 'mov'].includes(m.extension)) ?? false
  const bloqueoCambios = sinGuardar ? 'Guarda o descarta el nuevo orden primero.' : false

  const materialSeleccionado = videosConTranscripcion.some((m) => m.id === generarMaterialId)
    ? generarMaterialId
    : (videosConTranscripcion[0]?.id ?? '')
  const yaGenerado = !!data?.capsulas.some(
    (c) => c.generadaPorIa && c.material?.id === materialSeleccionado,
  )

  async function generarCapsulas() {
    if (!data || !materialSeleccionado) return
    setGenerando(true)
    setError('')
    try {
      const resultado = await capsulasApi<CapsulasDto>(
        cursoId,
        'capsulas/generar-desde-transcripcion',
        'POST',
        { materialId: materialSeleccionado, version: data.version },
      )
      aplicar(resultado)
      notify.success(
        'Cápsulas generadas',
        'Revisa los cortes, resúmenes y preguntas antes de publicar la capacitación.',
      )
    } catch (e) {
      await conflicto(e, 'No se pudieron generar las cápsulas.')
    } finally {
      setGenerando(false)
    }
  }

  return (
    <AdminLayout
      rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
      modulo="Recorrido de la capacitación"
    >
      <CabeceraCapacitacion
        rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
        cursoId={cursoId}
        actual="capsulas"
        titulo={data?.capacitacion.titulo ?? 'Cápsulas'}
        descripcion="Divide el contenido en cápsulas cortas y ordénalas arrastrándolas. El trabajador las recorrerá de arriba hacia abajo."
      />
      {error && <Alerta>{error}</Alerta>}
      {!data ? (
        !error && (
          <p role="status" className="text-sm text-ds-text-secondary">
            Cargando recorrido…
          </p>
        )
      ) : (
        <>
          {!editable && (
            <p className="flex items-center gap-2 rounded-ds-control bg-ds-secondary px-4 py-3 text-sm text-ds-text-secondary">
              <Lock className="size-4 shrink-0" aria-hidden />
              {data.capacitacion.estado === 'PUBLISHED'
                ? 'Pasa el curso a modo demo desde Configuración para editar las cápsulas.'
                : 'El recorrido está en modo lectura. Pasa a modo demo para editarlo.'}
            </p>
          )}
          {editable && (
            <AmpliarContenidoIa
              cursoId={cursoId}
              modo="CAPSULAS"
              onCompletado={cargar}
              disabled={sinGuardar || guardando || generando || !!modal}
            />
          )}
          <div className="grid grid-cols-[minmax(0,1fr)] items-start gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
            <section aria-labelledby="titulo-capsulas" className="rounded-ds-card bg-ds-surface">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-border px-5 py-4">
                <div>
                  <h2 id="titulo-capsulas" className="font-semibold text-ds-text">
                    Cápsulas{' '}
                    <span className="font-normal text-ds-text-secondary">
                      ({lista.length}/{data.maxCapsulas})
                    </span>
                  </h2>
                  {lista.length > 0 && (
                    <p className="mt-0.5 text-xs text-ds-text-secondary">
                      {segundosVideo(lista) > 0
                        ? `${duracionTexto(segundosVideo(lista))} de video · `
                        : ''}
                      {editable
                        ? 'Arrastra desde el asa o usa el menú para mover'
                        : 'Orden publicado para el trabajador'}
                    </p>
                  )}
                </div>
                {editable && (
                  <div className="flex flex-wrap items-end gap-2">
                    {videosConTranscripcion.length > 0 ? (
                      <>
                        <label className="grid gap-1 text-xs text-ds-text-secondary">
                          Video con transcripción
                          <select
                            className="rounded-ds-control border border-ds-border bg-ds-bg p-2 text-sm text-ds-text"
                            value={materialSeleccionado}
                            onChange={(e) => setGenerarMaterialId(e.target.value)}
                            disabled={generando || sinGuardar}
                          >
                            {videosConTranscripcion.map((m) => (
                              <option key={m.id} value={m.id}>
                                {m.nombre}
                              </option>
                            ))}
                          </select>
                        </label>
                        <div className="grid gap-1">
                          <Button
                            variante="outline"
                            onClick={() => void generarCapsulas()}
                            cargando={generando}
                            disabled={sinGuardar || lleno || yaGenerado}
                            title={
                              bloqueoCambios ||
                              (lleno
                                ? `Máximo ${data.maxCapsulas} cápsulas`
                                : yaGenerado
                                  ? 'Elimina las cápsulas generadas de este video para crear otra propuesta.'
                                  : undefined)
                            }
                          >
                            <Sparkles />
                            Generar con IA
                          </Button>
                          {yaGenerado && (
                            <p className="max-w-56 text-xs text-ds-text-secondary">
                              Ya hay una propuesta para este video.
                            </p>
                          )}
                        </div>
                      </>
                    ) : (
                      hayVideos &&
                      (() => {
                        const sinTranscripcion = data.materiales.filter(
                          (m) =>
                            ['mp4', 'mov'].includes(m.extension) &&
                            m.transcripcionEstado !== 'LISTO',
                        )
                        const procesando = sinTranscripcion.some(
                          (m) =>
                            m.transcripcionEstado === 'PENDIENTE' ||
                            m.transcripcionEstado === 'PROCESANDO',
                        )
                        const conError = sinTranscripcion.find(
                          (m) => m.transcripcionEstado === 'ERROR',
                        )
                        return (
                          <p className="max-w-64 text-xs text-ds-text-secondary">
                            {conError
                              ? `La transcripción falló: ${conError.transcripcionMotivo || 'puedes reintentarlo desde Materiales.'}`
                              : procesando
                                ? 'La transcripción está en proceso. Puedes generar las cápsulas cuando termine.'
                                : 'No hay una transcripción disponible para este video.'}
                          </p>
                        )
                      })()
                    )}
                    <Button
                      onClick={() => setModal({ capsula: null })}
                      disabled={sinMateriales || lleno || sinGuardar}
                      title={
                        bloqueoCambios ||
                        (lleno ? `Máximo ${data.maxCapsulas} cápsulas` : undefined)
                      }
                    >
                      <Plus />
                      Nueva cápsula
                    </Button>
                  </div>
                )}
              </div>

              {sinMateriales && editable && !lista.length ? (
                <EmptyState
                  icono={<FileUp />}
                  titulo="Primero sube el material"
                  descripcion="Las cápsulas se crean a partir de videos, PDF o presentaciones ya procesados."
                  accion={
                    <Button variante="outline" asChild>
                      <a href={`${base}/materiales`}>Ir a material</a>
                    </Button>
                  }
                />
              ) : !lista.length ? (
                <EmptyState
                  icono={<Layers />}
                  titulo="Todavía no hay cápsulas"
                  descripcion={
                    editable
                      ? 'Crea la primera cápsula para empezar a armar el recorrido.'
                      : 'Esta capacitación no tiene cápsulas.'
                  }
                  accion={
                    editable && (
                      <Button onClick={() => setModal({ capsula: null })}>
                        <Plus />
                        Crear la primera cápsula
                      </Button>
                    )
                  }
                />
              ) : (
                <DndContext
                  sensors={sensores}
                  collisionDetection={closestCenter}
                  modifiers={[restrictToVerticalAxis, restrictToParentElement]}
                  accessibility={{
                    announcements: anuncios,
                    screenReaderInstructions: {
                      draggable:
                        'Para mover la cápsula, pulsa Espacio o Enter, usa las flechas arriba y abajo y vuelve a pulsar Espacio o Enter para soltarla. Escape cancela.',
                    },
                  }}
                  onDragStart={({ active }: DragStartEvent) => setArrastrando(String(active.id))}
                  onDragEnd={alSoltar}
                  onDragCancel={() => setArrastrando(null)}
                >
                  <SortableContext items={orden} strategy={verticalListSortingStrategy}>
                    <ol className="flex flex-col gap-2 p-3">
                      {lista.map((c, i) => (
                        <FilaCapsula
                          key={c.id}
                          capsula={c}
                          numero={i + 1}
                          total={lista.length}
                          editable={editable}
                          movida={c.id !== guardado[i]}
                          onSubir={() => mover(c.id, -1)}
                          onBajar={() => mover(c.id, 1)}
                          onEditar={() =>
                            'texto' in c.contenido
                              ? window.location.assign(`${base}/revision#pantallas`)
                              : setModal({ capsula: c })
                          }
                          onEliminar={() => setBorrar(c)}
                          bloqueo={bloqueoCambios}
                          onVer={() =>
                            window.location.assign(
                              `${base}/capsulas/${c.id}/${c.tipo === 'JUEGO' ? 'juego' : 'texto' in c.contenido ? 'pantalla' : 'diapositivas'}`,
                            )
                          }
                        />
                      ))}
                    </ol>
                  </SortableContext>
                  {/* DEF-41: la tarjeta flotante va en un portal en <body>. Es position:
                      fixed, y un ancestro con backdrop-filter, filter o transform la
                      desplazaba (130 px bajo el puntero) y rompía el orden al soltar. El
                      envoltorio «contents» conserva la tipografía y los iconos de la app. */}
                  {createPortal(
                    <div className="ds-app contents">
                      <DragOverlay
                        dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.2, 0, 0, 1)' }}
                      >
                        {activa && (
                          <TarjetaCapsula capsula={activa} numero={posicion(activa.id)} flotando />
                        )}
                      </DragOverlay>
                    </div>,
                    document.body,
                  )}
                </DndContext>
              )}
            </section>

            <VistaGuardada capsulas={data.capsulas} sinGuardar={sinGuardar} base={base} />
          </div>

          <OrdenPreguntas
            cursoId={cursoId}
            capsulas={data.capsulas}
            base={base}
            editable={
              editable ||
              (sesion.role === 'ADMINISTRADOR_EMPRESA' && data.capacitacion.estado === 'PUBLISHED')
            }
          />

          {sinGuardar && (
            <div
              role="region"
              aria-label="Cambios de orden sin guardar"
              className="sticky bottom-4 z-10 flex flex-wrap items-center justify-between gap-3 rounded-ds-card bg-ds-surface px-5 py-3 shadow-ds-modal"
            >
              <p className="text-sm text-ds-text">
                <span
                  className="mr-2 inline-block size-2 rounded-full bg-ds-accent align-middle"
                  aria-hidden
                />
                Cambiaste el orden de las cápsulas. El trabajador no lo verá hasta que lo guardes.
              </p>
              <div className="flex gap-3">
                <Button variante="ghost" onClick={() => setOrden(guardado)} disabled={guardando}>
                  Descartar
                </Button>
                <Button onClick={() => void guardarOrden()} cargando={guardando}>
                  Guardar orden
                </Button>
              </div>
            </div>
          )}
        </>
      )}

      {modal && data && (
        <CapsulaModal
          cursoId={cursoId}
          datos={data}
          capsula={modal.capsula}
          onCerrar={() => setModal(null)}
          onGuardado={(r, creada) => {
            aplicar(r)
            setModal(null)
            notify.success(creada ? 'Cápsula agregada al recorrido' : 'Cápsula actualizada')
          }}
          onConflicto={async (e) => {
            setModal(null)
            await conflicto(e, 'No se pudo guardar la cápsula.')
          }}
        />
      )}
      <ConfirmDialog
        abierto={!!borrar}
        titulo="¿Eliminar la cápsula?"
        textoConfirmar={ancladas ? 'Eliminar y conservar preguntas' : 'Eliminar'}
        destructiva
        cargando={borrando}
        onConfirmar={() => void eliminar()}
        onCerrar={() => {
          setBorrar(null)
          setAncladas(null)
        }}
      >
        <p>
          Se quitará «{borrar?.titulo}» del recorrido y las siguientes cápsulas subirán una
          posición. El material no se elimina.
        </p>
        {ancladas && (
          <p className="mt-2 font-medium text-ds-text">
            Esta cápsula tiene {ancladas === 1 ? 'una pregunta' : `${ancladas} preguntas`} dentro
            del video. Al eliminarla, {ancladas === 1 ? 'quedará' : 'quedarán'} solo en el banco de
            preguntas.
          </p>
        )}
      </ConfirmDialog>
    </AdminLayout>
  )
}

function TarjetaCapsula({
  capsula,
  numero,
  flotando,
  asa,
  acciones,
  movida,
}: {
  capsula: CapsulaDto
  numero: number
  flotando?: boolean
  asa?: React.ReactNode
  acciones?: React.ReactNode
  movida?: boolean
}) {
  const tipo = TIPOS[capsula.tipo]
  const Icono = tipo.icono
  return (
    <div
      className={cn(
        'flex items-center gap-3 rounded-ds-card border bg-ds-surface px-3 py-3 transition-shadow',
        flotando
          ? 'cursor-grabbing border-ds-accent shadow-ds-modal ring-2 ring-ds-accent/20'
          : 'border-ds-border hover:border-ds-input-border',
        movida && !flotando && 'border-ds-accent/50 bg-ds-accent-subtle/30',
      )}
    >
      {asa}
      <span
        className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground tabular-nums"
        aria-hidden
      >
        {numero}
      </span>
      <span
        className={cn(
          'flex size-10 shrink-0 items-center justify-center rounded-ds-control [&_svg]:size-5',
          tipo.clase,
        )}
        aria-hidden
      >
        <Icono />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-ds-text">{capsula.titulo}</p>
        <p className="mt-0.5 truncate text-xs text-ds-text-secondary">
          <span className="font-medium">{tipo.nombre}</span> · {resumen(capsula)}
          {capsula.material ? ` · ${capsula.material.nombre}` : ''}
        </p>
      </div>
      {movida && !flotando && (
        <span className="hidden rounded-ds-control bg-ds-accent-subtle px-2 py-1 text-xs text-ds-accent sm:inline">
          Movida
        </span>
      )}
      {acciones}
    </div>
  )
}

function FilaCapsula({
  capsula,
  numero,
  total,
  editable,
  movida,
  bloqueo,
  onSubir,
  onBajar,
  onEditar,
  onEliminar,
  onVer,
}: {
  capsula: CapsulaDto
  numero: number
  total: number
  editable: boolean
  movida: boolean
  bloqueo: string | false
  onSubir: () => void
  onBajar: () => void
  onEditar: () => void
  onEliminar: () => void
  onVer: () => void
}) {
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: capsula.id, disabled: !editable })
  return (
    <li
      id={`capsula-${capsula.id}`}
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn('list-none', isDragging && 'opacity-40')}
    >
      <TarjetaCapsula
        capsula={capsula}
        numero={numero}
        movida={movida}
        asa={
          <>
            {capsula.tipo === 'JUEGO' && (
              <button
                type="button"
                className="shrink-0 px-2 py-2 text-sm text-ds-accent hover:underline"
                onClick={onVer}
              >
                Configurar juego
              </button>
            )}
            {editable && (
              <button
                ref={setActivatorNodeRef}
                type="button"
                {...attributes}
                {...listeners}
                aria-label={`Mover «${capsula.titulo}», posición ${numero} de ${total}`}
                className="flex h-10 w-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text focus-visible:outline-2 focus-visible:outline-ds-accent active:cursor-grabbing"
              >
                <GripVertical className="size-4" aria-hidden />
              </button>
            )}
          </>
        }
        acciones={
          editable && (
            <ActionMenu
              etiqueta={`Acciones de «${capsula.titulo}»`}
              acciones={[
                {
                  etiqueta: 'Subir',
                  icono: <ArrowUp />,
                  onSeleccionar: onSubir,
                  deshabilitada: numero === 1 && 'Ya es la primera',
                },
                {
                  etiqueta: 'Bajar',
                  icono: <ArrowDown />,
                  onSeleccionar: onBajar,
                  deshabilitada: numero === total && 'Ya es la última',
                },
                ...(capsula.tipo === 'DIAPOSITIVAS'
                  ? [
                      {
                        etiqueta:
                          'texto' in capsula.contenido ? 'Ver pantalla' : 'Ver diapositivas',
                        icono: <Eye />,
                        onSeleccionar: onVer,
                      },
                    ]
                  : []),
                {
                  etiqueta: 'Editar',
                  icono: <Pencil />,
                  onSeleccionar: onEditar,
                  deshabilitada: bloqueo,
                },
                {
                  etiqueta: 'Eliminar',
                  icono: <Trash2 />,
                  onSeleccionar: onEliminar,
                  destructiva: true,
                  deshabilitada: bloqueo,
                },
              ]}
            />
          )
        }
      />
    </li>
  )
}

/** Resumen del orden ya guardado: lo que hoy vería el trabajador. */
function VistaGuardada({
  capsulas,
  sinGuardar,
  base,
}: {
  capsulas: CapsulaDto[]
  sinGuardar: boolean
  base: string
}) {
  return (
    <aside
      aria-labelledby="titulo-vista"
      className="rounded-ds-card bg-ds-surface p-5 xl:sticky xl:top-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="titulo-vista" className="font-semibold text-ds-text">
          Así lo verá el trabajador
        </h2>
        {sinGuardar && (
          <span className="rounded-ds-control bg-ds-accent-subtle px-2 py-0.5 text-xs text-ds-accent">
            Sin guardar
          </span>
        )}
      </div>
      <p className="mt-1 text-xs text-ds-text-secondary">Orden guardado actualmente.</p>
      {!capsulas.length ? (
        <p className="mt-5 text-sm text-ds-text-secondary">Aún no hay pasos.</p>
      ) : (
        <ol className="relative mt-5 flex flex-col gap-4 before:absolute before:bottom-3 before:left-[11px] before:top-3 before:w-px before:bg-ds-border">
          {capsulas.map((c) => {
            const Icono = TIPOS[c.tipo].icono
            return (
              <li key={c.id} className="relative flex gap-3">
                <span className="relative z-[1] flex size-6 shrink-0 items-center justify-center rounded-full border border-ds-border bg-ds-surface text-[11px] font-semibold text-ds-text tabular-nums">
                  {c.orden}
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1.5 truncate text-sm text-ds-text">
                    <Icono className="size-3.5 shrink-0 text-ds-text-secondary" aria-hidden />
                    {c.titulo}
                  </p>
                  <p className="truncate text-xs text-ds-text-secondary">{resumen(c)}</p>
                </div>
              </li>
            )
          })}
        </ol>
      )}
      <Button variante="secondary" bloque className="mt-5" asChild>
        <a href={`${base}/vista-previa`}>
          <Eye />
          Abrir vista previa
        </a>
      </Button>
    </aside>
  )
}
