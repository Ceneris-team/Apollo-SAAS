import { useCallback, useEffect, useMemo, useState, type KeyboardEvent } from 'react'
import {
  Archive,
  ArrowLeft,
  Check,
  Clapperboard,
  Copy,
  Lock,
  Pencil,
  Plus,
  Presentation,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react'
import type { PreguntaDto, PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { ActionMenu } from '../../shared/components/ui/ActionMenu'
import { Button } from '../../shared/components/ui/Button'
import { EmptyState } from '../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../shared/components/ui/Dialogs'
import { Alerta } from '../../shared/components/ui/Field'
import { claseControl } from '../../shared/components/ui/estilos'
import { cn } from '../../shared/lib/cn'
import { obtenerUsuarioSesion } from '../../shared/lib/sesion'
import { notify } from '../../shared/lib/toast'
import { CabeceraCapacitacion } from '../admin/capacitaciones/CabeceraCapacitacion'
import { AmpliarContenidoIa } from '../admin/capacitaciones/AmpliarContenidoIa'
import { EditorPregunta } from './EditorPregunta'
import { PanelFuentePregunta } from './PanelFuentePregunta'
import { TarjetaPregunta } from './TarjetaPregunta'
import { ErrorApi, preguntasApi, tiempoCorto, TIPOS_PREGUNTA } from './preguntas'

type Filtro = 'todas' | 'ia' | 'video' | 'banco'
type PestanaDetalle = 'pregunta' | 'fuente'

const mensaje = (e: unknown, alterno: string) => (e instanceof Error ? e.message : alterno)

/** HU-25 & HU-26: banco de preguntas con revisión por pregunta, evidencia de fuente y regeneración IA. */
export function PreguntasPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'SUPERVISOR' || sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const rol = (sesion?.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA') ?? 'SUPERVISOR'

  const [data, setData] = useState<PreguntasDto | null>(null)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState<Filtro>(() =>
    new URLSearchParams(window.location.search).get('filtro') === 'banco' ? 'banco' : 'todas',
  )
  const [capsulaInicial, setCapsulaInicial] = useState(() =>
    new URLSearchParams(window.location.search).get('capsula'),
  )
  const [seleccionadaId, setSeleccionadaId] = useState<string | null>(null)
  const [drawerAbierto, setDrawerAbierto] = useState(false)
  const [pestana, setPestana] = useState<PestanaDetalle>('pregunta')
  const [creandoNueva, setCreandoNueva] = useState(() => Boolean(capsulaInicial))
  const [editandoInline, setEditandoInline] = useState(false)
  const [borrar, setBorrar] = useState<PreguntaDto | null>(null)
  const [ocupado, setOcupado] = useState(false)

  // Estado de regeneración (HU-25)
  const [popoverRegenerar, setPopoverRegenerar] = useState(false)
  const [instruccion, setInstruccion] = useState('')
  const [regenerando, setRegenerando] = useState(false)
  const [comparacion, setComparacion] = useState<{
    antes: PreguntaDto
    despues: PreguntaDto
  } | null>(null)

  const cargar = useCallback(async () => {
    try {
      setError('')
      setData(await preguntasApi<PreguntasDto>(cursoId))
    } catch (e) {
      setError(mensaje(e, 'No se pudo cargar el banco de preguntas.'))
    }
  }, [cursoId])

  useEffect(() => {
    if (permitido) void cargar()
  }, [permitido, cargar])

  const capsulas = useMemo(
    () =>
      new Map(
        [
          ...(data?.capsulasVideo ?? []),
          ...(data?.capsulasPantalla ?? []),
          ...(data?.capsulasDiapositivas ?? []),
        ].map((c) => [c.id, c]),
      ),
    [data],
  )

  const lista = useMemo(
    () =>
      (data?.preguntas ?? []).filter((p) => {
        if (filtro === 'ia') return p.origen === 'IA'
        if (filtro === 'video') return !!p.capsulaId && p.segundo !== null
        if (filtro === 'banco') return !p.capsulaId
        return true
      }),
    [data?.preguntas, filtro],
  )

  useEffect(() => {
    if (!lista.length) {
      setSeleccionadaId(null)
      return
    }
    if (!seleccionadaId || !lista.some((p) => p.id === seleccionadaId)) {
      setSeleccionadaId(lista[0].id)
    }
  }, [lista, seleccionadaId])

  const seleccionada = useMemo(
    () => (data?.preguntas ?? []).find((p) => p.id === seleccionadaId) ?? null,
    [data?.preguntas, seleccionadaId],
  )

  const enVideo = data?.preguntas.filter((p) => p.capsulaId && p.segundo !== null).length ?? 0
  const deIa = data?.preguntas.filter((p) => p.origen === 'IA').length ?? 0
  const revisadas = data?.preguntas.filter((p) => p.revisada).length ?? 0
  const editable = !!data?.capacitacion.editable
  const lleno = !!data && data.preguntas.length >= data.limites.maxPreguntas

  function seleccionarPregunta(id: string) {
    setSeleccionadaId(id)
    setEditandoInline(false)
    setPopoverRegenerar(false)
    setComparacion(null)
    setDrawerAbierto(true)
  }

  function manejarTecladoLista(e: KeyboardEvent<HTMLOListElement>) {
    if (!lista.length) return
    const idx = lista.findIndex((p) => p.id === seleccionadaId)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      const siguiente = lista[Math.min(lista.length - 1, idx + 1)]
      if (siguiente) seleccionarPregunta(siguiente.id)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      const anterior = lista[Math.max(0, idx - 1)]
      if (anterior) seleccionarPregunta(anterior.id)
    } else if (e.key === 'Enter' && e.target === e.currentTarget && seleccionadaId) {
      e.preventDefault()
      setDrawerAbierto(true)
    }
  }

  useEffect(() => {
    if (!drawerAbierto) return
    const alPresionar = (e: globalThis.KeyboardEvent) => {
      if (e.key !== 'Escape' || borrar) return
      if (popoverRegenerar) {
        setPopoverRegenerar(false)
        return
      }
      setDrawerAbierto(false)
    }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [drawerAbierto, borrar, popoverRegenerar])

  async function conflicto(e: unknown, alterno: string) {
    if (e instanceof ErrorApi && e.status === 409) {
      await cargar()
      notify.error('El banco cambió', {
        message:
          'Alguien lo modificó en otra pestaña o la capacitación ya no es editable. Cargamos la versión más reciente; revisa y vuelve a intentarlo.',
      })
    } else notify.error(alterno, { message: mensaje(e, alterno) })
  }

  async function duplicar(p: PreguntaDto) {
    if (!data) return
    setOcupado(true)
    try {
      setData(
        await preguntasApi<PreguntasDto>(
          cursoId,
          `${p.id}/duplicar?version=${data.version}`,
          'POST',
        ),
      )
      notify.success('Pregunta duplicada', 'La copia quedó al final del banco, fuera del video.')
    } catch (e) {
      await conflicto(e, 'No se pudo duplicar la pregunta.')
    } finally {
      setOcupado(false)
    }
  }

  async function eliminar() {
    if (!data || !borrar) return
    setOcupado(true)
    try {
      const res = await preguntasApi<PreguntasDto>(
        cursoId,
        `${borrar.id}?version=${data.version}`,
        'DELETE',
      )
      setData(res)
      notify.success('Pregunta eliminada')
      setBorrar(null)
      setEditandoInline(false)
      setComparacion(null)
      if (seleccionadaId === borrar.id) setDrawerAbierto(false)
    } catch (e) {
      setBorrar(null)
      await conflicto(e, 'No se pudo eliminar la pregunta.')
    } finally {
      setOcupado(false)
    }
  }

  async function toggleRevisada(p: PreguntaDto) {
    if (!editable) return
    const siguiente = !p.revisada
    setData((prev) =>
      prev
        ? {
            ...prev,
            preguntas: prev.preguntas.map((item) =>
              item.id === p.id ? { ...item, revisada: siguiente } : item,
            ),
          }
        : prev,
    )
    try {
      await preguntasApi(cursoId, `${p.id}/revisar`, 'PATCH', { revisada: siguiente })
    } catch (e) {
      setData((prev) =>
        prev
          ? {
              ...prev,
              preguntas: prev.preguntas.map((item) =>
                item.id === p.id ? { ...item, revisada: p.revisada } : item,
              ),
            }
          : prev,
      )
      notify.error('No se pudo actualizar el estado de revisión', {
        message: mensaje(e, 'Inténtalo de nuevo.'),
      })
    }
  }

  async function regenerar() {
    if (!data || !seleccionada) return
    const antes = seleccionada
    setRegenerando(true)
    setPopoverRegenerar(false)
    setEditandoInline(false)
    setPestana('pregunta')
    try {
      const res = await preguntasApi<PreguntasDto>(
        cursoId,
        `${seleccionada.id}/regenerar`,
        'POST',
        {
          version: data.version,
          ...(instruccion.trim() ? { instruccion: instruccion.trim() } : {}),
        },
      )
      setData(res)
      setInstruccion('')
      const despues = res.preguntas.find((item) => item.id === antes.id) ?? null
      if (despues) setComparacion({ antes, despues })
      notify.success('Pregunta regenerada', 'Revisa la nueva versión y decide si la conservas.')
    } catch (e) {
      await conflicto(e, 'No se pudo regenerar la pregunta.')
    } finally {
      setRegenerando(false)
    }
  }

  async function volverALaAnterior() {
    if (!data || !comparacion) return
    const { antes } = comparacion
    setOcupado(true)
    try {
      const cuerpoRestore =
        antes.tipo === 'VERDADERO_FALSO'
          ? {
              tipo: antes.tipo,
              enunciado: antes.enunciado,
              esVerdadera: !!antes.opciones.find((o) => o.id === 'v')?.correcta,
              explicacion: antes.explicacion,
              capsulaId: antes.capsulaId,
              segundo: antes.segundo,
              version: data.version,
            }
          : {
              tipo: antes.tipo,
              enunciado: antes.enunciado,
              opciones: antes.opciones.map((o) => ({ texto: o.texto, correcta: o.correcta })),
              explicacion: antes.explicacion,
              capsulaId: antes.capsulaId,
              segundo: antes.segundo,
              version: data.version,
            }
      const res = await preguntasApi<PreguntasDto>(cursoId, antes.id, 'PUT', cuerpoRestore)
      setData(res)
      setComparacion(null)
      notify.success('Se restauró la pregunta anterior')
    } catch (e) {
      await conflicto(e, 'No se pudo restaurar la pregunta anterior.')
    } finally {
      setOcupado(false)
    }
  }

  if (!permitido)
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para editar preguntas.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )

  const puedeRegenerar =
    editable &&
    !!seleccionada &&
    seleccionada.origen === 'IA' &&
    seleccionada.fuente?.tipo !== 'MANUAL' &&
    seleccionada.fuente?.tipo !== 'IA_SIN_FUENTE' &&
    data?.iaDisponible !== false

  const motivoNoRegenerar = !editable
    ? 'La capacitación está en modo lectura.'
    : seleccionada?.origen !== 'IA'
      ? 'Solo aplica a preguntas generadas por la IA.'
      : seleccionada?.fuente?.tipo === 'MANUAL' || seleccionada?.fuente?.tipo === 'IA_SIN_FUENTE'
        ? 'Esta pregunta no tiene una fuente asociada.'
        : data?.iaDisponible === false
          ? data.iaMotivo || 'La IA no está configurada.'
          : undefined

  return (
    <AdminLayout rol={rol} modulo="Preguntas de la capacitación">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual="preguntas"
        titulo={data?.capacitacion.titulo ?? 'Preguntas'}
        descripcion="Revisa de dónde salió cada pregunta, edita o regenera solo la que no te convenza antes de publicar."
      />
      {error && <Alerta>{error}</Alerta>}
      {!data ? (
        !error && (
          <p role="status" className="text-sm text-ds-text-secondary">
            Cargando preguntas…
          </p>
        )
      ) : (
        <>
          {!editable && (
            <p className="flex items-center gap-2 rounded-ds-control bg-ds-secondary px-4 py-3 text-sm text-ds-text-secondary">
              <Lock className="size-4 shrink-0" aria-hidden />
              La capacitación está en revisión o aprobada: las preguntas se muestran en modo
              lectura.
            </p>
          )}

          {editable && (
            <AmpliarContenidoIa
              cursoId={cursoId}
              modo="PREGUNTAS"
              onCompletado={cargar}
              disabled={creandoNueva || editandoInline || ocupado || regenerando}
            />
          )}
          {creandoNueva && editable ? (
            <EditorPregunta
              key="nueva"
              cursoId={cursoId}
              datos={data}
              pregunta={null}
              capsulaInicial={capsulaInicial ?? undefined}
              onCancelar={() => {
                setCreandoNueva(false)
                setCapsulaInicial(null)
              }}
              onGuardado={(r) => {
                setData(r)
                notify.success('Pregunta guardada en el banco')
                setCreandoNueva(false)
                setCapsulaInicial(null)
                const ultima = r.preguntas[r.preguntas.length - 1]
                if (ultima) setSeleccionadaId(ultima.id)
              }}
              onConflicto={async (e) => {
                setCreandoNueva(false)
                setCapsulaInicial(null)
                await conflicto(e, 'No se pudo guardar la pregunta.')
              }}
            />
          ) : (
            <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_420px] xl:grid-cols-[minmax(0,1fr)_460px]">
              {/* Columna izquierda: listado del banco */}
              <section aria-labelledby="titulo-banco" className="rounded-ds-card bg-ds-surface">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-border px-5 py-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <h2 id="titulo-banco" className="font-semibold text-ds-text">
                        Preguntas{' '}
                        <span className="font-normal text-ds-text-secondary tabular-nums">
                          ({data.preguntas.length}/{data.limites.maxPreguntas})
                        </span>
                      </h2>
                      {data.preguntas.length > 0 && (
                        <span className="rounded-full bg-ds-secondary px-2.5 py-0.5 text-xs font-medium text-ds-text-secondary tabular-nums">
                          {revisadas} de {data.preguntas.length} revisadas
                        </span>
                      )}
                    </div>
                    {data.preguntas.length > 0 && (
                      <p className="mt-0.5 text-xs text-ds-text-secondary">
                        {deIa} de IA · {enVideo} en el video · {data.preguntas.length - enVideo} en
                        banco/diapositivas
                      </p>
                    )}
                  </div>
                  {editable && (
                    <Button
                      onClick={() => setCreandoNueva(true)}
                      disabled={lleno}
                      title={lleno ? `Máximo ${data.limites.maxPreguntas} preguntas` : undefined}
                    >
                      <Plus />
                      Agregar pregunta
                    </Button>
                  )}
                </div>

                {data.preguntas.length > 0 && (
                  <div className="border-b border-ds-border px-5 py-3">
                    <div
                      role="tablist"
                      aria-label="Filtrar preguntas"
                      className="inline-flex flex-wrap gap-1 rounded-full bg-ds-secondary p-1"
                    >
                      {(
                        [
                          { id: 'todas', label: 'Todas' },
                          { id: 'ia', label: 'Generadas por IA' },
                          { id: 'video', label: 'En el video' },
                          { id: 'banco', label: 'Solo banco' },
                        ] as { id: Filtro; label: string }[]
                      ).map((f) => (
                        <button
                          key={f.id}
                          role="tab"
                          type="button"
                          aria-selected={filtro === f.id}
                          onClick={() => setFiltro(f.id)}
                          className={cn(
                            'min-h-[36px] rounded-full px-3.5 text-[13px] font-medium transition-colors motion-reduce:transition-none',
                            filtro === f.id
                              ? 'bg-strong text-strong-foreground'
                              : 'text-ds-text-secondary hover:text-ds-text',
                          )}
                        >
                          {f.label}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {!data.preguntas.length ? (
                  <EmptyState
                    icono={<Sparkles />}
                    titulo="Todavía no hay preguntas"
                    descripcion={
                      editable
                        ? 'Crea la primera: puede quedar en el banco o aparecer en un momento del video.'
                        : 'Esta capacitación no tiene preguntas.'
                    }
                    accion={
                      editable && (
                        <Button onClick={() => setCreandoNueva(true)}>
                          <Plus />
                          Agregar la primera pregunta
                        </Button>
                      )
                    }
                  />
                ) : !lista.length ? (
                  <p className="px-5 py-10 text-center text-sm text-ds-text-secondary">
                    No hay preguntas con este filtro.
                  </p>
                ) : (
                  <ol
                    aria-label="Lista de preguntas"
                    tabIndex={0}
                    onKeyDown={manejarTecladoLista}
                    className="flex flex-col divide-y divide-ds-border focus:outline-none"
                  >
                    {lista.map((p) => {
                      const tipo = TIPOS_PREGUNTA[p.tipo]
                      const Icono = tipo.icono
                      const capsula = p.capsulaId ? capsulas.get(p.capsulaId) : null
                      const correctas = p.opciones.filter((o) => o.correcta).map((o) => o.texto)
                      const activa = p.id === seleccionadaId
                      const esDiapositiva = p.fuente?.tipo === 'DIAPOSITIVA'
                      return (
                        <li
                          key={p.id}
                          className={cn(
                            'flex items-start gap-3 px-5 py-4 transition-colors motion-reduce:transition-none',
                            activa ? 'bg-accent/55' : 'hover:bg-ds-secondary/70',
                          )}
                        >
                          <button
                            type="button"
                            onClick={() => seleccionarPregunta(p.id)}
                            aria-current={activa ? 'true' : undefined}
                            className="flex min-w-0 flex-1 items-start gap-3 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                          >
                            <span
                              className={cn(
                                'mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold tabular-nums',
                                activa
                                  ? 'bg-strong text-strong-foreground'
                                  : 'bg-ds-secondary text-ds-text',
                              )}
                              aria-hidden
                            >
                              {p.orden}
                            </span>
                            <div className="min-w-0 flex-1">
                              <p className="break-words text-sm font-medium text-ds-text">
                                {p.enunciado}
                              </p>
                              <p className="mt-1 truncate text-xs text-ds-text-secondary">
                                Correcta{correctas.length > 1 ? 's' : ''}: {correctas.join(' · ')}
                              </p>
                              <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
                                <span className="flex items-center gap-1 rounded-full bg-ds-secondary px-2.5 py-0.5 text-ds-text-secondary">
                                  <Icono className="size-3" aria-hidden />
                                  {tipo.corto}
                                </span>
                                {esDiapositiva ? (
                                  <span className="flex items-center gap-1 rounded-full bg-ds-accent-subtle px-2.5 py-0.5 text-ds-accent">
                                    <Presentation className="size-3" aria-hidden />
                                    {p.fuente?.etiqueta ?? capsula?.titulo ?? 'Diapositiva'}
                                  </span>
                                ) : capsula ? (
                                  <span className="flex items-center gap-1 rounded-full bg-ds-accent-subtle px-2.5 py-0.5 text-ds-accent">
                                    <Clapperboard className="size-3" aria-hidden />
                                    {capsula.titulo}
                                    {p.segundo !== null
                                      ? ` · ${tiempoCorto(p.segundo)}`
                                      : 'inicioSeg' in capsula
                                        ? ' · Video (sin minuto asignado)'
                                        : ' · Pantalla'}
                                  </span>
                                ) : (
                                  <span className="flex items-center gap-1 rounded-full bg-ds-secondary px-2.5 py-0.5 text-ds-text-secondary">
                                    <Archive className="size-3" aria-hidden />
                                    Solo banco
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    'rounded-full px-2.5 py-0.5 font-medium',
                                    p.origen === 'IA'
                                      ? 'bg-ds-accent-subtle text-ds-accent'
                                      : 'bg-ds-secondary text-ds-text-secondary',
                                  )}
                                >
                                  {p.origen === 'IA' ? 'IA' : 'Manual'}
                                </span>
                                {p.revisada && (
                                  <span className="flex items-center gap-1 rounded-full bg-ds-active-bg px-2.5 py-0.5 font-medium text-ds-active">
                                    <Check className="size-3" aria-hidden />
                                    Revisada
                                  </span>
                                )}
                              </div>
                            </div>
                          </button>

                          {editable && (
                            <ActionMenu
                              etiqueta={`Acciones de la pregunta ${p.orden}`}
                              acciones={[
                                {
                                  etiqueta: 'Editar',
                                  icono: <Pencil />,
                                  onSeleccionar: () => {
                                    seleccionarPregunta(p.id)
                                    setPestana('pregunta')
                                    setEditandoInline(true)
                                  },
                                },
                                {
                                  etiqueta: 'Duplicar',
                                  icono: <Copy />,
                                  onSeleccionar: () => void duplicar(p),
                                  deshabilitada: ocupado
                                    ? 'Espera a que termine la acción anterior'
                                    : lleno && `Máximo ${data.limites.maxPreguntas} preguntas`,
                                },
                                {
                                  etiqueta: 'Eliminar',
                                  icono: <Trash2 />,
                                  onSeleccionar: () => setBorrar(p),
                                  destructiva: true,
                                },
                              ]}
                            />
                          )}
                        </li>
                      )
                    })}
                  </ol>
                )}
              </section>

              {/* Columna derecha: detalle sticky en >=1024px, drawer en <1024px */}
              {seleccionada && (
                <aside
                  aria-label={`Detalle de la pregunta ${seleccionada.orden}`}
                  className={cn(
                    'lg:sticky lg:top-4',
                    drawerAbierto
                      ? 'fixed inset-0 z-50 overflow-y-auto bg-ds-bg p-4 motion-safe:animate-in motion-safe:fade-in-0 motion-safe:duration-200 lg:static lg:z-auto lg:overflow-visible lg:bg-transparent lg:p-0'
                      : 'hidden lg:block',
                  )}
                >
                  <div className="space-y-4 rounded-ds-card bg-ds-surface p-5">
                    <div className="flex items-center justify-between gap-2 lg:hidden">
                      <button
                        type="button"
                        onClick={() => setDrawerAbierto(false)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-ds-secondary px-4 text-sm font-medium text-ds-text"
                      >
                        <ArrowLeft className="size-4" aria-hidden />
                        Volver a la lista
                      </button>
                      <button
                        type="button"
                        aria-label="Cerrar detalle"
                        onClick={() => setDrawerAbierto(false)}
                        className="flex size-11 items-center justify-center rounded-full bg-ds-secondary text-ds-text"
                      >
                        <X className="size-5" aria-hidden />
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-base font-semibold text-ds-text tabular-nums">
                          Pregunta {seleccionada.orden}
                        </span>
                        <span
                          className={cn(
                            'rounded-full px-2.5 py-0.5 text-xs font-medium',
                            seleccionada.origen === 'IA'
                              ? 'bg-ds-accent-subtle text-ds-accent'
                              : 'bg-ds-secondary text-ds-text-secondary',
                          )}
                        >
                          {seleccionada.origen === 'IA' ? 'IA' : 'Manual'}
                        </span>
                        {(seleccionada.regeneraciones ?? 0) > 0 && (
                          <span className="rounded-full bg-ds-secondary px-2.5 py-0.5 text-xs text-ds-text-secondary">
                            Regenerada {seleccionada.regeneraciones}×
                          </span>
                        )}
                      </div>

                      {editable ? (
                        <button
                          type="button"
                          onClick={() => void toggleRevisada(seleccionada)}
                          className={cn(
                            'inline-flex min-h-[44px] items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition-colors motion-reduce:transition-none',
                            seleccionada.revisada
                              ? 'bg-ds-active-bg text-ds-active'
                              : 'bg-ds-secondary text-ds-text-secondary hover:text-ds-text',
                          )}
                        >
                          <Check className="size-3.5" aria-hidden />
                          {seleccionada.revisada ? 'Revisada' : 'Marcar revisada'}
                        </button>
                      ) : (
                        seleccionada.revisada && (
                          <span className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-ds-active-bg px-3.5 text-xs font-medium text-ds-active">
                            <Check className="size-3.5" aria-hidden />
                            Revisada
                          </span>
                        )
                      )}
                    </div>

                    {/* Barra de acciones sobre esta única pregunta (CA2) */}
                    {editable && (
                      <div className="flex flex-wrap items-center gap-2 border-y border-ds-border py-3">
                        <Button
                          variante="secondary"
                          onClick={() => {
                            setPestana('pregunta')
                            setEditandoInline((v) => !v)
                            setPopoverRegenerar(false)
                          }}
                          disabled={regenerando || ocupado}
                        >
                          <Pencil className="size-4" aria-hidden />
                          {editandoInline ? 'Ver pregunta' : 'Editar'}
                        </Button>

                        {seleccionada.origen === 'IA' && (
                          <Button
                            variante="secondary"
                            onClick={() => {
                              setPopoverRegenerar((v) => !v)
                              setEditandoInline(false)
                            }}
                            disabled={!puedeRegenerar || regenerando || ocupado}
                            title={motivoNoRegenerar}
                          >
                            <RefreshCw
                              className={cn('size-4', regenerando && 'animate-spin')}
                              aria-hidden
                            />
                            Regenerar
                          </Button>
                        )}

                        <Button
                          variante="ghost"
                          onClick={() => setBorrar(seleccionada)}
                          disabled={regenerando || ocupado}
                          aria-label={`Eliminar pregunta ${seleccionada.orden}`}
                          className="ml-auto text-ds-danger hover:bg-ds-danger-bg"
                        >
                          <Trash2 className="size-4" aria-hidden />
                          Eliminar
                        </Button>
                      </div>
                    )}

                    {seleccionada.origen === 'IA' && motivoNoRegenerar && editable && (
                      <p className="text-xs text-ds-text-secondary">{motivoNoRegenerar}</p>
                    )}

                    {/* Popover / panel inline para instrucción opcional al regenerar */}
                    {popoverRegenerar && editable && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault()
                          void regenerar()
                        }}
                        className="space-y-3 rounded-[14px] bg-ds-secondary p-3.5"
                      >
                        <label
                          htmlFor="instruccion-regenerar"
                          className="block text-xs font-semibold text-ds-text"
                        >
                          Instrucción opcional para la IA
                        </label>
                        <input
                          id="instruccion-regenerar"
                          type="text"
                          value={instruccion}
                          maxLength={300}
                          onChange={(e) => setInstruccion(e.target.value)}
                          placeholder="Ej. hazla más difícil o enfócate en el paso de verificación"
                          className={claseControl}
                        />
                        <div className="flex flex-wrap justify-end gap-2">
                          <Button
                            variante="ghost"
                            onClick={() => setPopoverRegenerar(false)}
                            disabled={regenerando}
                          >
                            Cancelar
                          </Button>
                          <Button type="submit" cargando={regenerando}>
                            Regenerar pregunta
                          </Button>
                        </div>
                      </form>
                    )}

                    {/* Tabs Pregunta / Fuente */}
                    <div
                      role="tablist"
                      aria-label="Vista del detalle"
                      className="inline-flex gap-1 rounded-full bg-ds-secondary p-1"
                    >
                      {(
                        [
                          { id: 'pregunta', label: 'Pregunta' },
                          { id: 'fuente', label: 'Fuente' },
                        ] as { id: PestanaDetalle; label: string }[]
                      ).map((t) => (
                        <button
                          key={t.id}
                          role="tab"
                          type="button"
                          aria-selected={pestana === t.id}
                          onClick={() => setPestana(t.id)}
                          className={cn(
                            'min-h-[36px] rounded-full px-4 text-[13px] font-medium transition-colors motion-reduce:transition-none',
                            pestana === t.id
                              ? 'bg-strong text-strong-foreground'
                              : 'text-ds-text-secondary hover:text-ds-text',
                          )}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>

                    {pestana === 'fuente' ? (
                      <PanelFuentePregunta cursoId={cursoId} rol={rol} pregunta={seleccionada} />
                    ) : regenerando ? (
                      <div
                        aria-busy="true"
                        aria-label="Regenerando pregunta"
                        className="min-h-[260px] space-y-3 rounded-[14px] bg-ds-secondary p-4"
                      >
                        <div className="h-4 w-28 animate-pulse rounded-full bg-ds-border" />
                        <div className="h-6 w-full animate-pulse rounded-[10px] bg-ds-border" />
                        <div className="h-11 w-full animate-pulse rounded-full bg-ds-border" />
                        <div className="h-11 w-full animate-pulse rounded-full bg-ds-border" />
                        <div className="h-14 w-full animate-pulse rounded-[10px] bg-ds-border" />
                      </div>
                    ) : comparacion && comparacion.despues.id === seleccionada.id ? (
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] bg-ds-accent-subtle px-3.5 py-2.5 text-xs text-ds-accent">
                          <span className="font-medium">
                            Nueva versión generada. ¿La conservas?
                          </span>
                          <div className="flex flex-wrap gap-2">
                            <Button
                              variante="secondary"
                              onClick={() => void volverALaAnterior()}
                              disabled={ocupado}
                            >
                              <RotateCcw className="size-3.5" aria-hidden />
                              Volver a la anterior
                            </Button>
                            <Button onClick={() => setComparacion(null)} disabled={ocupado}>
                              <Check className="size-3.5" aria-hidden />
                              Conservar la nueva
                            </Button>
                          </div>
                        </div>

                        <div>
                          <p className="mb-1.5 text-xs font-semibold text-ds-text">Nueva</p>
                          <TarjetaPregunta modo="vista" pregunta={comparacion.despues} />
                        </div>

                        <div className="opacity-75">
                          <p className="mb-1.5 text-xs font-semibold text-ds-text-secondary">
                            Anterior
                          </p>
                          <TarjetaPregunta modo="vista" pregunta={comparacion.antes} />
                        </div>
                      </div>
                    ) : editandoInline && editable ? (
                      <EditorPregunta
                        key={seleccionada.id}
                        cursoId={cursoId}
                        datos={data}
                        pregunta={seleccionada}
                        compacto
                        onCancelar={() => setEditandoInline(false)}
                        onGuardado={(r) => {
                          setData(r)
                          notify.success('Pregunta actualizada')
                          setEditandoInline(false)
                        }}
                        onConflicto={async (e) => {
                          setEditandoInline(false)
                          await conflicto(e, 'No se pudo guardar la pregunta.')
                        }}
                      />
                    ) : (
                      <TarjetaPregunta
                        key={seleccionada.id}
                        modo="vista"
                        pregunta={seleccionada}
                        className="bg-ds-secondary"
                      />
                    )}
                  </div>
                </aside>
              )}
            </div>
          )}
        </>
      )}

      <ConfirmDialog
        abierto={!!borrar}
        titulo="¿Eliminar la pregunta?"
        textoConfirmar="Eliminar"
        destructiva
        cargando={ocupado}
        onConfirmar={() => void eliminar()}
        onCerrar={() => setBorrar(null)}
      >
        <p>
          Se quitará «{borrar?.enunciado}» del banco
          {borrar?.capsulaId ? ' y el video ya no se pausará en ese momento' : ''}. Esta acción no
          se puede deshacer.
        </p>
      </ConfirmDialog>
    </AdminLayout>
  )
}
