import { useEffect, useState } from 'react'
import { juegoFetch } from './juegosApi'

type Revision = {
  id: string
  estado: 'DRAFT' | 'IN_REVIEW' | 'PUBLISHED'
  contenido: unknown
}

const etiquetas = { DRAFT: 'Borrador', IN_REVIEW: 'En revisión', PUBLISHED: 'Publicado' }

export default function JuegoAutorPage({
  cursoId,
  capsulaId,
  puedePublicar,
}: {
  cursoId: string
  capsulaId: string
  puedePublicar: boolean
}) {
  const endpoint = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/juego`
  const base = puedePublicar ? 'admin' : 'supervisor'
  const [revision, setRevision] = useState<Revision | null>(null)
  const [json, setJson] = useState('')
  const [cargado, setCargado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    const controller = new AbortController()
    void juegoFetch<Revision | null>(endpoint, { signal: controller.signal })
      .then((next) => {
        if (controller.signal.aborted) return
        setRevision(next)
        setJson(next ? JSON.stringify(next.contenido, null, 2) : '')
        setCargado(true)
      })
      .catch((err: Error) => {
        if (!controller.signal.aborted) setError(err.message)
      })
    return () => controller.abort()
  }, [endpoint])

  async function ejecutar(accion: 'borrador' | 'enviar' | 'publicar') {
    setOcupado(true)
    setError('')
    setMensaje('')
    try {
      const next = await (accion === 'borrador'
        ? juegoFetch<Revision>(`${endpoint}/borrador`, {
            method: 'PUT',
            body: JSON.stringify(JSON.parse(json)),
            headers: { 'Content-Type': 'application/json' },
          })
        : juegoFetch<Revision>(`${endpoint}/${revision?.id}/${accion}`, { method: 'POST' }))
      setRevision(next)
      setJson(JSON.stringify(next.contenido, null, 2))
      setMensaje(etiquetas[next.estado])
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? 'Revisa la sintaxis del JSON.'
          : err instanceof Error
            ? err.message
            : 'No se pudo guardar el juego.',
      )
    } finally {
      setOcupado(false)
    }
  }

  const soloLectura = revision?.estado === 'IN_REVIEW'
  const sinGuardar = json !== (revision ? JSON.stringify(revision.contenido, null, 2) : '')
  const boton = 'w-fit rounded-ds-control border border-ds-border px-4 py-2 disabled:opacity-50'
  return (
    <main className="ds-app mx-auto grid min-h-screen max-w-4xl content-start gap-5 p-5">
      <a href={`/${base}/capacitaciones/${cursoId}/capsulas`} className="text-ds-accent underline">
        Volver a las cápsulas
      </a>
      <h1 className="text-2xl font-semibold">Configurar juego</h1>
      {error && <p role="alert">{error}</p>}
      {!cargado && !error && <p role="status">Cargando revisión…</p>}
      {cargado && (
        <>
          {mensaje && <p role="status">{mensaje}</p>}
          {revision && !mensaje && <p>{etiquetas[revision.estado]}</p>}
          <label className="grid gap-2">
            Contenido JSON
            <textarea
              className="min-h-72 rounded-ds-control border border-ds-border p-3 font-mono text-sm"
              spellCheck={false}
              readOnly={soloLectura || ocupado}
              value={json}
              onChange={(event) => setJson(event.target.value)}
            />
          </label>
          <div className="flex flex-wrap gap-3">
            {!soloLectura && (
              <button
                type="button"
                className={boton}
                disabled={ocupado || !json.trim() || !sinGuardar}
                onClick={() => void ejecutar('borrador')}
              >
                Guardar borrador
              </button>
            )}
            {revision?.estado === 'DRAFT' && (
              <button
                type="button"
                className={boton}
                disabled={ocupado || sinGuardar}
                onClick={() => void ejecutar('enviar')}
              >
                Enviar a revisión
              </button>
            )}
            {soloLectura && puedePublicar && (
              <button
                type="button"
                className={boton}
                disabled={ocupado}
                onClick={() => void ejecutar('publicar')}
              >
                Publicar juego
              </button>
            )}
          </div>
        </>
      )}
    </main>
  )
}
