import type { EvaluatedGame } from '@apollo/schemas'
import { useEffect, useState } from 'react'
import { juegoFetch } from './juegosApi'
import { GameEngine } from './components/GameEngine'
import { GameReview } from './components/GameReview'

interface JuegoAbierto {
  revisionId: string
  titulo: string
  payload: unknown
}

interface RespuestaPendiente {
  clave: string
  answer: unknown
}

export default function JuegoTrabajadorPage({
  cursoId,
  capsulaId,
}: {
  cursoId: string
  capsulaId: string
}) {
  const endpoint = `/api/mis-capacitaciones/${cursoId}/capsulas/${capsulaId}/juego`
  const [juego, setJuego] = useState<JuegoAbierto | null>(null)
  const [resultado, setResultado] = useState<EvaluatedGame | null>(null)
  const [fallo, setFallo] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [pendiente, setPendiente] = useState<RespuestaPendiente | null>(null)

  useEffect(() => {
    const controller = new AbortController()
    void juegoFetch<JuegoAbierto>(endpoint, { signal: controller.signal })
      .then((data) => {
        if (!controller.signal.aborted) setJuego(data)
      })
      .catch((error: Error) => {
        if (!controller.signal.aborted) setFallo(error.message)
      })
    return () => controller.abort()
  }, [endpoint])

  async function enviar(data: RespuestaPendiente) {
    if (!juego) return
    setPendiente(data)
    setEnviando(true)
    setFallo('')
    try {
      const { resultado } = await juegoFetch<{ resultado: EvaluatedGame }>(`${endpoint}/intentos`, {
        method: 'POST',
        body: JSON.stringify({ revisionId: juego.revisionId, ...data }),
        headers: { 'Content-Type': 'application/json' },
      })
      setResultado(resultado)
      setPendiente(null)
    } catch (error) {
      setFallo(error instanceof Error ? error.message : 'No se pudo guardar el intento.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <main className="ds-app mx-auto grid min-h-screen max-w-4xl content-start gap-5 p-5">
      <a className="text-ds-accent underline" href="/trabajador/capacitaciones">
        Volver a mis capacitaciones
      </a>
      <h1 className="text-2xl font-semibold">{juego?.titulo ?? 'Juego'}</h1>
      {fallo && <p role="alert">{fallo}</p>}
      {enviando && <p role="status">Guardando intento…</p>}
      {pendiente && fallo && (
        <button
          type="button"
          className="w-fit rounded-ds-control border px-4 py-2"
          onClick={() => void enviar(pendiente)}
        >
          Reintentar envío
        </button>
      )}
      {!juego && !fallo && <p role="status">Cargando juego…</p>}
      {resultado ? (
        <GameReview result={resultado} />
      ) : (
        juego && (
          <GameEngine
            payload={juego.payload}
            onComplete={(answer) => void enviar({ clave: crypto.randomUUID(), answer })}
          />
        )
      )}
    </main>
  )
}
