import { Component, lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  CircleHelp,
  Gamepad2,
  Lock,
  Maximize2,
  Minimize2,
  Moon,
  Presentation,
  Sun,
  Video,
} from 'lucide-react'
import type { CapsulasDeMiCapacitacionDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import type { RecorridoDto } from '@apollo/shared/src/dtos/capsula.dto'
import type { OpcionesReproductorDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import type { EvaluatedGame } from '@apollo/schemas'
import type { RespuestasPantalla } from '../admin/capacitaciones/PantallaCursoPage'
import { Modal } from '../../shared/components/ui/Modal'
import { CargaContenido } from '../../shared/components/ui/Carga'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import type { PreguntaDto, PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { preguntasApi } from '../preguntas/preguntas'
import './curso-flotante.css'

const Juego = lazy(() => import('../player/juegos/JuegoTrabajadorPage'))
const Pantalla = lazy(() => import('../admin/capacitaciones/PantallaCursoPage'))
const Diapositivas = lazy(() => import('../diapositivas/VisorDiapositivasPage'))
const ReproductorVideo = lazy(() =>
  import('../preguntas/ReproductorPreguntas').then(({ ReproductorPreguntas }) => ({
    default: ReproductorPreguntas,
  })),
)

type CursoSeleccionado = { id: string; titulo?: string; capsulaId?: string }
type Espacio = 'trabajador' | 'admin' | 'supervisor'
type Paso = {
  id: string
  titulo: string
  tipo: CapsulasDeMiCapacitacionDto['capsulas'][number]['tipo'] | 'PREGUNTAS'
  pantalla?: boolean
}
type Recorrido = {
  titulo: string
  capsulas: Paso[]
  preguntasSueltas?: number
  opcionesReproductor?: OpcionesReproductorDto
  versionRecorrido?: string
  intento?: string
  puedeReintentar?: boolean
}
type Progreso = { completadas: string[]; respuestas: Record<string, RespuestasPantalla> }
const sinProgreso: Progreso = { completadas: [], respuestas: {} }
const opcionesIniciales = { permitirRetroceder: true, permitirRepetirJuegos: false }

function claveProgreso(base: string, recorrido: Recorrido) {
  return [base, recorrido.versionRecorrido ?? '1', recorrido.intento].filter(Boolean).join(':')
}

function pasosDe(recorrido: Recorrido): Paso[] {
  return [
    ...recorrido.capsulas,
    ...(recorrido.preguntasSueltas
      ? [{ id: 'preguntas', titulo: 'Preguntas de práctica', tipo: 'PREGUNTAS' as const }]
      : []),
  ]
}

function leerProgreso(clave: string | undefined): Progreso {
  if (!clave) return sinProgreso
  try {
    const datos = JSON.parse(localStorage.getItem(clave) ?? 'null') as Progreso | null
    if (datos && Array.isArray(datos.completadas) && datos.respuestas) return datos
  } catch {
    // El navegador puede impedir el acceso al almacenamiento.
  }
  return sinProgreso
}
const iconos = { VIDEO: Video, DIAPOSITIVAS: Presentation, JUEGO: Gamepad2, PREGUNTAS: CircleHelp }
const nombres = {
  VIDEO: 'Video',
  DIAPOSITIVAS: 'Diapositivas',
  JUEGO: 'Minijuego',
  PREGUNTAS: 'Práctica',
}

class LimiteActividad extends Component<
  { children: ReactNode; alReintentar: () => void },
  { fallo: boolean }
> {
  state = { fallo: false }

  static getDerivedStateFromError() {
    return { fallo: true }
  }

  render() {
    if (!this.state.fallo) return this.props.children
    return (
      <div role="alert" className="curso-panel space-y-3">
        <p>No se pudo abrir esta actividad.</p>
        <button className="curso-boton" type="button" onClick={this.props.alReintentar}>
          Reintentar
        </button>
      </div>
    )
  }
}

export function CapsulasCapacitacionModal({
  capacitacion,
  onCerrar,
  espacio = 'trabajador',
  preguntas,
}: {
  capacitacion: CursoSeleccionado | null
  onCerrar: () => void
  espacio?: Espacio
  preguntas?: PreguntaDto[]
}) {
  return capacitacion ? (
    <Reproductor
      key={`${espacio}:${capacitacion.id}:${capacitacion.capsulaId ?? ''}`}
      curso={capacitacion}
      espacio={espacio}
      preguntas={preguntas}
      onCerrar={onCerrar}
    />
  ) : null
}

function Reproductor({
  curso,
  espacio,
  preguntas,
  onCerrar,
}: {
  curso: CursoSeleccionado
  espacio: Espacio
  preguntas?: PreguntaDto[]
  onCerrar: () => void
}) {
  const [recorrido, setRecorrido] = useState<Recorrido | null>(null)
  const [seleccion, setSeleccion] = useState(curso.capsulaId)
  const [oscuro, setOscuro] = useState(true)
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [actividad, setActividad] = useState(0)
  const [vistaMovil, setVistaMovil] = useState(false)
  const [expandido, setExpandido] = useState(false)
  const [progreso, setProgreso] = useState<Progreso>(sinProgreso)
  const [resultados, setResultados] = useState<Record<string, EvaluatedGame>>({})
  const [aviso, setAviso] = useState('')
  const [cierre, setCierre] = useState<{
    nota: number
    aprobada: boolean
    codigo: string | null
    puedeReintentar?: boolean
  }>()
  const [guardandoCierre, setGuardandoCierre] = useState(false)
  const [errorCierre, setErrorCierre] = useState('')
  const tituloPaso = useRef<HTMLHeadingElement>(null)
  const cuerpoPaso = useRef<HTMLDivElement>(null)
  const cursoId = curso.id
  const vistaPrevia = espacio !== 'trabajador'
  const usuarioId = vistaPrevia ? undefined : obtenerUsuarioSesion()?.id
  const claveBase = usuarioId ? `apollo:curso:${usuarioId}:${cursoId}` : undefined
  const opciones = recorrido?.opcionesReproductor ?? opcionesIniciales

  useEffect(() => {
    const controller = new AbortController()
    const url = vistaPrevia
      ? `/api/capacitaciones/${cursoId}/recorrido`
      : `/api/mis-capacitaciones/${cursoId}/capsulas`
    void apiFetch(url, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json().catch(() => null)
        if (!response.ok || !Array.isArray(vistaPrevia ? body?.pasos : body?.capsulas)) {
          throw new Error(
            typeof body?.message === 'string' ? body.message : 'No se pudo cargar el recorrido.',
          )
        }
        if (controller.signal.aborted) return
        if (vistaPrevia) {
          const autor = body as RecorridoDto
          setRecorrido({
            titulo: autor.capacitacion.titulo,
            capsulas: autor.pasos.map(({ id, titulo, tipo, contenido }) => ({
              id,
              titulo,
              tipo,
              pantalla: tipo === 'DIAPOSITIVAS' && 'texto' in contenido,
            })),
            preguntasSueltas: autor.preguntasSueltas,
            opcionesReproductor: autor.opcionesReproductor,
          })
        } else {
          const trabajador = body as CapsulasDeMiCapacitacionDto
          const anterior = leerProgreso(claveBase && claveProgreso(claveBase, trabajador))
          const pasos = pasosDe(trabajador)
          const juegos = new Set(trabajador.juegosCompletados)
          const completadas = pasos
            .filter(({ tipo, id }) =>
              tipo === 'JUEGO' ? juegos.has(id) : anterior.completadas.includes(id),
            )
            .map(({ id }) => id)
          const pendiente = pasos.findIndex(({ id }) => !completadas.includes(id))
          const disponible = pendiente === -1 ? pasos.length - 1 : pendiente
          const solicitado = pasos.findIndex(({ id }) => id === curso.capsulaId)
          const permiteVolver = trabajador.opcionesReproductor?.permitirRetroceder ?? true
          const abrirSolicitado =
            solicitado !== -1 &&
            solicitado <= disponible &&
            (permiteVolver || solicitado === disponible)
          if (solicitado !== -1 && !abrirSolicitado) {
            setAviso(
              permiteVolver
                ? 'Continúa desde la primera sección pendiente.'
                : 'El curso se abre en la sección donde puedes continuar.',
            )
          }
          setProgreso({ ...anterior, completadas })
          setSeleccion(pasos[abrirSolicitado ? solicitado : disponible]?.id)
          setRecorrido(trabajador)
        }
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [cursoId, curso.capsulaId, claveBase, recarga, vistaPrevia])

  useEffect(() => {
    if (!recorrido || !claveBase) return
    try {
      localStorage.setItem(claveProgreso(claveBase, recorrido), JSON.stringify(progreso))
    } catch {
      // El progreso sigue disponible mientras el reproductor está abierto.
    }
  }, [claveBase, progreso, recorrido])

  const pasos = recorrido ? pasosDe(recorrido) : []
  const indice = seleccion ? pasos.findIndex(({ id }) => id === seleccion) : 0
  const paso = pasos[indice]
  const pasoId = paso?.id
  const completadas = new Set(progreso.completadas)
  const totalCompletadas = pasos.filter(({ id }) => completadas.has(id)).length

  const completar = useCallback(() => {
    if (!pasoId) return
    setProgreso((previo) =>
      previo.completadas.includes(pasoId)
        ? previo
        : {
            ...previo,
            completadas: [...previo.completadas, pasoId],
          },
    )
  }, [pasoId])

  function permiteIr(destino: number) {
    if (destino === -1) return false
    if (!paso || destino === indice) return true
    if (destino < indice) return opciones.permitirRetroceder
    return pasos.slice(indice, destino).every(({ id }) => completadas.has(id))
  }

  function irA(id: string) {
    if (paso?.id === id || !permiteIr(pasos.findIndex((item) => item.id === id))) return
    setAviso('')
    setSeleccion(id)
    if (cuerpoPaso.current) cuerpoPaso.current.scrollTop = 0
    const modal = cuerpoPaso.current?.closest('[data-modal-cuerpo]')
    if (modal) modal.scrollTop = 0
    requestAnimationFrame(() => tituloPaso.current?.focus({ preventScroll: true }))
  }

  async function finalizar() {
    if (vistaPrevia) {
      onCerrar()
      return
    }
    if (guardandoCierre || totalCompletadas !== pasos.length) return
    setGuardandoCierre(true)
    setErrorCierre('')
    try {
      const respuesta = await apiFetch(`/api/mis-capacitaciones/${cursoId}/finalizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: recorrido?.versionRecorrido,
          intento: recorrido?.intento,
          secciones: progreso.completadas.filter((id) => id !== 'preguntas'),
          respuestas: Object.fromEntries(
            Object.values(progreso.respuestas).flatMap((seccion) =>
              Object.entries(seccion).map(([id, respuesta]) => [id, respuesta.ids]),
            ),
          ),
        }),
      })
      const datos = await respuesta.json().catch(() => null)
      if (!respuesta.ok) throw new Error(datos?.message ?? 'No se pudo guardar la finalización.')
      setCierre(datos)
    } catch (fallo) {
      setErrorCierre(fallo instanceof Error ? fallo.message : 'No se pudo guardar la finalización.')
    } finally {
      setGuardandoCierre(false)
    }
  }

  async function comenzarOtroIntento() {
    setGuardandoCierre(true)
    setErrorCierre('')
    try {
      const respuesta = await apiFetch(`/api/mis-capacitaciones/${cursoId}/reintentar`, {
        method: 'POST',
      })
      if (!respuesta.ok) {
        const fallo = await respuesta.json().catch(() => null)
        throw new Error(fallo?.message ?? 'No se pudo iniciar el intento.')
      }
      setRecorrido(null)
      setCierre(undefined)
      setResultados({})
      setAviso('')
      setRecarga((n) => n + 1)
    } catch (fallo) {
      setErrorCierre(fallo instanceof Error ? fallo.message : 'No se pudo iniciar el intento.')
    } finally {
      setGuardandoCierre(false)
    }
  }

  const botonReintentar = (
    <button
      type="button"
      className="curso-boton curso-boton-principal"
      disabled={guardandoCierre}
      onClick={() => void comenzarOtroIntento()}
    >
      Empezar un nuevo intento
    </button>
  )

  return (
    <Modal
      abierto
      onCerrar={onCerrar}
      ancho={1440}
      titulo={recorrido?.titulo ?? curso.titulo ?? 'Capacitación'}
      subtitulo={vistaPrevia ? 'Vista previa del curso' : 'Recorrido de la capacitación'}
      className={`curso-flotante ${oscuro ? 'curso-flotante-oscuro' : 'curso-flotante-claro'} ${expandido ? 'curso-flotante-expandido' : ''}`}
      footer={
        paso &&
        !cierre &&
        !recorrido?.puedeReintentar && (
          <div className="curso-pie">
            <div className="curso-progreso">
              <span>Progreso del curso</span>
              <strong aria-live="polite">
                {totalCompletadas}/{pasos.length}
              </strong>
              <progress
                aria-label="Progreso del curso"
                max={pasos.length}
                value={totalCompletadas}
              />
            </div>
            <nav aria-label="Navegación entre secciones" className="curso-paginacion">
              {opciones.permitirRetroceder ? (
                <button
                  type="button"
                  className="curso-boton"
                  disabled={indice === 0}
                  onClick={() => irA(pasos[indice - 1].id)}
                >
                  <ArrowLeft aria-hidden /> Anterior
                </button>
              ) : (
                <span />
              )}
              <span aria-live="polite">
                Paso {indice + 1} de {pasos.length}
              </span>
              {indice < pasos.length - 1 ? (
                <button
                  type="button"
                  className="curso-boton curso-boton-principal"
                  disabled={!permiteIr(indice + 1)}
                  onClick={() => irA(pasos[indice + 1].id)}
                >
                  Siguiente <ArrowRight aria-hidden />
                </button>
              ) : (
                <button
                  type="button"
                  className="curso-boton curso-boton-principal"
                  disabled={
                    vistaPrevia
                      ? !completadas.has(paso.id)
                      : totalCompletadas !== pasos.length || guardandoCierre
                  }
                  onClick={() => void finalizar()}
                >
                  {vistaPrevia
                    ? 'Cerrar curso'
                    : guardandoCierre
                      ? 'Guardando…'
                      : 'Finalizar curso'}
                </button>
              )}
            </nav>
          </div>
        )
      }
    >
      {cierre ? (
        <section
          className="curso-panel mx-auto max-w-2xl space-y-4 p-8 text-center"
          aria-live="polite"
        >
          <CheckCircle2 className="curso-completado mx-auto size-12" aria-hidden />
          <h2 className="text-3xl font-semibold">
            {cierre.aprobada ? '¡Felicitaciones!' : 'Curso completado'}
          </h2>
          <p>
            {cierre.aprobada
              ? 'Aprobaste la capacitación y tu certificado ya está disponible.'
              : 'Tu avance y tu nota se guardaron. Para obtener el certificado debes alcanzar la nota mínima.'}
          </p>
          <p className="text-xl font-semibold">
            {cierre.nota.toLocaleString('es-PE', { maximumFractionDigits: 2 })} de 20
          </p>
          <nav
            aria-label="Acciones al finalizar el curso"
            className="flex flex-wrap justify-center gap-3"
          >
            {cierre.puedeReintentar && botonReintentar}
            {cierre.codigo && (
              <a
                className="curso-boton curso-boton-principal"
                href={`/certificados/${cierre.codigo}/documento`}
              >
                Ver certificado
              </a>
            )}
            <button type="button" className="curso-boton" onClick={onCerrar}>
              Volver al curso
            </button>
            <a href="/trabajador/capacitaciones" className="curso-boton">
              <ArrowLeft aria-hidden />
              Volver a mis capacitaciones
            </a>
          </nav>
          {errorCierre && <p role="alert">{errorCierre}</p>}
        </section>
      ) : recorrido?.puedeReintentar ? (
        <section className="curso-panel mx-auto max-w-xl space-y-4 p-8 text-center">
          <h2 className="text-2xl font-semibold">Nuevo intento del curso</h2>
          <p>Vuelve a responder las preguntas y completa las actividades desde el inicio.</p>
          {botonReintentar}
          {errorCierre && <p role="alert">{errorCierre}</p>}
        </section>
      ) : error ? (
        <div role="alert" className="curso-panel space-y-3">
          <p>{error}</p>
          <button
            type="button"
            className="curso-boton"
            onClick={() => {
              setError('')
              setRecarga((n) => n + 1)
            }}
          >
            Reintentar
          </button>
        </div>
      ) : !recorrido ? (
        <CargaContenido mensaje="Cargando el recorrido…" className="curso-panel" />
      ) : !pasos.length ? (
        <p className="curso-panel">Esta capacitación aún no tiene secciones.</p>
      ) : (
        <div className="curso-rejilla">
          <nav aria-label="Secciones del curso" className="curso-indice">
            <label className="curso-selector">
              Sección
              <select value={paso?.id ?? ''} onChange={(event) => irA(event.target.value)}>
                {!paso && <option value="">Selecciona una sección</option>}
                {pasos.map(({ id, titulo }, i) => (
                  <option key={id} value={id} disabled={!permiteIr(i)}>
                    {i + 1}. {titulo}
                    {completadas.has(id) ? ' ✓' : ''}
                  </option>
                ))}
              </select>
            </label>
            <ol>
              {pasos.map((item, i) => {
                const Icono = iconos[item.tipo]
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      aria-current={paso?.id === item.id ? 'step' : undefined}
                      disabled={!permiteIr(i)}
                      onClick={() => irA(item.id)}
                    >
                      <Icono aria-hidden />
                      <span>
                        <strong>
                          {i + 1}. {item.titulo}
                        </strong>
                        <small>
                          {completadas.has(item.id)
                            ? 'Completado'
                            : item.tipo === 'DIAPOSITIVAS' && item.pantalla
                              ? 'Pantalla'
                              : nombres[item.tipo]}
                        </small>
                      </span>
                      {completadas.has(item.id) ? (
                        <CheckCircle2 className="curso-completado" aria-hidden />
                      ) : (
                        !permiteIr(i) && <Lock aria-hidden />
                      )}
                    </button>
                  </li>
                )
              })}
            </ol>
          </nav>
          <div ref={cuerpoPaso} className="curso-contenido min-w-0 space-y-4">
            {errorCierre && (
              <p role="alert" className="curso-feedback" data-correcta="false">
                {errorCierre}
              </p>
            )}
            <header className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                {paso && (
                  <p className="curso-etiqueta">
                    <BookOpen aria-hidden /> Sección {indice + 1} de {pasos.length}
                  </p>
                )}
                <h2
                  ref={tituloPaso}
                  tabIndex={-1}
                  className="mt-1 break-words text-xl font-semibold tracking-tight focus:outline-none sm:text-2xl"
                >
                  {paso?.titulo ?? 'Sección no disponible'}
                </h2>
              </div>
              <div className="flex shrink-0 flex-wrap items-center justify-end gap-2">
                <button
                  type="button"
                  className="curso-boton"
                  aria-label={expandido ? 'Restaurar tamaño' : 'Expandir reproductor'}
                  title={expandido ? 'Restaurar tamaño' : 'Expandir reproductor'}
                  onClick={() => setExpandido((valor) => !valor)}
                >
                  {expandido ? <Minimize2 aria-hidden /> : <Maximize2 aria-hidden />}
                </button>
                {vistaPrevia && (
                  <button
                    type="button"
                    className="curso-boton curso-dispositivo"
                    aria-pressed={vistaMovil}
                    onClick={() => setVistaMovil((valor) => !valor)}
                  >
                    Vista móvil
                  </button>
                )}
                <button
                  type="button"
                  className="curso-boton curso-tema"
                  aria-label={oscuro ? 'Usar tema claro' : 'Usar tema oscuro'}
                  onClick={() => setOscuro((valor) => !valor)}
                >
                  {oscuro ? <Sun aria-hidden /> : <Moon aria-hidden />}
                </button>
              </div>
            </header>
            {aviso && (
              <p role="status" className="curso-etiqueta">
                {aviso}
              </p>
            )}
            {paso && (
              <p
                className={
                  completadas.has(paso.id) ? 'curso-etiqueta curso-completado' : 'curso-etiqueta'
                }
                aria-live="polite"
              >
                {completadas.has(paso.id) ? (
                  <>
                    <CheckCircle2 aria-hidden /> Sección completada
                  </>
                ) : (
                  'Completa esta sección para continuar.'
                )}
              </p>
            )}
            {paso ? (
              <LimiteActividad
                key={`${paso.id}:${actividad}`}
                alReintentar={() => setActividad((n) => n + 1)}
              >
                <Suspense
                  fallback={
                    <CargaContenido mensaje="Cargando la actividad…" className="curso-panel" />
                  }
                >
                  <div className={`curso-actividad ${vistaMovil ? 'curso-actividad-movil' : ''}`}>
                    <ContenidoPaso
                      cursoId={cursoId}
                      paso={paso}
                      espacio={espacio}
                      preguntas={preguntas}
                      opciones={opciones}
                      respuestas={progreso.respuestas[paso.id] ?? {}}
                      alResponder={(id, respuesta) =>
                        setProgreso((previo) => ({
                          ...previo,
                          respuestas: {
                            ...previo.respuestas,
                            [paso.id]: { ...previo.respuestas[paso.id], [id]: respuesta },
                          },
                        }))
                      }
                      resultado={resultados[paso.id]}
                      alCalificar={(resultado) => {
                        setResultados((previos) => ({ ...previos, [paso.id]: resultado }))
                        completar()
                      }}
                      alCompletar={completar}
                      completado={completadas.has(paso.id)}
                    />
                  </div>
                </Suspense>
              </LimiteActividad>
            ) : (
              <p role="alert" className="curso-panel">
                Selecciona otra sección en el índice.
              </p>
            )}
          </div>
        </div>
      )}
    </Modal>
  )
}

function ContenidoPaso({
  cursoId,
  paso,
  espacio,
  preguntas,
  opciones,
  respuestas,
  alResponder,
  resultado,
  alCalificar,
  alCompletar,
  completado,
}: {
  cursoId: string
  paso: Paso
  espacio: Espacio
  preguntas?: PreguntaDto[]
  opciones: OpcionesReproductorDto
  respuestas: RespuestasPantalla
  alResponder: (id: string, respuesta: RespuestasPantalla[string]) => void
  resultado?: EvaluatedGame
  alCalificar: (resultado: EvaluatedGame) => void
  alCompletar: () => void
  completado: boolean
}) {
  if (paso.tipo === 'PREGUNTAS' || (paso.tipo === 'DIAPOSITIVAS' && paso.pantalla)) {
    return (
      <Pantalla
        cursoId={cursoId}
        capsulaId={paso.tipo === 'PREGUNTAS' ? undefined : paso.id}
        espacio={espacio}
        integrado
        permitirRetroceder={opciones.permitirRetroceder}
        respuestasGuardadas={respuestas}
        alResponder={alResponder}
        alCompletar={alCompletar}
      />
    )
  }
  if (paso.tipo === 'JUEGO')
    return (
      <Juego
        cursoId={cursoId}
        capsulaId={paso.id}
        vistaPrevia={espacio !== 'trabajador'}
        permitirRetroceder={opciones.permitirRetroceder}
        permitirRepetir={opciones.permitirRepetirJuegos}
        resultadoInicial={resultado}
        alCompletar={alCalificar}
      />
    )
  if (paso.tipo === 'DIAPOSITIVAS')
    return (
      <Diapositivas cursoId={cursoId} capsulaId={paso.id} integrado alCompletar={alCompletar} />
    )
  if (espacio !== 'trabajador')
    return (
      <VideoCurso
        cursoId={cursoId}
        capsulaId={paso.id}
        preguntas={preguntas}
        alCompletar={alCompletar}
      />
    )
  return (
    <div className="curso-panel space-y-3">
      <p>El reproductor de video todavía no está disponible en este curso.</p>
      {!completado && (
        <button type="button" className="curso-boton" onClick={alCompletar}>
          Continuar sin el video
        </button>
      )}
    </div>
  )
}

function VideoCurso({
  cursoId,
  capsulaId,
  preguntas,
  alCompletar,
}: {
  cursoId: string
  capsulaId: string
  preguntas?: PreguntaDto[]
  alCompletar: () => void
}) {
  const [banco, setBanco] = useState<PreguntaDto[]>()
  const [error, setError] = useState('')

  useEffect(() => {
    if (preguntas) return
    let vigente = true
    void preguntasApi<PreguntasDto>(cursoId).then(
      (resultado) => {
        if (vigente) setBanco(resultado.preguntas)
      },
      (fallo: Error) => {
        if (vigente) setError(fallo.message)
      },
    )
    return () => {
      vigente = false
    }
  }, [cursoId, preguntas])

  const disponibles = preguntas ?? banco
  if (error)
    return (
      <p role="alert" className="curso-panel">
        {error}
      </p>
    )
  if (!disponibles)
    return <CargaContenido mensaje="Cargando preguntas del video…" className="curso-panel" />
  return (
    <ReproductorVideo
      cursoId={cursoId}
      capsulaId={capsulaId}
      preguntas={disponibles}
      alCompletar={alCompletar}
    />
  )
}
