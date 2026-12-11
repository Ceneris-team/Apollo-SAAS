import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  Archive,
  ArrowLeft,
  Clapperboard,
  Copy,
  Eye,
  Layers,
  Lock,
  Pencil,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react'
import type { PreguntaDto, PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { ActionMenu } from '../../shared/components/ui/ActionMenu'
import { Button } from '../../shared/components/ui/Button'
import { EmptyState } from '../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../shared/components/ui/Dialogs'
import { Alerta } from '../../shared/components/ui/Field'
import { cn } from '../../shared/lib/cn'
import { obtenerUsuarioSesion } from '../../shared/lib/sesion'
import { notify } from '../../shared/lib/toast'
import { rutaBase } from '../admin/capacitaciones/capsulas'
import { EditorPregunta } from './EditorPregunta'
import { ErrorApi, preguntasApi, tiempoCorto, TIPOS_PREGUNTA } from './preguntas'

type Filtro = 'todas' | 'video' | 'banco'
const mensaje = (e: unknown, alterno: string) => (e instanceof Error ? e.message : alterno)

/** HU-26: banco de preguntas de la capacitación (manuales y, más adelante, de la IA). */
export function PreguntasPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'SUPERVISOR' || sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const [data, setData] = useState<PreguntasDto | null>(null)
  const [error, setError] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('todas')
  const [editor, setEditor] = useState<{ pregunta: PreguntaDto | null } | null>(null)
  const [borrar, setBorrar] = useState<PreguntaDto | null>(null)
  const [ocupado, setOcupado] = useState(false)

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
        [...(data?.capsulasVideo ?? []), ...(data?.capsulasPantalla ?? [])].map((c) => [c.id, c]),
      ),
    [data],
  )
  const lista = (data?.preguntas ?? []).filter(
    (p) => filtro === 'todas' || (filtro === 'video') === !!p.capsulaId,
  )
  const enVideo = data?.preguntas.filter((p) => p.capsulaId).length ?? 0
  const editable = !!data?.capacitacion.editable
  const lleno = !!data && data.preguntas.length >= data.limites.maxPreguntas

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
      setData(
        await preguntasApi<PreguntasDto>(cursoId, `${borrar.id}?version=${data.version}`, 'DELETE'),
      )
      notify.success('Pregunta eliminada')
      setBorrar(null)
    } catch (e) {
      setBorrar(null)
      await conflicto(e, 'No se pudo eliminar la pregunta.')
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
  const base = rutaBase(sesion.role, cursoId)

  return (
    <AdminLayout
      rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
      modulo="Preguntas de la capacitación"
    >
      <a
        href={`${base}/capsulas`}
        className="flex w-fit items-center gap-2 text-sm text-ds-text-secondary hover:text-ds-text"
      >
        <ArrowLeft className="size-4" />
        Volver al recorrido
      </a>
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          <p className="text-xs font-medium uppercase tracking-wider text-ds-accent">
            Banco de preguntas
          </p>
          <h1 className="mt-2 break-words text-2xl font-semibold text-ds-text">
            {data?.capacitacion.titulo ?? 'Preguntas'}
          </h1>
          <p className="mt-2 max-w-2xl text-sm text-ds-text-secondary">
            Agrega preguntas para completar lo que falte o para crear la evaluación sin IA. Si una
            pregunta va dentro del video, el video se pausará en ese momento para mostrarla.
          </p>
        </div>
        <div className="flex flex-wrap gap-3">
          <Button variante="outline" asChild>
            <a href={`${base}/capsulas`}>
              <Layers />
              Cápsulas
            </a>
          </Button>
          <Button variante="outline" asChild>
            <a href={`${base}/recorrido`}>
              <Eye />
              Probar como trabajador
            </a>
          </Button>
        </div>
      </header>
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

          {editor && editable ? (
            <EditorPregunta
              key={editor.pregunta?.id ?? 'nueva'}
              cursoId={cursoId}
              datos={data}
              pregunta={editor.pregunta}
              onCancelar={() => setEditor(null)}
              onGuardado={(r) => {
                setData(r)
                notify.success(
                  editor.pregunta ? 'Pregunta actualizada' : 'Pregunta guardada en el banco',
                )
                setEditor(null)
              }}
              onConflicto={async (e) => {
                setEditor(null)
                await conflicto(e, 'No se pudo guardar la pregunta.')
              }}
            />
          ) : (
            <section
              aria-labelledby="titulo-banco"
              className="rounded-ds-card border border-ds-border bg-ds-surface"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-ds-border px-5 py-4">
                <div>
                  <h2 id="titulo-banco" className="font-semibold text-ds-text">
                    Preguntas{' '}
                    <span className="font-normal text-ds-text-secondary">
                      ({data.preguntas.length}/{data.limites.maxPreguntas})
                    </span>
                  </h2>
                  {data.preguntas.length > 0 && (
                    <p className="mt-0.5 text-xs text-ds-text-secondary">
                      {enVideo} dentro del video · {data.preguntas.length - enVideo} solo en el
                      banco
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  {data.preguntas.length > 0 && (
                    <div
                      role="tablist"
                      aria-label="Filtrar preguntas"
                      className="flex rounded-ds-control bg-ds-secondary p-0.5"
                    >
                      {(['todas', 'video', 'banco'] as Filtro[]).map((f) => (
                        <button
                          key={f}
                          role="tab"
                          type="button"
                          aria-selected={filtro === f}
                          onClick={() => setFiltro(f)}
                          className={cn(
                            'rounded-[calc(var(--radius-ds-control)-2px)] px-3 py-1.5 text-[13px] transition-colors',
                            filtro === f
                              ? 'bg-ds-surface font-medium text-ds-text shadow-sm'
                              : 'text-ds-text-secondary hover:text-ds-text',
                          )}
                        >
                          {f === 'todas' ? 'Todas' : f === 'video' ? 'En el video' : 'Solo banco'}
                        </button>
                      ))}
                    </div>
                  )}
                  {editable && (
                    <Button
                      onClick={() => setEditor({ pregunta: null })}
                      disabled={lleno}
                      title={lleno ? `Máximo ${data.limites.maxPreguntas} preguntas` : undefined}
                    >
                      <Plus />
                      Agregar pregunta
                    </Button>
                  )}
                </div>
              </div>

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
                      <Button onClick={() => setEditor({ pregunta: null })}>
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
                <ol className="flex flex-col divide-y divide-ds-border">
                  {lista.map((p) => {
                    const tipo = TIPOS_PREGUNTA[p.tipo]
                    const Icono = tipo.icono
                    const capsula = p.capsulaId ? capsulas.get(p.capsulaId) : null
                    const correctas = p.opciones.filter((o) => o.correcta).map((o) => o.texto)
                    return (
                      <li key={p.id} className="flex items-start gap-3 px-5 py-4">
                        <span
                          className="mt-0.5 flex size-7 shrink-0 items-center justify-center rounded-full bg-ds-secondary text-xs font-semibold text-ds-text tabular-nums"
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
                            <span className="flex items-center gap-1 rounded-ds-control bg-ds-secondary px-2 py-0.5 text-ds-text-secondary">
                              <Icono className="size-3" aria-hidden />
                              {tipo.corto}
                            </span>
                            {capsula ? (
                              <span className="flex items-center gap-1 rounded-ds-control bg-ds-accent-subtle px-2 py-0.5 text-ds-accent">
                                <Clapperboard className="size-3" aria-hidden />
                                {capsula.titulo}
                                {p.segundo === null
                                  ? ' · Pantalla'
                                  : ` · ${tiempoCorto(p.segundo)}`}
                              </span>
                            ) : (
                              <span className="flex items-center gap-1 rounded-ds-control bg-ds-secondary px-2 py-0.5 text-ds-text-secondary">
                                <Archive className="size-3" aria-hidden />
                                Solo banco
                              </span>
                            )}
                            <span
                              className={cn(
                                'rounded-ds-control px-2 py-0.5',
                                p.origen === 'IA'
                                  ? 'bg-ds-accent-subtle text-ds-accent'
                                  : 'bg-ds-secondary text-ds-text-secondary',
                              )}
                            >
                              {p.origen === 'IA' ? 'IA' : 'Manual'}
                            </span>
                          </div>
                        </div>
                        {editable && (
                          <ActionMenu
                            etiqueta={`Acciones de la pregunta ${p.orden}`}
                            acciones={[
                              {
                                etiqueta: 'Editar',
                                icono: <Pencil />,
                                onSeleccionar: () => setEditor({ pregunta: p }),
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
