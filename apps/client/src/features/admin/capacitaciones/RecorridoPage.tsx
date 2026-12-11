import { useEffect, useState } from 'react'
import { CircleHelp, Clock, Flag, Layers, Play } from 'lucide-react'
import type { RecorridoDto } from '@apollo/shared/src/dtos/capsula.dto'
import type { PreguntaDto, PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { EmptyState } from '../../../shared/components/ui/DataDisplay'
import { Alerta } from '../../../shared/components/ui/Field'
import { cn } from '../../../shared/lib/cn'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { capsulasApi, duracionTexto, resumen, rutaBase, TIPOS } from './capsulas'
import { preguntasApi } from '../../preguntas/preguntas'
import { CapsulasCapacitacionModal } from '../../trabajador/CapsulasCapacitacionModal'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'

/**
 * Vista previa del recorrido con el orden guardado, tal como lo seguirá el trabajador.
 * Usa el mismo endpoint de lectura que consumirá la ejecución del curso.
 */
export function RecorridoPage({
  cursoId,
  vistaPreviaInicial,
}: {
  cursoId: string
  vistaPreviaInicial?: { capsulaId?: string }
}) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'SUPERVISOR' || sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const [data, setData] = useState<RecorridoDto | null>(null)
  const [error, setError] = useState('')
  const [preguntas, setPreguntas] = useState<PreguntaDto[]>()
  const [previa, setPrevia] = useState(vistaPreviaInicial ?? null)
  useEffect(() => {
    if (!permitido) return
    capsulasApi<RecorridoDto>(cursoId, 'recorrido').then(setData, (e) =>
      setError(e instanceof Error ? e.message : 'No se pudo cargar el recorrido.'),
    )
    preguntasApi<PreguntasDto>(cursoId).then(
      (r) => setPreguntas(r.preguntas),
      () => undefined,
    )
  }, [cursoId, permitido])

  if (!permitido)
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para ver este recorrido.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )
  const base = rutaBase(sesion.role, cursoId)
  const espacio = sesion.role === 'SUPERVISOR' ? 'supervisor' : 'admin'
  return (
    <AdminLayout
      rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
      modulo="Vista del trabajador"
    >
      <CabeceraCapacitacion
        rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
        cursoId={cursoId}
        actual="recorrido"
        titulo={data?.capacitacion.titulo ?? 'Recorrido'}
        descripcion="Vista previa del recorrido en el orden guardado, tal como lo verá el trabajador."
      />
      {error && <Alerta>{error}</Alerta>}
      {!data ? (
        !error && (
          <p role="status" className="text-sm text-ds-text-secondary">
            Cargando recorrido…
          </p>
        )
      ) : (
        <div className="mx-auto w-full max-w-2xl">
          <p className="w-fit rounded-ds-control bg-ds-accent-subtle px-2.5 py-1 text-xs font-medium text-ds-accent">
            Vista previa · así lo verá el trabajador
          </p>
          <h2 className="mt-3 break-words text-[20px] font-bold tracking-[-0.02em] text-ds-text">
            {data.capacitacion.titulo}
          </h2>
          <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-ds-text-secondary">
            <span className="flex items-center gap-1.5">
              <Layers className="size-4" aria-hidden />
              {data.pasos.length} {data.pasos.length === 1 ? 'cápsula' : 'cápsulas'}
            </span>
            {data.duracionVideoSeg > 0 && (
              <span className="flex items-center gap-1.5">
                <Clock className="size-4" aria-hidden />
                {duracionTexto(data.duracionVideoSeg)} de video
              </span>
            )}
          </p>
          {(data.pasos.length > 0 || !!data.preguntasSueltas) && (
            <Button className="mt-4" onClick={() => setPrevia({})}>
              <Play aria-hidden /> Abrir vista previa
            </Button>
          )}

          {!data.pasos.length && !data.preguntasSueltas ? (
            <div className="mt-6 rounded-ds-card bg-ds-surface">
              <EmptyState
                icono={<Layers />}
                titulo="El recorrido está vacío"
                descripcion="Agrega cápsulas para que el trabajador tenga contenido que seguir."
                accion={
                  <Button asChild>
                    <a href={`${base}/capsulas`}>Ir al editor</a>
                  </Button>
                }
              />
            </div>
          ) : (
            <ol className="mt-8">
              {data.pasos.map((p, i) => {
                const tipo = TIPOS[p.tipo]
                const Icono = tipo.icono
                const pantalla = p.tipo === 'DIAPOSITIVAS' && 'texto' in p.contenido
                const ancladas =
                  p.tipo === 'VIDEO' || pantalla
                    ? (preguntas?.filter((q) => q.capsulaId === p.id).length ?? 0)
                    : 0
                return (
                  <li key={p.id} className="relative flex gap-4 pb-6">
                    {/* Conector vertical entre pasos */}
                    <span
                      aria-hidden
                      className="absolute bottom-0 left-[19px] top-10 w-0.5 bg-ds-border"
                    />
                    <span
                      className={cn(
                        'relative z-[1] flex size-10 shrink-0 items-center justify-center rounded-full text-sm font-semibold tabular-nums',
                        i === 0
                          ? 'bg-primary text-primary-foreground ring-4 ring-ds-accent-subtle'
                          : 'border-2 border-ds-border bg-ds-surface text-ds-text-secondary',
                      )}
                    >
                      {p.orden}
                    </span>
                    <article className="min-w-0 flex-1 rounded-ds-card bg-ds-surface p-4">
                      <div className="flex items-start gap-3">
                        <span
                          className={cn(
                            'flex size-9 shrink-0 items-center justify-center rounded-ds-control [&_svg]:size-[18px]',
                            tipo.clase,
                          )}
                          aria-hidden
                        >
                          <Icono />
                        </span>
                        <div className="min-w-0 flex-1">
                          <h2 className="break-words font-medium text-ds-text">{p.titulo}</h2>
                          <p className="mt-0.5 text-xs text-ds-text-secondary">
                            {tipo.nombre} · {resumen(p)}
                          </p>
                          {ancladas > 0 && (
                            <p className="mt-1 flex items-center gap-1 text-xs text-ds-accent">
                              <CircleHelp className="size-3.5" aria-hidden />
                              {ancladas} {ancladas === 1 ? 'pregunta' : 'preguntas'}{' '}
                              {pantalla ? 'en la pantalla' : 'dentro del video'}
                            </p>
                          )}
                        </div>
                        {i === 0 && (
                          <span className="shrink-0 rounded-ds-control bg-ds-accent-subtle px-2 py-0.5 text-xs text-ds-accent">
                            Empieza aquí
                          </span>
                        )}
                      </div>
                      {p.descripcion && (
                        <p className="mt-3 whitespace-pre-line break-words text-sm text-ds-text-secondary">
                          {p.descripcion}
                        </p>
                      )}
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button
                          variante="outline"
                          className="h-9"
                          onClick={() => setPrevia({ capsulaId: p.id })}
                        >
                          <Play aria-hidden /> Vista previa
                        </Button>
                        {p.tipo === 'JUEGO' && (
                          <Button variante="outline" className="h-9" asChild>
                            <a href={`${base}/capsulas/${p.id}/juego`}>Abrir juego en el editor</a>
                          </Button>
                        )}
                      </div>
                    </article>
                  </li>
                )
              })}
              <li className="flex items-center gap-4">
                <span
                  className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ds-active-bg text-ds-active"
                  aria-hidden
                >
                  <Flag className="size-[18px]" />
                </span>
                <p className="text-sm text-ds-text-secondary">
                  Fin del contenido. Después seguirá la evaluación.
                </p>
              </li>
            </ol>
          )}
        </div>
      )}
      <CapsulasCapacitacionModal
        capacitacion={previa ? { id: cursoId, titulo: data?.capacitacion.titulo, ...previa } : null}
        espacio={espacio}
        preguntas={preguntas}
        onCerrar={() => {
          if (vistaPreviaInicial) window.history.replaceState(null, '', `${base}/recorrido`)
          setPrevia(null)
        }}
      />
    </AdminLayout>
  )
}
