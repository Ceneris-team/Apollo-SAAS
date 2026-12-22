import type { EvaluatedGame } from '@apollo/schemas'
import { useCallback, useEffect, useState } from 'react'
import { juegoFetch } from './juegosApi'
import { GameEngine } from './components/GameEngine'
import { GameReview } from './components/GameReview'
import { CargaContenido } from '../../../shared/components/ui/Carga'
import { TemporizadoServidor, type EstadoTemporizador } from './templates/TemporizadoServidor'

interface JuegoAbierto {
  revisionId: string
  titulo?: string
  payload: unknown
  resultadoAnterior?: EvaluatedGame
  intento?: string
  temporizador?: EstadoTemporizador
}

/** HU-47: juego a medio jugar, atado a la revisión publicada. */
export interface BorradorJuego {
  revisionId: string
  estado: unknown
}

interface RespuestaPendiente {
  clave: string
  answer: unknown
}

export default function JuegoTrabajadorPage({
  cursoId,
  capsulaId,
  vistaPrevia = false,
  permitirRepetir = true,
  permitirRetroceder = true,
  resultadoInicial,
  alCompletar,
  borrador,
  alCambiarBorrador,
}: {
  cursoId: string
  capsulaId: string
  vistaPrevia?: boolean
  permitirRepetir?: boolean
  permitirRetroceder?: boolean
  resultadoInicial?: EvaluatedGame
  alCompletar?: (resultado: EvaluatedGame) => void
  borrador?: BorradorJuego
  /** null: el juego ya se calificó y no queda nada en curso. */
  alCambiarBorrador?: (borrador: BorradorJuego | null) => void
}) {
  const espacio = vistaPrevia ? 'capacitaciones' : 'mis-capacitaciones'
  const endpoint = `/api/${espacio}/${cursoId}/capsulas/${capsulaId}/juego`
  const [juego, setJuego] = useState<JuegoAbierto | null>(null)
  const [resultado, setResultado] = useState<EvaluatedGame | null>(resultadoInicial ?? null)
  const [fallo, setFallo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [pendiente, setPendiente] = useState<RespuestaPendiente | null>(null)
  const [ronda, setRonda] = useState(0)
  const [repetirTemporizado, setRepetirTemporizado] = useState(false)
  const [respuestaTiempo, setRespuestaTiempo] = useState<{
    itemId: string
    opcionId: string | null
  } | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void juegoFetch<JuegoAbierto>(
      vistaPrevia
        ? `${endpoint}/vista-previa`
        : repetirTemporizado
          ? `${endpoint}/temporizado/repetir`
          : endpoint,
      {
        signal: controller.signal,
        ...(repetirTemporizado && !vistaPrevia ? { method: 'POST' } : {}),
      },
    )
      .then((data) => {
        if (controller.signal.aborted) return
        setJuego(data)
        if (data.temporizador) setResultado(null)
        if (
          (ronda === 0 ||
            repetirTemporizado ||
            (data.payload as { templateId?: string })?.templateId === 'true_false') &&
          data.resultadoAnterior &&
          !data.temporizador
        )
          setResultado(data.resultadoAnterior)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted)
          setFallo(
            `${vistaPrevia ? 'No se pudo abrir la vista previa.' : 'No se pudo abrir el juego.'} ${error.message}`,
          )
      })
    return () => controller.abort()
  }, [endpoint, ronda, vistaPrevia, repetirTemporizado])

  const revisionId = juego?.revisionId
  const cambiarBorrador = useCallback(
    (estado: unknown) => {
      if (revisionId) alCambiarBorrador?.({ revisionId, estado })
    },
    [revisionId, alCambiarBorrador],
  )
  // Solo se retoma en la primera ronda y si el juego publicado sigue siendo el mismo.
  const borradorVigente =
    ronda === 0 && borrador && borrador.revisionId === revisionId ? borrador.estado : undefined

  function reiniciar(repetir = false) {
    setRepetirTemporizado(
      repetir &&
        !vistaPrevia &&
        !!juego &&
        (juego.temporizador !== undefined ||
          (juego.payload as { templateId?: string })?.templateId === 'true_false'),
    )
    setJuego(null)
    setFallo('')
    setResultado(null)
    setPendiente(null)
    setRespuestaTiempo(null)
    setRonda((n) => n + 1)
  }

  async function responderTiempo(data: { itemId: string; opcionId: string | null }) {
    if (!juego?.temporizador || enviando) return
    setRespuestaTiempo(data)
    setEnviando(true)
    setFallo('')
    try {
      const nuevo = await juegoFetch<JuegoAbierto>(`${endpoint}/temporizado/respuesta`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sesionId: juego.temporizador.id, ...data }),
      })
      setJuego(nuevo)
      setRespuestaTiempo(null)
    } catch (e) {
      setFallo(e instanceof Error ? e.message : 'No se pudo registrar la respuesta.')
    } finally {
      setEnviando(false)
    }
  }

  async function enviar(data: RespuestaPendiente) {
    if (!juego) return
    setPendiente(data)
    setEnviando(true)
    setFallo('')
    try {
      const url = vistaPrevia
        ? `${endpoint}/${juego.revisionId}/vista-previa`
        : `${endpoint}/intentos`
      const body = vistaPrevia
        ? data.answer
        : { revisionId: juego.revisionId, intento: juego.intento, ...data }
      const { resultado } = await juegoFetch<{ resultado: EvaluatedGame }>(url, {
        method: 'POST',
        body: JSON.stringify(body),
        headers: { 'Content-Type': 'application/json' },
      })
      setResultado(resultado)
      alCambiarBorrador?.(null)
      alCompletar?.(resultado)
      setPendiente(null)
    } catch (error) {
      setFallo(error instanceof Error ? error.message : 'No se pudo calificar la respuesta.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section
      className="curso-panel grid gap-4"
      aria-label={juego?.titulo ?? 'Actividad interactiva'}
    >
      {fallo && <p role="alert">{fallo}</p>}
      {enviando && <p role="status">{vistaPrevia ? 'Calificando…' : 'Guardando intento…'}</p>}
      {pendiente && fallo && (
        <button type="button" className="curso-boton w-fit" onClick={() => void enviar(pendiente)}>
          Reintentar envío
        </button>
      )}
      {respuestaTiempo && fallo && (
        <button
          type="button"
          className="curso-boton w-fit"
          disabled={enviando}
          onClick={() => void responderTiempo(respuestaTiempo)}
        >
          Reintentar respuesta
        </button>
      )}
      {!juego && !fallo && <CargaContenido mensaje="Cargando juego…" />}
      {!juego && fallo && (
        <button type="button" className="curso-boton w-fit" onClick={() => reiniciar()}>
          Reintentar
        </button>
      )}
      {resultado ? (
        <>
          <GameReview result={resultado} pasos={resultado.pasos} />
          {permitirRepetir && (
            <button type="button" className="curso-boton w-fit" onClick={() => reiniciar(true)}>
              Volver a jugar
            </button>
          )}
        </>
      ) : (
        juego &&
        (juego.temporizador ? (
          <TemporizadoServidor
            key={juego.temporizador.id}
            payload={juego.payload}
            estado={juego.temporizador}
            ocupado={enviando || !!respuestaTiempo}
            onResponder={(itemId, opcionId) => void responderTiempo({ itemId, opcionId })}
            onCompletar={() => {
              if (juego.temporizador)
                void enviar({ clave: juego.temporizador.id, answer: juego.temporizador.respuestas })
            }}
          />
        ) : (
          <GameEngine
            payload={juego.payload}
            mostrarDetalleError={vistaPrevia}
            permitirRetroceder={permitirRetroceder}
            borrador={borradorVigente}
            alCambiarBorrador={vistaPrevia ? undefined : cambiarBorrador}
            onComplete={(answer) => void enviar({ clave: crypto.randomUUID(), answer })}
          />
        ))
      )}
    </section>
  )
}
