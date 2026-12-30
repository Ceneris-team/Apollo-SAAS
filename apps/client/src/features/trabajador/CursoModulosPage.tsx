import { useEffect, useState } from 'react'
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Gamepad2,
  ListChecks,
  Lock,
  Presentation,
  Video,
} from 'lucide-react'
import type {
  CapsulasDeMiCapacitacionDto,
  MiCapacitacionDto,
  MisCapacitacionesDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { TrabajadorLayout } from '../../shared/components/layout/TrabajadorLayout'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { CargaContenido, CargaPagina } from '../../shared/components/ui/Carga'
import { cn } from '../../shared/lib/cn'
import { apiFetch } from '../../shared/lib/sesion'
import { cargarMisCapacitaciones, rutaCursoTrabajador } from './misCapacitaciones'
import { formatoNota } from './formatoNota'
import { datosCurso } from './cursoDirecto'
import { PlazoCurso } from './PlazoCurso'
import { CapsulasCapacitacionModal } from './CapsulasCapacitacionModal'
import { EnlaceIdentidadCertificado } from './EnlaceIdentidadCertificado'
import { ResultadoNota } from './ResultadoNota'

const rutaVisorTrabajador = (cursoId: string, capsulaId: string) =>
  `/trabajador/capacitaciones/${cursoId}/capsulas/${capsulaId}/diapositivas?consulta=1`

/** HU-46 (DEF-161): repaso del video sin pausas ni registro (curso aprobado o de solo consulta). */
const rutaVideoConsultaTrabajador = (cursoId: string, capsulaId: string) =>
  `/trabajador/capacitaciones/${cursoId}/capsulas/${capsulaId}/video?consulta=1`

type Capsula = CapsulasDeMiCapacitacionDto['capsulas'][number]

const TIPO = {
  DIAPOSITIVAS: { etiqueta: 'Diapositivas', icono: Presentation },
  VIDEO: { etiqueta: 'Video', icono: Video },
  JUEGO: { etiqueta: 'Actividad práctica', icono: Gamepad2 },
} as const

/** Paso del índice: un módulo (una cápsula) o la evaluación final. */
type Paso = { tipo: 'modulo'; indice: number } | { tipo: 'final' }

function modulosCompletados(
  recorrido: CapsulasDeMiCapacitacionDto,
  curso: MiCapacitacionDto | null,
) {
  const total = recorrido.capsulas.length
  if (curso?.estado === 'APROBADA') return total
  if (curso?.soloConsulta || curso?.estado === 'SIN_INTENTOS')
    return Math.min(curso.avance.completadas, total)
  const juegos = new Set(recorrido.juegosCompletados)
  const videos = new Set(recorrido.videosCompletados)
  const guardadas = new Set(recorrido.puntoGuardado?.completadas)
  const pendiente = recorrido.capsulas.findIndex(({ id, tipo }) => {
    if (tipo === 'JUEGO') return !juegos.has(id)
    if (tipo === 'VIDEO') return !videos.has(id)
    return !guardadas.has(id)
  })
  return pendiente < 0 ? total : pendiente
}

/** Curso y paso con los que se abre la pantalla. */
function puntoDePartida(
  cursoId: string,
  recorrido: CapsulasDeMiCapacitacionDto,
  mias: MisCapacitacionesDto,
) {
  const curso = mias.capacitaciones.find((c) => c.id === cursoId) ?? null
  const hechos = modulosCompletados(recorrido, curso)
  // HU-47 CA2: abre el módulo donde quedó, aunque haya sido en otro dispositivo.
  const guardado = recorrido.capsulas.findIndex(
    ({ id }) => id === recorrido.puntoGuardado?.seccionId,
  )
  const paso: Paso =
    guardado !== -1 && (curso?.soloConsulta || guardado <= hechos)
      ? { tipo: 'modulo', indice: guardado }
      : recorrido.capsulas.length && hechos < recorrido.capsulas.length
        ? { tipo: 'modulo', indice: hechos }
        : { tipo: 'final' }
  return { cursoId, recorrido, curso, paso }
}

const permiteAvanzar = (curso: MiCapacitacionDto | null) =>
  !!curso && !curso.soloConsulta && (curso.estado === 'PENDIENTE' || curso.estado === 'EN_CURSO')

/**
 * Vista del curso por módulos (decisión de diseño: cápsula = módulo). El índice lateral
 * muestra cada cápsula del recorrido como «Módulo n» en el orden guardado y cierra con la
 * evaluación final. El reproductor aplica las reglas de avance y registra la evaluación.
 */
export function CursoModulosPage({
  cursoId,
  capsulaInicial,
}: {
  cursoId: string
  capsulaInicial?: string
}) {
  // DEF-183: en un enlace directo los datos del curso ya llegaron antes de montar la pantalla.
  const [inicial] = useState(() => {
    const datos = datosCurso.actual
    return capsulaInicial && datos?.cursoId === cursoId
      ? puntoDePartida(cursoId, datos.recorrido, datos.mias)
      : undefined
  })
  const [curso, setCurso] = useState<MiCapacitacionDto | null>(inicial?.curso ?? null)
  const [recorrido, setRecorrido] = useState<CapsulasDeMiCapacitacionDto | null>(
    inicial?.recorrido ?? null,
  )
  const [error, setError] = useState('')
  const [paso, setPaso] = useState<Paso | null>(inicial?.paso ?? null)
  const [indiceAbierto, setIndiceAbierto] = useState(false)
  const [reproductor, setReproductor] = useState<{ capsulaId?: string } | null>(
    capsulaInicial ? { capsulaId: capsulaInicial } : null,
  )
  const [recarga, setRecarga] = useState(0)
  /** HU-55: se pidió ver el detalle de la nota al terminar el curso. */
  const [verDetalle, setVerDetalle] = useState(false)
  /*
   * DEF-183 (HU-20 · CA1): con un enlace directo a una cápsula, el curso abre el
   * reproductor encima y lo que queda detrás no se ve. Dibujarlo le quita tiempo de
   * procesador a la primera diapositiva, que es lo que el trabajador está esperando,
   * así que espera a que la diapositiva esté pintada (ronda 7: con solo esperar un
   * hueco del navegador, el fondo se colaba antes que ella) o a que se cierre el
   * reproductor. Las demás cápsulas esperan un hueco, y todo tiene un tope de 4 s.
   */
  const [fondoVisible, setFondoVisible] = useState(!capsulaInicial)

  useEffect(() => {
    if (fondoVisible || !recorrido) return
    const ventana = window as Window & {
      requestIdleCallback?: (cb: () => void, opciones?: { timeout: number }) => number
      cancelIdleCallback?: (id: number) => void
    }
    const mostrar = () => setFondoVisible(true)
    let hueco: number | undefined
    let espera: number | undefined
    const enUnHueco = () => {
      window.clearTimeout(espera)
      if (ventana.requestIdleCallback)
        hueco = ventana.requestIdleCallback(mostrar, { timeout: 4000 })
      else espera = window.setTimeout(mostrar, 1500)
    }
    const alCargarImagen = (e: Event) => {
      if (!(e.target instanceof HTMLImageElement) || !e.target.alt.startsWith('Diapositiva '))
        return
      document.removeEventListener('load', alCargarImagen, true)
      enUnHueco()
    }
    const abreDiapositivas =
      permiteAvanzar(curso) &&
      recorrido.capsulas.some((k) => k.id === capsulaInicial && k.tipo === 'DIAPOSITIVAS')
    if (abreDiapositivas) {
      // «load» no burbujea: se escucha en la fase de captura.
      document.addEventListener('load', alCargarImagen, true)
      espera = window.setTimeout(mostrar, 4000)
    } else enUnHueco()
    return () => {
      document.removeEventListener('load', alCargarImagen, true)
      window.clearTimeout(espera)
      if (hueco !== undefined) ventana.cancelIdleCallback?.(hueco)
    }
  }, [fondoVisible, recorrido, curso, capsulaInicial])

  useEffect(() => {
    datosCurso.actual = undefined
    if (inicial?.cursoId === cursoId && recarga === 0) return
    let activo = true
    void (async () => {
      try {
        const [mias, r] = await Promise.all([
          cargarMisCapacitaciones(),
          apiFetch(`/api/mis-capacitaciones/${cursoId}/capsulas`),
        ])
        const cuerpo = await r.json().catch(() => null)
        if (!activo) return
        if (!r.ok) throw new Error(cuerpo?.message || 'No se pudo abrir la capacitación.')
        const punto = puntoDePartida(cursoId, cuerpo as CapsulasDeMiCapacitacionDto, mias)
        setRecorrido(punto.recorrido)
        setCurso(punto.curso)
        setPaso(punto.paso)
      } catch (e) {
        if (activo) setError(e instanceof Error ? e.message : 'No se pudo abrir la capacitación.')
      }
    })()
    return () => {
      activo = false
    }
  }, [cursoId, recarga, inicial])

  if (error)
    return (
      <TrabajadorLayout>
        <div className="flex flex-col gap-4">
          <Alerta>{error}</Alerta>
          <Volver />
        </div>
      </TrabajadorLayout>
    )

  // DEF-183: en un enlace directo no se monta el marco solo para avisar de la carga.
  if ((!recorrido || !paso) && capsulaInicial)
    return <CargaPagina mensaje="Cargando la capacitación…" />
  if (!recorrido || !paso)
    return (
      <TrabajadorLayout>
        <CargaContenido mensaje="Cargando la capacitación…" />
      </TrabajadorLayout>
    )

  const capsulas = recorrido.capsulas
  const total = capsulas.length
  const hechos = modulosCompletados(recorrido, curso)
  const porcentaje = total ? Math.round((hechos * 100) / total) : 0
  const aprobada = curso?.estado === 'APROBADA'
  const puedeAvanzar = permiteAvanzar(curso)
  function bloqueado(p: Paso) {
    return puedeAvanzar && (p.tipo === 'final' ? hechos < total : p.indice > hechos)
  }
  const pasos: Paso[] = [
    ...capsulas.map((_, indice) => ({ tipo: 'modulo' as const, indice })),
    { tipo: 'final' },
  ]
  const posicion = pasos.findIndex((p) =>
    p.tipo === 'final' ? paso.tipo === 'final' : paso.tipo === 'modulo' && p.indice === paso.indice,
  )
  const anterior = pasos[posicion - 1]
  const siguiente = pasos[posicion + 1]
  const nombrePaso = (p: Paso) =>
    p.tipo === 'final' ? 'Evaluación final' : `Módulo ${p.indice + 1}: ${capsulas[p.indice].titulo}`

  function ir(p: Paso) {
    if (bloqueado(p)) return
    setPaso(p)
    setIndiceAbierto(false)
    document.getElementById('modulo-actual')?.focus()
  }

  const reproductorCurso = puedeAvanzar ? (
    <CapsulasCapacitacionModal
      capacitacion={reproductor ? { id: cursoId, titulo: recorrido.titulo, ...reproductor } : null}
      onVerResultado={() => setVerDetalle(true)}
      onCerrar={(guardado) => {
        setReproductor(null)
        // Al cerrar el reproductor, el curso tiene que estar ahí sí o sí.
        setFondoVisible(true)
        // HU-47: recarga el avance cuando el servidor ya guardó el último punto.
        void Promise.resolve(guardado).finally(() => setRecarga((n) => n + 1))
        if (capsulaInicial)
          window.history.replaceState(window.history.state, '', rutaCursoTrabajador(cursoId))
      }}
    />
  ) : null

  /*
   * DEF-183: el reproductor va fuera del marco del trabajador (se dibuja en un portal,
   * así que se ve igual) y siempre en la misma posición del árbol: mientras el fondo
   * espera su hueco no se monta el marco —barra, menú y avisos— que de todas formas
   * queda tapado, y al aparecer no se vuelve a montar el visor.
   */
  return (
    <>
      {fondoVisible ? (
        <TrabajadorLayout ancho>
          <div className="flex flex-col gap-5">
            <header className="apollo-destacada flex flex-wrap items-center gap-x-6 gap-y-4 rounded-ds-card px-6 py-5">
              <div className="min-w-0 flex-1">
                <p className="text-[13px] text-strong-muted">Capacitación</p>
                <h1 className="mt-0.5 break-words text-[20px] font-bold leading-7 tracking-[-0.015em]">
                  {recorrido.titulo}
                </h1>
                {curso?.fechaLimite && !aprobada && !curso.soloConsulta && (
                  <div className="mt-2 text-[13px]">
                    <PlazoCurso fecha={curso.fechaLimite} destacado />
                  </div>
                )}
              </div>
              <div className="flex w-full items-center gap-3 sm:w-64">
                <span className="whitespace-nowrap text-[13px] text-strong-muted">
                  {hechos} de {total} módulos
                </span>
                <div
                  className="h-2 flex-1 overflow-hidden rounded-full bg-white/15"
                  role="progressbar"
                  aria-valuenow={porcentaje}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-label="Avance de la capacitación"
                >
                  <div
                    className="h-full rounded-full bg-highlight"
                    style={{ width: `${porcentaje}%` }}
                  />
                </div>
                <span className="text-[13px] font-semibold tabular-nums">{porcentaje}%</span>
              </div>
              <div className="flex gap-2">
                <Button
                  variante="ghost"
                  className="h-10 bg-white/10 text-white hover:bg-white/20 hover:text-white lg:hidden"
                  aria-expanded={indiceAbierto}
                  aria-controls="indice-curso"
                  onClick={() => setIndiceAbierto((v) => !v)}
                >
                  <ListChecks aria-hidden />
                  Contenido
                </Button>
                <Button
                  asChild
                  variante="ghost"
                  className="h-10 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                >
                  <a href="/trabajador/capacitaciones">
                    <ArrowLeft aria-hidden />
                    Salir
                  </a>
                </Button>
              </div>
            </header>

            {curso?.soloConsulta && (
              <Alerta>
                Esta capacitación es de tu puesto anterior: puedes consultarla, pero ya no
                terminarla.
              </Alerta>
            )}

            <div className="grid items-start gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
              <nav
                id="indice-curso"
                aria-label="Contenido del curso"
                className={cn(
                  'rounded-ds-card bg-ds-surface p-2 lg:sticky lg:top-24 lg:block',
                  !indiceAbierto && 'hidden',
                )}
              >
                <p className="px-3 pb-2 pt-3 text-[14px] font-semibold text-ds-text">
                  Contenido del curso
                </p>
                <ol className="flex flex-col gap-0.5">
                  {capsulas.map((k, i) => (
                    <li key={k.id}>
                      <ItemModulo
                        capsula={k}
                        indice={i}
                        estado={
                          i < hechos
                            ? 'hecho'
                            : bloqueado({ tipo: 'modulo', indice: i })
                              ? 'bloqueado'
                              : i === hechos && !aprobada
                                ? 'actual'
                                : 'pendiente'
                        }
                        seleccionado={paso.tipo === 'modulo' && paso.indice === i}
                        onSeleccionar={() => ir({ tipo: 'modulo', indice: i })}
                      />
                    </li>
                  ))}
                  <li>
                    <button
                      type="button"
                      onClick={() => ir({ tipo: 'final' })}
                      disabled={bloqueado({ tipo: 'final' })}
                      aria-current={paso.tipo === 'final' ? 'step' : undefined}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-ds-control px-3 py-2.5 text-left transition-colors',
                        paso.tipo === 'final'
                          ? 'bg-ds-accent-subtle'
                          : 'enabled:hover:bg-ds-secondary',
                      )}
                    >
                      <span
                        aria-hidden
                        className={cn(
                          'grid size-[34px] shrink-0 place-items-center rounded-full',
                          aprobada
                            ? 'bg-ds-active-bg text-ds-active'
                            : 'bg-ds-secondary-hover text-ds-text-secondary',
                        )}
                      >
                        {aprobada ? (
                          <Check className="size-4" />
                        ) : bloqueado({ tipo: 'final' }) ? (
                          <Lock className="size-3.5" />
                        ) : (
                          <ListChecks className="size-4" />
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="block text-[14px] font-semibold leading-5 text-ds-text">
                          Evaluación final
                        </span>
                        <span className="block text-[12px] text-ds-text-secondary">
                          {aprobada
                            ? `Aprobada · nota ${curso?.nota.mejor === null || !curso ? '—' : formatoNota(curso.nota.mejor)}`
                            : hechos < total
                              ? `Se desbloquea al completar los ${total} módulos`
                              : 'Disponible'}
                        </span>
                      </span>
                    </button>
                  </li>
                </ol>
              </nav>

              <article
                id="modulo-actual"
                tabIndex={-1}
                aria-live="polite"
                className="min-w-0 overflow-hidden rounded-ds-card bg-ds-surface focus:outline-none"
              >
                <div className="p-5 sm:p-8">
                  {paso.tipo === 'modulo' ? (
                    <DetalleModulo
                      cursoId={recorrido.id}
                      capsula={capsulas[paso.indice]}
                      indice={paso.indice}
                      hecho={paso.indice < hechos}
                      abrir={
                        puedeAvanzar
                          ? () => setReproductor({ capsulaId: capsulas[paso.indice].id })
                          : undefined
                      }
                    />
                  ) : (
                    <DetalleFinal
                      curso={curso}
                      faltan={total - hechos}
                      abrir={puedeAvanzar ? () => setReproductor({}) : undefined}
                      verDetalle={verDetalle}
                    />
                  )}
                </div>
                <div className="flex flex-wrap gap-3 border-t border-ds-border px-5 py-4 sm:px-8">
                  {anterior && (
                    <button
                      type="button"
                      onClick={() => ir(anterior)}
                      className="flex max-w-full flex-col gap-0.5 rounded-ds-control bg-ds-secondary px-4 py-3 text-left text-[14px] font-semibold text-ds-text hover:bg-ds-secondary-hover sm:max-w-[48%]"
                    >
                      <span className="flex items-center gap-1 text-[12px] font-medium text-ds-text-secondary">
                        <ChevronLeft aria-hidden className="size-3.5" />
                        Anterior
                      </span>
                      <span className="truncate">{nombrePaso(anterior)}</span>
                    </button>
                  )}
                  {siguiente && (
                    <button
                      type="button"
                      onClick={() => ir(siguiente)}
                      disabled={bloqueado(siguiente)}
                      className="ml-auto flex max-w-full flex-col items-end gap-0.5 rounded-ds-control bg-primary px-4 py-3 text-right text-[14px] font-semibold text-primary-foreground enabled:hover:bg-primary-hover disabled:cursor-not-allowed disabled:bg-ds-secondary disabled:text-ds-text-secondary sm:max-w-[48%]"
                    >
                      <span className="flex items-center gap-1 text-[12px] font-medium opacity-80">
                        Siguiente
                        {bloqueado(siguiente) ? (
                          <Lock aria-hidden className="size-3.5" />
                        ) : (
                          <ChevronRight aria-hidden className="size-3.5" />
                        )}
                      </span>
                      <span className="max-w-full truncate">{nombrePaso(siguiente)}</span>
                    </button>
                  )}
                </div>
              </article>
            </div>
          </div>
        </TrabajadorLayout>
      ) : null}
      {/* El reproductor siempre en el mismo sitio del árbol: al aparecer el marco no
          se vuelve a montar el visor ni se pierde el avance de la diapositiva. */}
      {reproductorCurso}
    </>
  )
}

function Volver() {
  return (
    <Button asChild variante="outline" className="self-start">
      <a href="/trabajador/capacitaciones">
        <ArrowLeft aria-hidden />
        Mis capacitaciones
      </a>
    </Button>
  )
}

function ItemModulo({
  capsula,
  indice,
  estado,
  seleccionado,
  onSeleccionar,
}: {
  capsula: Capsula
  indice: number
  estado: 'hecho' | 'actual' | 'pendiente' | 'bloqueado'
  seleccionado: boolean
  onSeleccionar: () => void
}) {
  const tipo = TIPO[capsula.tipo]
  return (
    <button
      type="button"
      onClick={onSeleccionar}
      disabled={estado === 'bloqueado'}
      aria-current={seleccionado ? 'step' : undefined}
      className={cn(
        'flex w-full items-center gap-3 rounded-ds-control px-3 py-2.5 text-left transition-colors',
        seleccionado ? 'bg-ds-accent-subtle' : 'enabled:hover:bg-ds-secondary',
        estado === 'bloqueado' && 'cursor-not-allowed',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'grid size-[34px] shrink-0 place-items-center rounded-full text-[12px] font-bold tabular-nums',
          estado === 'hecho' && 'bg-ds-active-bg text-ds-active',
          estado === 'actual' && 'bg-primary text-primary-foreground',
          (estado === 'pendiente' || estado === 'bloqueado') &&
            'bg-ds-secondary-hover text-ds-text-secondary',
        )}
      >
        {estado === 'hecho' ? (
          <Check className="size-4" />
        ) : estado === 'bloqueado' ? (
          <Lock className="size-3.5" />
        ) : (
          indice + 1
        )}
      </span>
      <span className="min-w-0">
        <span
          className={cn(
            'block break-words text-[14px] font-semibold leading-5',
            seleccionado ? 'text-ds-accent' : 'text-ds-text',
          )}
        >
          Módulo {indice + 1}: {capsula.titulo}
        </span>
        <span className="block text-[12px] text-ds-text-secondary">
          {tipo.etiqueta} ·{' '}
          {estado === 'hecho'
            ? 'Completado'
            : estado === 'actual'
              ? 'En curso'
              : estado === 'bloqueado'
                ? 'Bloqueado'
                : 'Sin empezar'}
        </span>
      </span>
    </button>
  )
}

function DetalleModulo({
  cursoId,
  capsula,
  indice,
  hecho,
  abrir,
}: {
  cursoId: string
  capsula: Capsula
  indice: number
  hecho: boolean
  abrir?: () => void
}) {
  const tipo = TIPO[capsula.tipo]
  const Icono = tipo.icono
  return (
    <>
      <p className="text-[13px] text-ds-text-secondary">Módulo {indice + 1}</p>
      <h2 className="mt-1 break-words text-[26px] font-bold leading-[34px] tracking-[-0.025em] text-ds-text">
        {capsula.titulo}
      </h2>
      <div className="mt-6 flex flex-col items-start gap-4 rounded-ds-card bg-ds-accent-subtle p-5 sm:flex-row sm:flex-wrap sm:items-center sm:gap-5 sm:p-6">
        <span
          aria-hidden
          className="grid size-16 shrink-0 place-items-center rounded-[18px] bg-ds-surface text-ds-accent"
        >
          <Icono className="size-7" />
        </span>
        <div className="min-w-0 sm:flex-[1_1_12rem]">
          <p className="text-[12px] font-bold uppercase tracking-[.04em] text-ds-accent">
            {tipo.etiqueta}
          </p>
          <p className="mt-1 text-[15px] text-ds-text">
            {capsula.tipo === 'DIAPOSITIVAS'
              ? 'Revisa las diapositivas a tu ritmo. Puedes acercar la imagen para leer los detalles.'
              : capsula.tipo === 'VIDEO'
                ? 'Mira el video completo. Se detendrá en algunos momentos para hacerte preguntas.'
                : 'Pon en práctica lo aprendido con una actividad interactiva.'}
          </p>
          {hecho && (
            <p className="mt-2 inline-flex items-center gap-1.5 text-[13px] font-semibold text-ds-active">
              <Check aria-hidden className="size-4" />
              Completado
            </p>
          )}
        </div>
        {abrir ? (
          <Button onClick={abrir} className="h-12 px-6">
            <Icono aria-hidden />
            {hecho ? 'Repasar' : 'Abrir módulo'}
          </Button>
        ) : capsula.tipo === 'DIAPOSITIVAS' && !capsula.pantalla ? (
          <Button asChild className="h-12 px-6">
            <a href={rutaVisorTrabajador(cursoId, capsula.id)}>
              <Presentation aria-hidden />
              {hecho ? 'Repasar' : 'Abrir módulo'}
            </a>
          </Button>
        ) : capsula.tipo === 'VIDEO' ? (
          <Button asChild className="h-12 px-6">
            <a href={rutaVideoConsultaTrabajador(cursoId, capsula.id)}>
              <Video aria-hidden />
              {hecho ? 'Repasar' : 'Ver video'}
            </a>
          </Button>
        ) : null}
      </div>
    </>
  )
}

function DetalleFinal({
  curso,
  faltan,
  abrir,
  verDetalle,
}: {
  curso: MiCapacitacionDto | null
  faltan: number
  abrir?: () => void
  verDetalle?: boolean
}) {
  const aprobada = curso?.estado === 'APROBADA'
  const reglas = curso
    ? [
        ['Nota mínima', `${formatoNota(curso.nota.minima)} / 20`],
        ['Intentos', `${curso.nota.intentosUsados} de ${curso.nota.intentosMaximos}`],
        ['Mejor nota', curso.nota.mejor === null ? '—' : formatoNota(curso.nota.mejor)],
      ]
    : []
  return (
    <>
      <p className="text-[13px] text-ds-text-secondary">Cierre del curso</p>
      <h2 className="mt-1 text-[26px] font-bold leading-[34px] tracking-[-0.025em] text-ds-text">
        Evaluación final
      </h2>
      {reglas.length > 0 && (
        <dl className="mt-6 grid gap-3 sm:grid-cols-3">
          {reglas.map(([etiqueta, valor]) => (
            <div key={etiqueta} className="rounded-ds-control bg-ds-secondary p-4">
              <dt className="text-[12px] text-ds-text-secondary">{etiqueta}</dt>
              <dd className="mt-1 text-[20px] font-semibold tabular-nums text-ds-text">{valor}</dd>
            </div>
          ))}
        </dl>
      )}
      {curso?.examenVencido && (
        <p role="status" className="mt-4 text-sm font-medium text-ds-danger">
          Tiempo de examen agotado.
        </p>
      )}
      <div className="mt-5 flex flex-col items-start gap-4 rounded-ds-card bg-ds-secondary p-5 sm:flex-row sm:flex-wrap sm:items-center">
        <span
          aria-hidden
          className="grid size-14 shrink-0 place-items-center rounded-[18px] bg-ds-surface text-ds-text-secondary"
        >
          {aprobada ? <Check className="size-6 text-ds-active" /> : <Lock className="size-6" />}
        </span>
        <div className="min-w-0 sm:flex-[1_1_12rem]">
          <p className="text-[15px] font-semibold text-ds-text">
            {aprobada
              ? 'Aprobaste esta capacitación'
              : faltan > 0
                ? `Te ${faltan === 1 ? 'falta 1 módulo' : `faltan ${faltan} módulos`} para desbloquearla`
                : curso?.estado === 'SIN_INTENTOS'
                  ? 'Agotaste los intentos'
                  : 'Evaluación disponible'}
          </p>
          <p className="text-[13px] text-ds-text-secondary">
            {aprobada && !curso?.certificadoCodigo
              ? 'Tu certificado queda retenido hasta que se verifique tu identidad.'
              : 'Tu mejor nota es la que cuenta para aprobar.'}
          </p>
        </div>
        {curso?.certificadoCodigo ? (
          <Button asChild variante="outline">
            <a href={`/certificados/${curso.certificadoCodigo}/documento`}>Ver certificado</a>
          </Button>
        ) : aprobada ? (
          <Button asChild variante="outline">
            <EnlaceIdentidadCertificado />
          </Button>
        ) : null}
        {abrir && (
          <Button onClick={abrir}>{curso?.completadoEn ? 'Reintentar' : 'Continuar curso'}</Button>
        )}
      </div>
      {curso && curso.nota.mejor !== null && (
        <div id="resultado-curso" className="mt-5">
          <ResultadoNota
            cursoId={curso.id}
            version={`${curso.nota.mejor}:${curso.nota.intentosUsados}`}
            abrirDetalle={verDetalle}
          />
        </div>
      )}
    </>
  )
}
