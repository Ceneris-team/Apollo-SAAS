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
  const [temaEscenario, setTemaEscenario] = useState('')
  const [generandoEscenario, setGenerandoEscenario] = useState(false)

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

  async function generarEscenario() {
    setGenerandoEscenario(true)
    setError('')
    setMensaje('')
    try {
      const next = await juegoFetch<Revision>(`${endpoint}/generar-escenario`, {
        method: 'POST',
        body: JSON.stringify({ tema: temaEscenario }),
        headers: { 'Content-Type': 'application/json' },
      })
      setRevision(next)
      setJson(JSON.stringify(next.contenido, null, 2))
      setMensaje('Escenario generado')
      setPrevia(false)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo generar el escenario.')
    } finally {
      setGenerandoEscenario(false)
    }
  }

  type DecisionScenario = {
    templateId: 'decision_scenario'
    version: '1.0'
    config: Record<string, unknown>
    data: {
      opciones: Array<{ id: string; texto: string; consecuencia?: string; icono?: string }>
      items: Array<{
        id: string
        texto: string
        opcionesIds: string[]
        correctaId: string
        explanation: string
      }>
    }
  }

  let decision: DecisionScenario | null = null
  try {
    const contenido: unknown = JSON.parse(json)
    if (
      typeof contenido === 'object' &&
      contenido !== null &&
      'templateId' in contenido &&
      contenido.templateId === 'decision_scenario' &&
      'data' in contenido &&
      typeof contenido.data === 'object' &&
      contenido.data !== null &&
      'opciones' in contenido.data &&
      'items' in contenido.data &&
      Array.isArray(contenido.data.opciones) &&
      Array.isArray(contenido.data.items)
    )
      decision = contenido as DecisionScenario
  } catch {
    decision = null
  }

  function actualizarDecision(value: DecisionScenario) {
    setJson(JSON.stringify(value, null, 2))
    setPrevia(false)
    setError('')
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
          {!soloLectura && (
            <div className="grid gap-2 rounded-ds-control border border-ds-border p-4">
              <label className="grid gap-2 text-sm">
                Situación o tema para generar
                <input
                  className="rounded-ds-control border border-ds-border px-3 py-2"
                  value={temaEscenario}
                  maxLength={1000}
                  onChange={(event) => setTemaEscenario(event.target.value)}
                  placeholder="Ej. Enchufe dañado antes de iniciar una tarea"
                />
              </label>
              <button
                type="button"
                className={boton}
                disabled={ocupado || generandoEscenario || !temaEscenario.trim()}
                onClick={() => void generarEscenario()}
              >
                {generandoEscenario ? 'Generando escenario…' : 'Generar escenario con IA'}
              </button>
            </div>
          )}
          {decision ? (
            <section className="grid gap-5">
              <div className="grid gap-3">
                <h2 className="font-semibold">Opciones del escenario</h2>
                {decision.data.opciones.map((opcion, indice) => (
                  <fieldset key={opcion.id} className="grid gap-2 rounded-ds-control border p-3">
                    <legend className="px-1 text-sm font-medium">Opción {indice + 1}</legend>
                    <label className="grid gap-1 text-sm">
                      Texto
                      <input
                        className="rounded-ds-control border px-3 py-2"
                        value={opcion.texto}
                        readOnly={soloLectura || ocupado}
                        onChange={(event) => {
                          const siguiente = structuredClone(decision)
                          siguiente.data.opciones[indice].texto = event.target.value
                          actualizarDecision(siguiente)
                        }}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      Consecuencia
                      <textarea
                        className="min-h-20 rounded-ds-control border px-3 py-2"
                        value={opcion.consecuencia ?? ''}
                        readOnly={soloLectura || ocupado}
                        onChange={(event) => {
                          const siguiente = structuredClone(decision)
                          siguiente.data.opciones[indice].consecuencia = event.target.value
                          actualizarDecision(siguiente)
                        }}
                      />
                    </label>
                  </fieldset>
                ))}
              </div>
              <div className="grid gap-3">
                <h2 className="font-semibold">Situaciones</h2>
                {decision.data.items.map((item, indice) => (
                  <fieldset key={item.id} className="grid gap-2 rounded-ds-control border p-3">
                    <legend className="px-1 text-sm font-medium">Situación {indice + 1}</legend>
                    <label className="grid gap-1 text-sm">
                      Texto
                      <textarea
                        className="min-h-20 rounded-ds-control border px-3 py-2"
                        value={item.texto}
                        readOnly={soloLectura || ocupado}
                        onChange={(event) => {
                          const siguiente = structuredClone(decision)
                          siguiente.data.items[indice].texto = event.target.value
                          actualizarDecision(siguiente)
                        }}
                      />
                    </label>
                    <label className="grid gap-1 text-sm">
                      Respuesta correcta
                      <select
                        className="rounded-ds-control border px-3 py-2"
                        value={item.correctaId}
                        disabled={soloLectura || ocupado}
                        onChange={(event) => {
                          const siguiente = structuredClone(decision)
                          siguiente.data.items[indice].correctaId = event.target.value
                          actualizarDecision(siguiente)
                        }}
                      >
                        {item.opcionesIds.map((id) => {
                          const opcion = decision.data.opciones.find((valor) => valor.id === id)
                          return (
                            <option key={id} value={id}>
                              {opcion?.texto || id}
                            </option>
                          )
                        })}
                      </select>
                    </label>
                  </fieldset>
                ))}
              </div>
            </section>
          ) : (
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
          )}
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
