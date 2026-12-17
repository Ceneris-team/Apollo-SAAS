import { useEffect, useRef, useState } from 'react'
import type { PantallaCapsulaDto } from '@apollo/shared/src/dtos/capsula.dto'
import type { TipoPregunta } from '@apollo/shared/src/dtos/pregunta.dto'
import { revisionCursoApi } from './revisionCursoApi'
import { idEnvio } from '../../../shared/lib/idEnvio'

type Pregunta = {
  id: string
  enunciado: string
  tipo: TipoPregunta
  opciones: { id: string; texto: string }[]
}
type Pantalla = { titulo: string; contenido: PantallaCapsulaDto; preguntas: Pregunta[] }
/**
 * Respuestas por pregunta. Las pantallas guardan la corrección que devuelve el
 * servidor; la evaluación final (HU-53) solo guarda las opciones elegidas.
 */
export type RespuestasPantalla = Record<
  string,
  {
    ids: string[]
    correcta?: boolean
    respuestas?: string[]
    opcionesCorrectas?: string[]
    explicacion?: string
  }
>

export default function PantallaCursoPage({
  cursoId,
  capsulaId,
  espacio,
  integrado = false,
  permitirRetroceder = true,
  respuestasGuardadas,
  alResponder,
  alCompletar,
  alAbrir,
  version,
  intento,
}: {
  cursoId: string
  capsulaId?: string
  espacio: string
  integrado?: boolean
  permitirRetroceder?: boolean
  respuestasGuardadas?: RespuestasPantalla
  alResponder?: (id: string, respuesta: RespuestasPantalla[string]) => void
  alCompletar?: () => void
  alAbrir?: () => void
  version?: string
  intento?: string
}) {
  const [data, setData] = useState<Pantalla | null>(null)
  const [error, setError] = useState('')
  const [respuestasLocales, setRespuestasLocales] = useState<RespuestasPantalla>({})
  const [indiceSeleccionado, setIndice] = useState<number>()
  const respuestas = respuestasGuardadas ?? respuestasLocales
  const ruta = capsulaId ? `capsulas/${capsulaId}/pantalla` : 'practica'
  const regreso =
    espacio === 'trabajador'
      ? '/trabajador/capacitaciones'
      : `/${espacio}/capacitaciones/${cursoId}/revision#pantallas`
  useEffect(() => {
    let vigente = true
    void revisionCursoApi<Pantalla>(cursoId, ruta)
      .then((respuesta) => {
        if (vigente) setData(respuesta)
      })
      .catch((err: Error) => {
        if (vigente) setError(err.message)
      })
    return () => {
      vigente = false
    }
  }, [cursoId, ruta])
  const preguntas = data?.preguntas ?? []
  const cantidadRespondida = preguntas.filter(({ id }) => Object.hasOwn(respuestas, id)).length
  const pendiente = preguntas.findIndex(({ id }) => !Object.hasOwn(respuestas, id))
  const indice =
    indiceSeleccionado ?? (pendiente === -1 ? Math.max(0, preguntas.length - 1) : pendiente)
  const pregunta = preguntas[indice]
  const resultado = pregunta ? respuestas[pregunta.id] : undefined
  const completo = !!data && cantidadRespondida === preguntas.length
  useEffect(() => {
    if (data) alAbrir?.()
  }, [data, alAbrir])
  useEffect(() => {
    if (completo) alCompletar?.()
  }, [completo, alCompletar])

  const contenedor = integrado
    ? 'grid gap-4'
    : 'ds-app mx-auto grid min-h-screen max-w-4xl content-start gap-5 p-5'
  return (
    <section className={contenedor} aria-label={data?.titulo ?? 'Preguntas de la capacitación'}>
      {!integrado && (
        <a href={regreso} className="text-ds-accent underline">
          Volver al curso
        </a>
      )}
      {error && <p role="alert">{error}</p>}
      {!data && !error && <p role="status">Cargando pantalla…</p>}
      {data && (
        <>
          {!integrado && <h1 className="text-2xl font-semibold">{data.titulo}</h1>}
          {data.contenido.texto && (
            <p className="whitespace-pre-wrap leading-relaxed">{data.contenido.texto}</p>
          )}
          {data.contenido.imagenUrl ? (
            <img
              src={data.contenido.imagenUrl}
              alt={data.titulo}
              referrerPolicy="no-referrer"
              className="max-h-[65vh] max-w-full object-contain"
            />
          ) : (
            data.contenido.imagenRequerida && <p role="status">Imagen pendiente</p>
          )}
          {pregunta && (
            <>
              <p className="curso-etiqueta">
                Pregunta {indice + 1} de {preguntas.length} · {cantidadRespondida} respondidas
              </p>
              <PreguntaDePantalla
                key={pregunta.id}
                pregunta={pregunta}
                cursoId={cursoId}
                ruta={ruta}
                resultado={resultado}
                version={version}
                intento={intento}
                alResponder={(respuesta) => {
                  setIndice(indice)
                  if (alResponder) alResponder(pregunta.id, respuesta)
                  else setRespuestasLocales((previas) => ({ ...previas, [pregunta.id]: respuesta }))
                }}
              />
              {preguntas.length > 1 && (
                <nav className="flex flex-wrap gap-2" aria-label="Navegación entre preguntas">
                  {permitirRetroceder && indice > 0 && (
                    <button
                      type="button"
                      className="curso-boton"
                      onClick={() => setIndice(indice - 1)}
                    >
                      Pregunta anterior
                    </button>
                  )}
                  {indice < preguntas.length - 1 && (
                    <button
                      type="button"
                      className="curso-boton curso-boton-principal"
                      disabled={!resultado}
                      onClick={() => setIndice(indice + 1)}
                    >
                      Siguiente pregunta
                    </button>
                  )}
                </nav>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}

function PreguntaDePantalla({
  pregunta,
  cursoId,
  ruta,
  resultado,
  version,
  intento,
  alResponder,
}: {
  pregunta: Pregunta
  cursoId: string
  ruta: string
  resultado?: RespuestasPantalla[string]
  version?: string
  intento?: string
  alResponder: (respuesta: RespuestasPantalla[string]) => void
}) {
  const [ids, setIds] = useState<string[]>([])
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const envio = useRef<{ ids: string[]; clave: string } | null>(null)
  const multiple = pregunta.tipo === 'OPCION_MULTIPLE'

  async function responder() {
    if (envio.current?.ids !== ids) envio.current = { ids, clave: idEnvio() }
    setError('')
    setOcupado(true)
    try {
      const correccion = await revisionCursoApi<Omit<RespuestasPantalla[string], 'ids'>>(
        cursoId,
        `${ruta}/preguntas/${pregunta.id}`,
        'POST',
        { ids, clave: envio.current.clave, version, intento },
      )
      alResponder({ ...correccion, ids })
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo verificar la respuesta.')
    } finally {
      setOcupado(false)
    }
  }

  return (
    <fieldset className="curso-panel space-y-3">
      <legend className="px-1 text-base font-semibold">{pregunta.enunciado}</legend>
      {multiple && (
        <p className="text-sm text-ds-text-secondary">
          Selecciona todas las opciones que correspondan.
        </p>
      )}
      <div className="curso-opciones">
        {pregunta.opciones.map(({ id, texto }) => {
          const marcada = (resultado?.ids ?? ids).includes(id)
          const correcta =
            resultado?.opcionesCorrectas?.includes(id) ?? resultado?.respuestas?.includes(texto)
          return (
            <label
              key={id}
              className="curso-opcion"
              data-correcta={correcta || (resultado && marcada) ? !!correcta : undefined}
            >
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={pregunta.id}
                checked={marcada}
                disabled={ocupado || !!resultado}
                onChange={() =>
                  setIds((actual) =>
                    !multiple
                      ? [id]
                      : actual.includes(id)
                        ? actual.filter((x) => x !== id)
                        : [...actual, id],
                  )
                }
              />
              {texto}
            </label>
          )
        })}
      </div>
      {error && <p role="alert">{error}</p>}
      {!resultado ? (
        <button
          className="curso-boton curso-boton-principal"
          type="button"
          disabled={ocupado || !ids.length}
          onClick={() => void responder()}
        >
          Responder
        </button>
      ) : (
        <div role="status" className="curso-feedback space-y-1" data-correcta={resultado.correcta}>
          <p className="font-medium">
            {resultado.correcta
              ? 'Correcto'
              : `Respuesta correcta: ${(resultado.respuestas ?? []).join(', ')}`}
          </p>
          <p>{resultado.explicacion}</p>
        </div>
      )}
    </fieldset>
  )
}
