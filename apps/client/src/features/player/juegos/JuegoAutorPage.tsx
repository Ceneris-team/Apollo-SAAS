import { lazy, Suspense, useEffect, useState } from 'react'
import { formatearErrorZod, iconosJuego, normalizeEvaluationContent, z } from '@apollo/schemas'
import { juegoFetch } from './juegosApi'
import { CapsulasCapacitacionModal } from '../../trabajador/CapsulasCapacitacionModal'
import { Modal } from '../../../shared/components/ui/Modal'
import { CargaContenido } from '../../../shared/components/ui/Carga'

const JuegoVistaPrevia = lazy(() => import('./JuegoTrabajadorPage'))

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
  plataforma = false,
}: {
  cursoId: string
  capsulaId: string
  puedePublicar: boolean
  plataforma?: boolean
}) {
  const endpoint = `/api/capacitaciones/${cursoId}/capsulas/${capsulaId}/juego`
  const base = puedePublicar ? 'admin' : 'supervisor'
  const [revision, setRevision] = useState<Revision | null>(null)
  const [json, setJson] = useState('')
  const [cargado, setCargado] = useState(false)
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [previa, setPrevia] = useState(false)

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
      let contenido: unknown
      if (accion === 'borrador') {
        contenido = JSON.parse(json)
        normalizeEvaluationContent(contenido)
      }
      const next = await (accion === 'borrador'
        ? juegoFetch<Revision>(`${endpoint}/borrador`, {
            method: 'PUT',
            body: JSON.stringify(contenido),
            headers: { 'Content-Type': 'application/json' },
          })
        : juegoFetch<Revision>(`${endpoint}/${revision?.id}/${accion}`, { method: 'POST' }))
      setRevision(next)
      setPrevia(false)
      setJson(JSON.stringify(next.contenido, null, 2))
      setMensaje(etiquetas[next.estado])
    } catch (err) {
      setError(
        err instanceof SyntaxError
          ? 'Revisa la sintaxis del JSON.'
          : err instanceof z.ZodError
            ? formatearErrorZod(err)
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
      <a
        href={plataforma ? '/superadmin' : `/${base}/capacitaciones/${cursoId}/capsulas`}
        className="text-ds-accent underline"
      >
        {plataforma ? 'Volver al espacio de administración' : 'Volver a las cápsulas'}
      </a>
      <h1 className="text-2xl font-semibold">Configurar juego</h1>
      {error && (
        <p
          role="alert"
          className="rounded-ds-control border border-ds-danger/30 bg-ds-danger-bg p-3 text-sm text-ds-danger"
        >
          {error}
        </p>
      )}
      {!cargado && !error && <CargaContenido mensaje="Cargando revisión…" />}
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
              aria-invalid={!!error || undefined}
              onChange={(event) => {
                setJson(event.target.value)
                setPrevia(false)
                setError('')
              }}
            />
          </label>
          <details className="text-sm">
            <summary>Íconos para el JSON</summary>
            <p className="mt-2">
              Agrega <code>{'"icono": "hard-hat"'}</code> a un paso, una tarjeta, una pregunta o una
              opción.
            </p>
            <p className="mt-2 break-words text-ds-text-secondary">{iconosJuego.join(', ')}</p>
          </details>
          <div className="flex flex-wrap gap-3">
            {revision && (
              <button
                type="button"
                className={boton}
                disabled={ocupado || sinGuardar}
                onClick={() => setPrevia(true)}
              >
                Vista previa
              </button>
            )}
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
          {plataforma && previa ? (
            <Modal
              abierto
              titulo="Vista previa del juego"
              ancho={1200}
              onCerrar={() => setPrevia(false)}
            >
              <Suspense fallback={<CargaContenido mensaje="Cargando actividad…" />}>
                <JuegoVistaPrevia cursoId={cursoId} capsulaId={capsulaId} vistaPrevia />
              </Suspense>
            </Modal>
          ) : (
            <CapsulasCapacitacionModal
              capacitacion={previa ? { id: cursoId, capsulaId } : null}
              espacio={base}
              onCerrar={() => setPrevia(false)}
            />
          )}
        </>
      )}
    </main>
  )
}
