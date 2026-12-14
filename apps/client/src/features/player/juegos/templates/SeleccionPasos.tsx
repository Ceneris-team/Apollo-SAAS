import { seleccionPublicaSchema } from '@apollo/schemas'
import type { RespuestaSeleccion, SeleccionPublica } from '@apollo/schemas'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { TemplateProps } from '../engine/TemplateRegistry'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import type { IconoJuego } from '@apollo/schemas'

export function VerdaderoFalso(props: TemplateProps) {
  return <SeleccionPasos {...props} templateId="true_false" />
}

export function Decisiones(props: TemplateProps) {
  return <SeleccionPasos {...props} templateId="decision_scenario" />
}

function SeleccionPasos({
  templateId,
  data,
  assets,
  config,
  onSubmit,
  permitirRetroceder,
  borrador,
  alCambiarBorrador,
}: TemplateProps & { templateId: SeleccionPublica['templateId'] }) {
  const actividad = seleccionPublicaSchema.parse({
    templateId,
    version: '1.0',
    data,
    assets,
    config,
  })
  const { items, opciones, segundos } = actividad.data
  // HU-47: retoma las respuestas confirmadas y la pregunta donde quedó.
  const [inicial] = useState(() => seleccionGuardada(borrador, items))
  const [respuestas, setRespuestas] = useState<RespuestaSeleccion>(inicial.respuestas)
  const [indice, setIndice] = useState(inicial.indice)
  const [enviado, setEnviado] = useState(false)
  // Segundos que le quedaban a cada pregunta con tiempo: salir y volver no reinicia el reloj.
  const restantes = useRef<Record<string, number>>(inicial.restantes)
  const reportar = useCallback(
    (actuales: RespuestaSeleccion, actual: number) =>
      alCambiarBorrador?.({ respuestas: actuales, indice: actual, restantes: restantes.current }),
    [alCambiarBorrador],
  )
  useEffect(() => {
    if (!enviado) reportar(respuestas, indice)
  }, [respuestas, indice, enviado, reportar])
  const item = items[indice]
  if (enviado) return <p role="status">Enviando respuestas…</p>
  const anterior = respuestas[indice]
  const candidatas = item.opcionesIds.flatMap((id) => opciones.filter((opcion) => opcion.id === id))
  return (
    <div className="space-y-4">
      <p className="text-sm text-ds-text-secondary">
        Pregunta {indice + 1} de {items.length}
      </p>
      <Decision
        key={item.id}
        texto={item.texto}
        icono={item.icono}
        opciones={candidatas}
        segundos={
          templateId === 'true_false' && !anterior
            ? (restantes.current[item.id] ?? segundos)
            : undefined
        }
        alCambiarRestan={(restan) => {
          restantes.current = { ...restantes.current, [item.id]: restan }
          reportar(respuestas, indice)
        }}
        seleccionInicial={anterior?.opcionId ?? ''}
        alResponder={(opcionId) => {
          const siguientes = [...respuestas]
          siguientes[indice] = { itemId: item.id, opcionId }
          setRespuestas(siguientes)
          if (indice === items.length - 1) {
            setEnviado(true)
            onSubmit(siguientes)
          } else {
            setIndice(indice + 1)
          }
        }}
      />
      {permitirRetroceder && indice > 0 && (
        <button type="button" className="curso-boton" onClick={() => setIndice(indice - 1)}>
          Pregunta anterior
        </button>
      )}
    </div>
  )
}

function Decision({
  texto,
  icono,
  opciones,
  segundos,
  seleccionInicial,
  alResponder,
  alCambiarRestan,
}: {
  texto: string
  icono?: IconoJuego
  opciones: SeleccionPublica['data']['opciones']
  segundos?: number
  seleccionInicial: string
  alResponder: (id: string | null) => void
  alCambiarRestan?: (segundos: number) => void
}) {
  const [seleccion, setSeleccion] = useState(seleccionInicial)
  // El límite se fija al mostrar la pregunta; cambios posteriores del prop no reinician el reloj.
  const [limite] = useState(segundos)
  const [restan, setRestan] = useState(limite)
  const enviada = useRef(false)
  useEffect(() => {
    if (limite === undefined) return
    const fin = Date.now() + limite * 1000
    const reloj = window.setInterval(
      () => setRestan(Math.max(0, Math.ceil((fin - Date.now()) / 1000))),
      250,
    )
    return () => window.clearInterval(reloj)
  }, [limite])
  const avisarRestan = useRef(alCambiarRestan)
  avisarRestan.current = alCambiarRestan
  useEffect(() => {
    if (restan !== undefined) avisarRestan.current?.(restan)
  }, [restan])
  useEffect(() => {
    if (restan === 0 && !enviada.current) {
      enviada.current = true
      alResponder(null)
    }
  }, [restan, alResponder])

  return (
    <fieldset className="space-y-3">
      <legend className="mb-2 text-lg font-semibold">
        <EtiquetaJuego texto={texto} icono={icono} />
      </legend>
      {restan !== undefined && (
        <p className="text-sm text-ds-text-secondary">Tiempo restante: {restan} s</p>
      )}
      <div className="curso-opciones">
        {opciones.map(({ id, texto, icono }) => (
          <label key={id} className="curso-opcion">
            <input
              type="radio"
              name="seleccion-actividad"
              checked={seleccion === id}
              onChange={() => setSeleccion(id)}
            />
            <EtiquetaJuego texto={texto} icono={icono} />
          </label>
        ))}
      </div>
      <button
        className="curso-boton curso-boton-principal"
        type="button"
        disabled={!seleccion || restan === 0}
        onClick={() => {
          if (enviada.current) return
          enviada.current = true
          alResponder(seleccion)
        }}
      >
        Confirmar respuesta
      </button>
    </fieldset>
  )
}

/** HU-47: valida el borrador contra las preguntas y opciones vigentes del juego. */
function seleccionGuardada(
  borrador: unknown,
  items: SeleccionPublica['data']['items'],
): { respuestas: RespuestaSeleccion; indice: number; restantes: Record<string, number> } {
  const vacio = { respuestas: [], indice: 0, restantes: {} }
  if (!borrador || typeof borrador !== 'object') return vacio
  const { respuestas, indice, restantes } = borrador as {
    respuestas?: unknown
    indice?: unknown
    restantes?: unknown
  }
  if (!Array.isArray(respuestas)) return vacio
  const validas: RespuestaSeleccion = []
  for (const [i, item] of items.entries()) {
    const r = respuestas[i] as { itemId?: unknown; opcionId?: unknown } | undefined
    if (
      !r ||
      r.itemId !== item.id ||
      (r.opcionId !== null &&
        (typeof r.opcionId !== 'string' || !item.opcionesIds.includes(r.opcionId)))
    )
      break
    validas.push({ itemId: item.id, opcionId: r.opcionId as string | null })
  }
  // Nunca se salta una pregunta sin responder ni se pasa de la última.
  const tope = Math.min(validas.length, items.length - 1)
  const elegido = typeof indice === 'number' && Number.isInteger(indice) ? indice : tope
  const segundos: Record<string, number> = {}
  if (restantes && typeof restantes === 'object')
    for (const { id } of items) {
      const n = (restantes as Record<string, unknown>)[id]
      if (typeof n === 'number' && Number.isFinite(n) && n >= 0) segundos[id] = Math.floor(n)
    }
  return {
    respuestas: validas,
    indice: Math.max(0, Math.min(elegido, tope)),
    restantes: segundos,
  }
}
