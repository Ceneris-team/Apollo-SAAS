import type { EvaluatedGame } from '@apollo/schemas'
import { orderGame } from '@apollo/schemas'
import { useCallback, useEffect, useState } from 'react'
import { juegoFetch } from './juegosApi'
import { GameEngine } from './components/GameEngine'
import { GameReview } from './components/GameReview'
import { CargaContenido } from '../../../shared/components/ui/Carga'

interface JuegoAbierto {
  revisionId: string
  titulo?: string
  payload: unknown
  resultadoAnterior?: EvaluatedGame
  intento?: string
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

  useEffect(() => {
    const controller = new AbortController()
    void juegoFetch<JuegoAbierto>(vistaPrevia ? `${endpoint}/vista-previa` : endpoint, {
      signal: controller.signal,
    })
      .then((data) => {
        if (controller.signal.aborted) return
        setJuego(data)
        if (ronda === 0 && data.resultadoAnterior) setResultado(data.resultadoAnterior)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setFallo(error.message)
      })
    return () => controller.abort()
  }, [endpoint, ronda, vistaPrevia])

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

  function reiniciar() {
    setJuego(null)
    setFallo('')
    setResultado(null)
    setPendiente(null)
    setRonda((n) => n + 1)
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
      {!juego && !fallo && <CargaContenido mensaje="Cargando juego…" />}
      {!juego && fallo && (
        <button type="button" className="curso-boton w-fit" onClick={reiniciar}>
          Reintentar
        </button>
      )}
      {resultado ? (
        <>
          <GameReview
            result={resultado}
            pasos={orderGame.publicSchema.safeParse(juego?.payload).data?.data.steps}
          />
          {permitirRepetir && (
            <button type="button" className="curso-boton w-fit" onClick={reiniciar}>
              Volver a jugar
            </button>
          )}
        </>
      ) : (
        juego && (
          <GameEngine
            payload={juego.payload}
            permitirRetroceder={permitirRetroceder}
            borrador={borradorVigente}
            alCambiarBorrador={vistaPrevia ? undefined : cambiarBorrador}
            onComplete={(answer) => void enviar({ clave: crypto.randomUUID(), answer })}
          />
        )
      )}
    </section>
  )
}
