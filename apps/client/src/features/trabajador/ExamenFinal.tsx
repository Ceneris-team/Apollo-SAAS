import { useEffect, useState } from 'react'
import type { ExamenFinalDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import type { RespuestasPantalla } from '../admin/capacitaciones/PantallaCursoPage'
import { leerRespuesta } from '../../shared/lib/respuestaApi'
import { apiFetch } from '../../shared/lib/sesion'

/**
 * HU-53: evaluación final del trabajador. El servidor sortea las preguntas del
 * banco al abrirla (CA1) y otras en cada intento nuevo (CA2). Aquí solo se
 * guardan las opciones elegidas: la nota se calcula al finalizar el curso.
 */
export function ExamenFinal({
  cursoId,
  guardarAvance,
  permitirRetroceder,
  respuestas,
  alResponder,
  alCompletar,
}: {
  cursoId: string
  guardarAvance: () => Promise<void>
  permitirRetroceder: boolean
  respuestas: RespuestasPantalla
  alResponder: (id: string, respuesta: RespuestasPantalla[string]) => void
  alCompletar: () => void
}) {
  const [preguntas, setPreguntas] = useState<ExamenFinalDto['preguntas']>()
  const [error, setError] = useState('')
  const [recarga, setRecarga] = useState(0)
  const [indiceElegido, setIndice] = useState<number>()

  useEffect(() => {
    const control = new AbortController()
    async function abrir() {
      try {
        await guardarAvance()
        if (control.signal.aborted) return
        const respuesta = await apiFetch(`/api/mis-capacitaciones/${cursoId}/examen`, {
          method: 'POST',
          signal: control.signal,
        })
        const examen = await leerRespuesta<ExamenFinalDto>(respuesta)
        if (!control.signal.aborted) setPreguntas(examen.preguntas)
      } catch (fallo) {
        if (control.signal.aborted) return
        setError(
          fallo instanceof TypeError
            ? 'Sin conexión. Comprueba tu red y vuelve a intentarlo.'
            : (fallo instanceof Error && fallo.message) || 'No se pudo abrir la evaluación.',
        )
      }
    }
    void abrir()
    return () => control.abort()
  }, [cursoId, guardarAvance, recarga])

  const lista = preguntas ?? []
  const respondida = (id: string) => (respuestas[id]?.ids.length ?? 0) > 0
  const cantidadRespondida = lista.filter(({ id }) => respondida(id)).length
  const completo = !!preguntas && cantidadRespondida === lista.length
  useEffect(() => {
    if (completo) alCompletar()
  }, [completo, alCompletar])

  if (error)
    return (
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
    )
  if (!preguntas)
    return (
      <p className="curso-panel" role="status">
        Preparando tu evaluación…
      </p>
    )

  const pendiente = lista.findIndex(({ id }) => !respondida(id))
  const indice = indiceElegido ?? (pendiente === -1 ? Math.max(0, lista.length - 1) : pendiente)
  const pregunta = lista[indice]
  if (!pregunta) return null
  const elegidas = respuestas[pregunta.id]?.ids ?? []
  const multiple = pregunta.tipo === 'OPCION_MULTIPLE'

  function elegir(opcion: string) {
    const siguiente = !multiple
      ? [opcion]
      : elegidas.includes(opcion)
        ? elegidas.filter((id) => id !== opcion)
        : [...elegidas, opcion]
    // Una pregunta respondida no vuelve a quedar en blanco.
    if (siguiente.length) alResponder(pregunta.id, { ids: siguiente })
    setIndice(indice)
  }

  return (
    <section className="grid gap-4" aria-label="Evaluación final">
      <p className="curso-etiqueta">
        Pregunta {indice + 1} de {lista.length}
      </p>
      <div
        key={pregunta.id}
        role="group"
        aria-labelledby={`enunciado-${pregunta.id}`}
        className="curso-panel space-y-3"
      >
        <h3 id={`enunciado-${pregunta.id}`} className="text-base font-semibold">
          {pregunta.enunciado}
        </h3>
        {multiple && <p className="text-sm text-ds-text-secondary">Elige todas las correctas.</p>}
        <div className="curso-opciones">
          {pregunta.opciones.map(({ id, texto }) => (
            <label key={id} className="curso-opcion">
              <input
                type={multiple ? 'checkbox' : 'radio'}
                name={pregunta.id}
                checked={elegidas.includes(id)}
                onChange={() => elegir(id)}
              />
              {texto}
            </label>
          ))}
        </div>
      </div>
      <nav className="flex flex-wrap gap-2" aria-label="Navegación entre preguntas">
        {permitirRetroceder && indice > 0 && (
          <button type="button" className="curso-boton" onClick={() => setIndice(indice - 1)}>
            Pregunta anterior
          </button>
        )}
        {indice < lista.length - 1 && (
          <button
            type="button"
            className="curso-boton curso-boton-principal"
            disabled={!respondida(pregunta.id)}
            onClick={() => setIndice(indice + 1)}
          >
            Siguiente pregunta
          </button>
        )}
      </nav>
      {completo && (
        <p role="status" className="text-sm">
          Pulsa «Finalizar curso» para enviar tu evaluación.
        </p>
      )}
    </section>
  )
}
