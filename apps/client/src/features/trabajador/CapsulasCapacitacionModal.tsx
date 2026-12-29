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
import type {
  CapsulasDeMiCapacitacionDto,
  EventoRecorridoDto,
  PosicionSeccionDto,
  PuntoGuardadoDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { unirPuntos, type Progreso, type ProgresoLocal } from './puntoGuardado'
import { formatoNota } from './formatoNota'
import type { RecorridoDto } from '@apollo/shared/src/dtos/capsula.dto'
import type { OpcionesReproductorDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import type { EvaluatedGame } from '@apollo/schemas'
import type { BorradorJuego } from '../player/juegos/JuegoTrabajadorPage'
import type { RespuestasPantalla } from '../admin/capacitaciones/PantallaCursoPage'
import { Modal } from '../../shared/components/ui/Modal'
import { visorCurso } from './cursoDirecto'
import { CargaContenido } from '../../shared/components/ui/Carga'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import { EnlaceIdentidadCertificado } from './EnlaceIdentidadCertificado'
import type { PreguntaDto, PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { preguntasApi } from '../preguntas/preguntas'
import { ExamenFinal } from './ExamenFinal'
import { idEnvio } from '../../shared/lib/idEnvio'
import './curso-flotante.css'

/** HU-47 CA1: cada cuánto se guarda el avance mientras el trabajador avanza. */
export const INTERVALO_GUARDADO_MS = 10_000
/** Límite del navegador para enviar con `keepalive` al cerrar la página. */
const MAX_KEEPALIVE = 60_000
/** Debajo del máximo que acepta la API (96 KB). */
const MAX_PUNTO = 90_000
const EVENTOS_POR_ENVIO = 200
/** Errores que se arreglan solos al reintentar (sesión, espera, saturación). */
const REINTENTABLES = new Set([401, 408, 429])

type EventoPendiente = {
  [T in EventoRecorridoDto['tipo']]: Omit<
    Extract<EventoRecorridoDto, { tipo: T }>,
    'clave' | 'ocurridoEn'
  >
}[EventoRecorridoDto['tipo']]

const Juego = lazy(() => import('../player/juegos/JuegoTrabajadorPage'))
const Pantalla = lazy(() => import('../admin/capacitaciones/PantallaCursoPage'))
const VideoTrabajador = lazy(() => import('./video/VideoTrabajador'))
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
  reintentarDesde?: string
}
const sinProgreso: Progreso = { completadas: [], respuestas: {} }
const opcionesIniciales = { permitirRetroceder: true, permitirRepetirJuegos: false }

function claveProgreso(base: string, recorrido: Recorrido) {
  return [base, recorrido.versionRecorrido ?? '1', recorrido.intento].filter(Boolean).join(':')
}

function pasosDe(recorrido: Recorrido): Paso[] {
  return [
    ...recorrido.capsulas,
    ...(recorrido.preguntasSueltas
      ? [{ id: 'preguntas', titulo: 'Evaluación final', tipo: 'PREGUNTAS' as const }]
      : []),
  ]
}

function leerProgreso(clave: string | undefined): ProgresoLocal {
  if (!clave) return sinProgreso
  try {
    const datos = JSON.parse(localStorage.getItem(clave) ?? 'null') as ProgresoLocal | null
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
  PREGUNTAS: 'Evaluación',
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
  onVerResultado,
}: {
  capacitacion: CursoSeleccionado | null
  /** `guardado` se resuelve cuando el servidor ya tiene el último punto (HU-47). */
  onCerrar: (guardado?: Promise<void>) => void
  espacio?: Espacio
  preguntas?: PreguntaDto[]
  /** HU-55: al finalizar, cierra el reproductor para mostrar el detalle de la nota. */
  onVerResultado?: () => void
}) {
  return capacitacion ? (
    <Reproductor
      key={`${espacio}:${capacitacion.id}:${capacitacion.capsulaId ?? ''}`}
      curso={capacitacion}
      espacio={espacio}
      preguntas={preguntas}
      onCerrar={onCerrar}
      onVerResultado={onVerResultado}
    />
  ) : null
}

function Reproductor({
  curso,
  espacio,
  preguntas,
  onCerrar,
  onVerResultado,
}: {
  curso: CursoSeleccionado
  espacio: Espacio
  preguntas?: PreguntaDto[]
  /** `guardado` se resuelve cuando el servidor ya tiene el último punto (HU-47). */
  onCerrar: (guardado?: Promise<void>) => void
  onVerResultado?: () => void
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
  const [sinGuardarAviso, setSinGuardarAviso] = useState('')
  const [cierre, setCierre] = useState<{
    nota: number
    aprobada: boolean
    codigo: string | null
    certificadoRetenido?: boolean
    puedeReintentar?: boolean
    reintentarDesde?: string
    vencido?: boolean
  }>()
  const [examenAgotado, setExamenAgotado] = useState(false)
  const cierreEnCurso = useRef(false)
  const [guardandoCierre, setGuardandoCierre] = useState(false)
  const [errorCierre, setErrorCierre] = useState('')
  const tituloPaso = useRef<HTMLHeadingElement>(null)
  const cuerpoPaso = useRef<HTMLDivElement>(null)
  /** HU-47: posición dentro de cada sección (cambia seguido: no re-renderiza). */
  const posiciones = useRef<Record<string, PosicionSeccionDto>>({})
  const eventosPendientes = useRef<EventoRecorridoDto[]>([])
  /** HU-47: hay cambios sin enviar al servidor. */
  const sucio = useRef(false)
  const enviando = useRef(false)
  const cambiandoSeccion = useRef(false)
  const [guardandoSeccion, setGuardandoSeccion] = useState(false)
  /** El intento terminó o cambió: ya no se guarda nada. */
  const sinGuardar = useRef(false)
  /** Identifica esta pestaña y ordena sus envíos: el servidor descarta uno que llegue tarde. */
  const origen = useRef(idEnvio())
  const secuencia = useRef(0)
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
          const anterior = unirPuntos(
            leerProgreso(claveBase && claveProgreso(claveBase, trabajador)),
            trabajador.puntoGuardado,
          )
          sucio.current = false
          sinGuardar.current = !!trabajador.puedeReintentar
          setSinGuardarAviso('')
          const pasos = pasosDe(trabajador)
          const juegos = new Set(trabajador.juegosCompletados)
          // HU-45: un video está completo solo si el servidor lo validó, no por lo guardado aquí.
          const videos = new Set(trabajador.videosCompletados)
          const completadas = pasos
            .filter(({ tipo, id }) =>
              tipo === 'JUEGO'
                ? juegos.has(id)
                : tipo === 'VIDEO'
                  ? videos.has(id)
                  : trabajador.versionRecorrido
                    ? trabajador.puntoGuardado?.completadas.includes(id)
                    : anterior.completadas.includes(id),
            )
            .map(({ id }) => id)
          const pendiente = pasos.findIndex(({ id }) => !completadas.includes(id))
          const disponible = pendiente === -1 ? pasos.length - 1 : pendiente
          const habilitadas = new Set(pasos.slice(0, disponible + 1).map(({ id }) => id))
          posiciones.current = Object.fromEntries(
            Object.entries(anterior.posiciones).filter(([id]) => habilitadas.has(id)),
          )
          eventosPendientes.current = (anterior.eventos ?? []).filter((evento) =>
            'capsulaId' in evento
              ? habilitadas.has(evento.capsulaId)
              : habilitadas.has('preguntas'),
          )
          const pedido = pasos.findIndex(({ id }) => id === curso.capsulaId)
          // HU-47 CA2: sin una sección pedida, se continúa donde quedó (en cualquier dispositivo).
          const solicitado =
            pedido !== -1 ? pedido : pasos.findIndex(({ id }) => id === anterior.seccionId)
          const permiteVolver = trabajador.opcionesReproductor?.permitirRetroceder ?? true
          const abrirSolicitado =
            solicitado !== -1 &&
            solicitado <= disponible &&
            (permiteVolver || solicitado === disponible)
          if (pedido !== -1 && !abrirSolicitado) {
            setAviso(
              permiteVolver
                ? 'Continúa desde la primera sección pendiente.'
                : 'El curso se abre en la sección donde puedes continuar.',
            )
          }
          setProgreso({
            completadas: pasos
              .slice(0, pendiente === -1 ? pasos.length : pendiente)
              .map(({ id }) => id),
            respuestas: Object.fromEntries(
              Object.entries(anterior.respuestas).filter(([id]) => habilitadas.has(id)),
            ),
          })
          setSeleccion(pasos[abrirSolicitado ? solicitado : disponible]?.id)
          setRecorrido(trabajador)
        }
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [cursoId, curso.capsulaId, claveBase, recarga, vistaPrevia])

  // Últimos valores para guardar desde temporizadores y eventos de salida.
  const actual = useRef({ recorrido, seleccion, progreso })
  actual.current = { recorrido, seleccion, progreso }

  const guardarCopiaLocal = useCallback(() => {
    const { recorrido, seleccion, progreso } = actual.current
    if (!recorrido || !claveBase) return
    try {
      const copia: ProgresoLocal = {
        ...progreso,
        seccionId: seleccion,
        posiciones: posiciones.current,
        eventos: eventosPendientes.current,
      }
      localStorage.setItem(claveProgreso(claveBase, recorrido), JSON.stringify(copia))
    } catch {
      // El progreso sigue disponible mientras el reproductor está abierto.
    }
  }, [claveBase])

  const anotarEvento = useCallback(
    (evento: EventoPendiente) => {
      if (vistaPrevia || sinGuardar.current) return
      eventosPendientes.current.push({
        ...evento,
        clave: idEnvio(),
        ocurridoEn: new Date().toISOString(),
      })
      sucio.current = true
      guardarCopiaLocal()
    },
    [vistaPrevia, guardarCopiaLocal],
  )

  /**
   * HU-47 CA1: envía el punto actual al servidor si hubo cambios. Indica si el servidor
   * confirmó este envío: `sucio` no sirve para saberlo, porque también lo activa un cambio
   * que llega mientras se espera la respuesta.
   */
  const enviarAvance = useCallback(
    function guardar(alSalir = false): Promise<boolean> {
      const { recorrido, seleccion, progreso } = actual.current
      const nada = Promise.resolve(false)
      if (vistaPrevia || !recorrido?.versionRecorrido || sinGuardar.current) return nada
      if ((!sucio.current && !eventosPendientes.current.length) || (enviando.current && !alSalir))
        return nada
      guardarCopiaLocal()
      let punto: PuntoGuardadoDto = {
        version: recorrido.versionRecorrido,
        origen: origen.current,
        secuencia: ++secuencia.current,
        ...(recorrido.intento ? { intento: recorrido.intento } : {}),
        ...(seleccion ? { seccionId: seleccion } : {}),
        completadas: progreso.completadas,
        respuestas: progreso.respuestas,
        posiciones: posiciones.current,
      }
      // Muchas preguntas con explicaciones largas: se guardan solo las elecciones (sin textos).
      if (JSON.stringify(punto).length > MAX_PUNTO)
        punto = {
          ...punto,
          respuestas: Object.fromEntries(
            Object.entries(punto.respuestas).map(([seccion, porPregunta]) => [
              seccion,
              Object.fromEntries(
                Object.entries(porPregunta).map(([id, { ids, correcta }]) => [
                  id,
                  correcta === undefined
                    ? { ids }
                    : { ids, correcta, respuestas: [], explicacion: '' },
                ]),
              ),
            ]),
          ),
        }
      const tamanoPunto = JSON.stringify(punto).length
      const lote: EventoRecorridoDto[] = []
      let espacio =
        (alSalir && tamanoPunto < MAX_KEEPALIVE ? MAX_KEEPALIVE : MAX_PUNTO) - tamanoPunto - 20
      for (const evento of eventosPendientes.current.slice(0, EVENTOS_POR_ENVIO)) {
        espacio -= JSON.stringify(evento).length + 1
        if (espacio < 0 && lote.length) break
        lote.push(evento)
      }
      const cuerpo = JSON.stringify({ ...punto, eventos: lote })
      let confirmado = false
      sucio.current = false
      enviando.current = true
      return apiFetch(`/api/mis-capacitaciones/${cursoId}/avance`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: cuerpo,
        // Al cerrar la pestaña el navegador termina el envío aunque la página se vaya.
        keepalive: alSalir && cuerpo.length < MAX_KEEPALIVE,
      })
        .then(async (respuesta) => {
          if (respuesta.ok) {
            confirmado = true
            const recibidos = new Set(lote.map(({ clave }) => clave))
            eventosPendientes.current = eventosPendientes.current.filter(
              ({ clave }) => !recibidos.has(clave),
            )
            guardarCopiaLocal()
            return
          }
          if (respuesta.status >= 500 || REINTENTABLES.has(respuesta.status)) {
            sucio.current = true
            return
          }
          // 409 (cambió el intento o el recorrido), 403 (ya no puede avanzar) u otro
          // rechazo: reintentar no lo arregla. Se deja de guardar y se avisa.
          sinGuardar.current = true
          const datos = await respuesta.json().catch(() => null)
          const motivo =
            respuesta.status === 413
              ? 'El avance es demasiado grande para guardarlo.'
              : typeof datos?.message === 'string'
                ? datos.message
                : ''
          setSinGuardarAviso(`Tu avance ya no se está guardando. ${motivo}`.trim())
        })
        .catch(() => {
          sucio.current = true
        })
        .finally(() => {
          enviando.current = false
          if (confirmado && !alSalir && eventosPendientes.current.length) void guardar()
        })
        .then(() => confirmado)
    },
    [cursoId, vistaPrevia, guardarCopiaLocal],
  )
  const guardarAvance = useCallback(
    async (alSalir?: boolean) => {
      await enviarAvance(alSalir)
    },
    [enviarAvance],
  )

  /** CA1: al salir de la capacitación se guarda antes de que el curso recargue su avance. */
  const cerrar = () => onCerrar(guardarAvance(true))

  const guardarAntesDelExamen = useCallback(() => {
    // Incluye el último módulo aunque el guardado periódico todavía no haya ocurrido.
    sucio.current = true
    return guardarAvance(true)
  }, [guardarAvance])

  // Cada cambio de sección, completado o respuesta queda pendiente de guardar.
  useEffect(() => {
    if (!recorrido) return
    sucio.current = true
    guardarCopiaLocal()
  }, [recorrido, seleccion, progreso, guardarCopiaLocal])

  useEffect(() => {
    if (eventosPendientes.current.some(({ tipo }) => tipo === 'RESPUESTA_PREGUNTA'))
      void guardarAvance()
  }, [progreso.respuestas, guardarAvance])

  useEffect(() => {
    if (vistaPrevia) return
    const reloj = setInterval(() => guardarAvance(), INTERVALO_GUARDADO_MS)
    const alOcultar = () => {
      if (document.visibilityState === 'hidden') guardarAvance(true)
    }
    const alSalir = () => guardarAvance(true)
    document.addEventListener('visibilitychange', alOcultar)
    window.addEventListener('pagehide', alSalir)
    return () => {
      clearInterval(reloj)
      document.removeEventListener('visibilitychange', alOcultar)
      window.removeEventListener('pagehide', alSalir)
      // CA1: al salir de la capacitación (cerrar el reproductor) también se guarda.
      guardarAvance(true)
    }
  }, [guardarAvance, vistaPrevia])

  const posicionar = useCallback(
    (id: string, cambio: PosicionSeccionDto | null) => {
      if (cambio?.diapositiva !== undefined)
        anotarEvento({ tipo: 'DIAPOSITIVA_VISTA', capsulaId: id, diapositiva: cambio.diapositiva })
      const previa = posiciones.current[id]
      const nueva = { ...previa, ...cambio }
      if (cambio === null) {
        if (!previa?.juego) return
        delete nueva.juego
      }
      if (JSON.stringify(nueva) === JSON.stringify(previa)) return
      posiciones.current = { ...posiciones.current, [id]: nueva }
      sucio.current = true
    },
    [anotarEvento],
  )

  const abrirPantalla = useCallback(
    (capsulaId: string) => {
      anotarEvento({ tipo: 'PANTALLA_VISTA', capsulaId })
    },
    [anotarEvento],
  )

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
    if (destino < 0 || destino >= pasos.length || guardandoSeccion) return false
    if (!paso || destino === indice) return true
    if (destino < indice) return opciones.permitirRetroceder
    return pasos.slice(0, destino).every(({ id }) => completadas.has(id))
  }

  async function irA(id: string) {
    const destino = pasos.findIndex((item) => item.id === id)
    if (cambiandoSeccion.current || paso?.id === id || !permiteIr(destino)) return
    if (!vistaPrevia && recorrido?.versionRecorrido && destino > indice) {
      cambiandoSeccion.current = true
      setGuardandoSeccion(true)
      try {
        // El servidor debe confirmar el avance antes de abrir la siguiente cápsula.
        sucio.current = true
        if (!(await enviarAvance(true))) {
          setAviso('No se pudo confirmar el avance. Vuelve a intentar antes de continuar.')
          return
        }
      } finally {
        cambiandoSeccion.current = false
        setGuardandoSeccion(false)
      }
    }
    setAviso('')
    setSeleccion(id)
    if (cuerpoPaso.current) cuerpoPaso.current.scrollTop = 0
    const modal = cuerpoPaso.current?.closest('[data-modal-cuerpo]')
    if (modal) modal.scrollTop = 0
    requestAnimationFrame(() => tituloPaso.current?.focus({ preventScroll: true }))
  }

  async function finalizar(porVencimiento = false) {
    if (vistaPrevia) {
      cerrar()
      return
    }
    if (cierreEnCurso.current || (!porVencimiento && totalCompletadas !== pasos.length)) return
    cierreEnCurso.current = true
    setGuardandoCierre(true)
    setErrorCierre('')
    try {
      if (!porVencimiento && recorrido?.versionRecorrido && paso?.tipo === 'DIAPOSITIVAS') {
        sucio.current = true
        if (!(await enviarAvance(true)))
          throw new Error('No se pudo guardar la última cápsula. Vuelve a intentar.')
      }
      while (!porVencimiento && eventosPendientes.current.length > EVENTOS_POR_ENVIO) {
        const pendientes = eventosPendientes.current.length
        await guardarAvance(true)
        if (eventosPendientes.current.length >= pendientes)
          throw new Error('No se pudo guardar la actividad pendiente. Vuelve a intentar.')
      }
      const eventos = porVencimiento ? [] : [...eventosPendientes.current]
      const respuesta = await apiFetch(`/api/mis-capacitaciones/${cursoId}/finalizar`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          version: recorrido?.versionRecorrido,
          intento: recorrido?.intento,
          secciones: progreso.completadas.filter((id) => id !== 'preguntas'),
          eventos,
          respuestas: Object.fromEntries(
            Object.values(progreso.respuestas).flatMap((seccion) =>
              Object.entries(seccion).map(([id, respuesta]) => [id, respuesta.ids]),
            ),
          ),
        }),
      })
      const datos = await respuesta.json().catch(() => null)
      if (!respuesta.ok) throw new Error(datos?.message ?? 'No se pudo guardar la finalización.')
      // HU-47: el intento terminó; el punto guardado ya no se usa.
      sinGuardar.current = true
      eventosPendientes.current = []
      guardarCopiaLocal()
      setCierre(datos)
    } catch (fallo) {
      setErrorCierre(fallo instanceof Error ? fallo.message : 'No se pudo guardar la finalización.')
    } finally {
      cierreEnCurso.current = false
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
      setExamenAgotado(false)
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

  /** HU-54: mientras corre la espera entre intentos se avisa desde cuándo, sin botón. */
  function accionReintentar(desde?: string) {
    if (!desde || Date.parse(desde) <= Date.now()) return botonReintentar
    const fecha = new Date(desde).toLocaleString('es-PE', {
      timeZone: 'America/Lima',
      dateStyle: 'short',
      timeStyle: 'short',
    })
    return <p role="status">Podrás empezar un nuevo intento desde el {fecha} (hora de Perú)</p>
  }

  return (
    <Modal
      abierto
      onCerrar={cerrar}
      // El resultado y el nuevo intento son tarjetas cortas: un modal más angosto evita márgenes vacíos.
      ancho={cierre || recorrido?.puedeReintentar ? 720 : 1440}
      titulo={recorrido?.titulo ?? curso.titulo ?? 'Capacitación'}
      subtitulo={
        vistaPrevia
          ? 'Vista previa del curso. El avance y los resultados no se guardan.'
          : 'Recorrido de la capacitación'
      }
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
                      : (!examenAgotado && totalCompletadas !== pasos.length) || guardandoCierre
                  }
                  onClick={() => void finalizar(examenAgotado)}
                >
                  {vistaPrevia
                    ? 'Cerrar curso'
                    : guardandoCierre
                      ? 'Guardando…'
                      : examenAgotado
                        ? 'Ver resultado'
                        : 'Finalizar curso'}
                </button>
              )}
            </nav>
          </div>
        )
      }
    >
      {cierre ? (
        <section className="space-y-4 py-6 text-center" aria-live="polite">
          <CheckCircle2 className="curso-completado mx-auto size-12" aria-hidden />
          <h2 className="text-3xl font-semibold">
            {cierre.vencido
              ? 'Examen vencido'
              : cierre.aprobada
                ? '¡Felicitaciones!'
                : 'Curso completado'}
          </h2>
          {cierre.vencido && <p>Se agotó el tiempo. Se calificaron las respuestas guardadas.</p>}
          <p>
            {cierre.aprobada
              ? cierre.codigo
                ? 'Aprobaste la capacitación y tu certificado ya está disponible.'
                : 'Aprobaste la capacitación. Tu certificado queda retenido hasta que se verifique tu identidad.'
              : 'Tu avance y tu nota se guardaron. Para obtener el certificado debes alcanzar la nota mínima.'}
          </p>
          <p className="text-xl font-semibold">{formatoNota(cierre.nota)} de 20</p>
          <nav
            aria-label="Acciones al finalizar el curso"
            className="flex flex-wrap justify-center gap-3"
          >
            {cierre.puedeReintentar && accionReintentar(cierre.reintentarDesde)}
            {cierre.codigo ? (
              <a
                className="curso-boton curso-boton-principal"
                href={`/certificados/${cierre.codigo}/documento`}
              >
                Ver certificado
              </a>
            ) : (
              cierre.aprobada && (
                <EnlaceIdentidadCertificado className="curso-boton curso-boton-principal" />
              )
            )}
            {onVerResultado && (
              <button
                type="button"
                className="curso-boton"
                onClick={() => {
                  onVerResultado()
                  cerrar()
                }}
              >
                Ver el detalle de mi nota
              </button>
            )}
            <button type="button" className="curso-boton" onClick={cerrar}>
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
        <section className="space-y-4 py-6 text-center">
          <h2 className="text-2xl font-semibold">Nuevo intento del curso</h2>
          <p>Vuelve a responder las preguntas y completa las actividades desde el inicio.</p>
          {accionReintentar(recorrido.reintentarDesde)}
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
            {sinGuardarAviso && (
              <p role="alert" className="curso-feedback" data-correcta="false">
                {sinGuardarAviso}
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
                      guardarAntesDelExamen={guardarAntesDelExamen}
                      paso={paso}
                      espacio={espacio}
                      preguntas={preguntas}
                      opciones={opciones}
                      version={recorrido?.versionRecorrido}
                      intento={recorrido?.intento}
                      respuestas={progreso.respuestas[paso.id] ?? {}}
                      alResponder={(id, respuesta) => {
                        if (paso.tipo === 'PREGUNTAS')
                          anotarEvento({
                            tipo: 'RESPUESTA_PREGUNTA',
                            preguntaId: id,
                            ids: respuesta.ids,
                          })
                        setProgreso((previo) => ({
                          ...previo,
                          respuestas: {
                            ...previo.respuestas,
                            [paso.id]: { ...previo.respuestas[paso.id], [id]: respuesta },
                          },
                        }))
                      }}
                      resultado={resultados[paso.id]}
                      alCalificar={(resultado) => {
                        setResultados((previos) => ({ ...previos, [paso.id]: resultado }))
                        completar()
                      }}
                      alCompletar={completar}
                      antesDeAbrirExamen={guardarAvance}
                      alVencer={() => {
                        setExamenAgotado(true)
                        void finalizar(true)
                      }}
                      posicion={posiciones.current[paso.id]}
                      alPosicionar={posicionar}
                      alAbrirPantalla={abrirPantalla}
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
  guardarAntesDelExamen,
  paso,
  espacio,
  preguntas,
  opciones,
  version,
  intento,
  respuestas,
  alResponder,
  resultado,
  alCalificar,
  alCompletar,
  alVencer,
  antesDeAbrirExamen,
  posicion,
  alPosicionar,
  alAbrirPantalla,
}: {
  cursoId: string
  guardarAntesDelExamen: () => Promise<void>
  paso: Paso
  espacio: Espacio
  preguntas?: PreguntaDto[]
  opciones: OpcionesReproductorDto
  version?: string
  intento?: string
  respuestas: RespuestasPantalla
  alResponder: (id: string, respuesta: RespuestasPantalla[string]) => void
  resultado?: EvaluatedGame
  alCalificar: (resultado: EvaluatedGame) => void
  alCompletar: () => void
  alVencer: () => void
  antesDeAbrirExamen: (alSalir?: boolean) => Promise<void>
  /** HU-47: dónde quedó en esta sección. */
  posicion?: PosicionSeccionDto
  alPosicionar: (id: string, cambio: PosicionSeccionDto | null) => void
  alAbrirPantalla: (id: string) => void
}) {
  const id = paso.id
  const alAbrir = useCallback(() => alAbrirPantalla(id), [id, alAbrirPantalla])
  const alCambiarDiapositiva = useCallback(
    (diapositiva: number) => alPosicionar(id, { diapositiva }),
    [id, alPosicionar],
  )
  const alCambiarJuego = useCallback(
    (juego: BorradorJuego | null) => alPosicionar(id, juego && { juego }),
    [id, alPosicionar],
  )
  const alAvanzarVideo = useCallback(
    (video: { segundo: number; respondidas: string[] }) => alPosicionar(id, video),
    [id, alPosicionar],
  )
  // HU-53: el trabajador rinde la evaluación final con preguntas al azar; el
  // creador y el administrador siguen probando todo el banco.
  if (paso.tipo === 'PREGUNTAS' && espacio === 'trabajador')
    return (
      <ExamenFinal
        cursoId={cursoId}
        guardarAvance={guardarAntesDelExamen}
        permitirRetroceder={opciones.permitirRetroceder}
        respuestas={respuestas}
        alResponder={alResponder}
        alCompletar={alCompletar}
        alVencer={alVencer}
        antesDeAbrir={antesDeAbrirExamen}
      />
    )
  if (paso.tipo === 'PREGUNTAS' || (paso.tipo === 'DIAPOSITIVAS' && paso.pantalla)) {
    return (
      <Pantalla
        cursoId={cursoId}
        capsulaId={paso.tipo === 'PREGUNTAS' ? undefined : paso.id}
        espacio={espacio}
        integrado
        permitirRetroceder={opciones.permitirRetroceder}
        respuestasGuardadas={respuestas}
        version={version}
        intento={intento}
        alAbrir={alAbrir}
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
        borrador={posicion?.juego}
        alCambiarBorrador={alCambiarJuego}
      />
    )
  if (paso.tipo === 'DIAPOSITIVAS')
    return (
      <visorCurso.Visor
        cursoId={cursoId}
        capsulaId={paso.id}
        integrado
        alCompletar={alCompletar}
        diapositivaInicial={posicion?.diapositiva}
        alCambiarDiapositiva={alCambiarDiapositiva}
      />
    )
  if (espacio !== 'trabajador')
    return (
      <VideoCurso
        cursoId={cursoId}
        capsulaId={paso.id}
        preguntas={preguntas}
        alCompletar={alCompletar}
        posicion={posicion}
        alAvanzar={alAvanzarVideo}
      />
    )
  // HU-45: el trabajador no puede adelantar el video ni saltarse la sección.
  return <VideoTrabajador cursoId={cursoId} capsulaId={paso.id} alCompletar={alCompletar} />
}

function VideoCurso({
  cursoId,
  capsulaId,
  preguntas,
  alCompletar,
  posicion,
  alAvanzar,
}: {
  cursoId: string
  capsulaId: string
  preguntas?: PreguntaDto[]
  alCompletar: () => void
  posicion?: PosicionSeccionDto
  alAvanzar?: (video: { segundo: number; respondidas: string[] }) => void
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
      posicionInicial={posicion}
      alAvanzar={alAvanzar}
    />
  )
}
