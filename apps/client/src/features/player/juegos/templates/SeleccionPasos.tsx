import { seleccionPublicaSchema } from '@apollo/schemas'
import type { RespuestaSeleccion, SeleccionPublica } from '@apollo/schemas'
import { Check } from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { Ref } from 'react'
import type { TemplateProps } from '../engine/TemplateRegistry'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import type { IconoJuego } from '@apollo/schemas'
import '../interaccion/interaccion.css'

function iconoBinario(texto: string): IconoJuego | undefined {
  const etiqueta = texto.trim().toLowerCase()
  if (['verdadero', 'true', 'v'].includes(etiqueta)) return 'circle-check'
  if (['falso', 'false', 'f'].includes(etiqueta)) return 'circle-x'
}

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
}: TemplateProps & { templateId: SeleccionPublica['templateId'] }) {
  const actividad = seleccionPublicaSchema.parse({
    templateId,
    version: '1.0',
    data,
    assets,
    config,
  })
  const [respuestas, setRespuestas] = useState<RespuestaSeleccion>([])
  const [indice, setIndice] = useState(0)
  const [enviado, setEnviado] = useState(false)
  const navegacion = useRef(false)
  const enunciado = useRef<HTMLLegendElement>(null)
  const { items, opciones, segundos } = actividad.data
  const item = items[indice]
  const binaria = templateId === 'true_false'
  useEffect(() => {
    if (navegacion.current) enunciado.current?.focus()
  }, [item.id])
  if (enviado) return <p role="status">Enviando respuestas…</p>
  const anterior = respuestas[indice]
  const candidatas = item.opcionesIds.flatMap((id) => opciones.filter((opcion) => opcion.id === id))
  if (
    binaria &&
    candidatas.length === 2 &&
    iconoBinario(candidatas[0].texto) === 'circle-x' &&
    iconoBinario(candidatas[1].texto) === 'circle-check'
  ) {
    candidatas.reverse()
  }
  return (
    <div className="ht18-zona">
      <div className="ht18-avance">
        <p>
          Pregunta {indice + 1} de {items.length}
        </p>
        <progress aria-label="Pregunta actual" value={indice + 1} max={items.length} />
      </div>
      <Decision
        key={item.id}
        binaria={binaria}
        enunciado={enunciado}
        texto={item.texto}
        icono={item.icono}
        opciones={candidatas}
        segundos={binaria && !anterior ? segundos : undefined}
        seleccionInicial={anterior?.opcionId ?? ''}
        alResponder={(opcionId) => {
          const siguientes = [...respuestas]
          siguientes[indice] = { itemId: item.id, opcionId }
          setRespuestas(siguientes)
          if (indice === items.length - 1) {
            setEnviado(true)
            onSubmit(siguientes)
          } else {
            navegacion.current = true
            setIndice(indice + 1)
          }
        }}
      />
      {permitirRetroceder && indice > 0 && (
        <button
          type="button"
          className="curso-boton ht18-accion"
          onClick={() => {
            navegacion.current = true
            setIndice(indice - 1)
          }}
        >
          Pregunta anterior
        </button>
      )}
    </div>
  )
}

function Decision({
  binaria,
  enunciado,
  texto,
  icono,
  opciones,
  segundos,
  seleccionInicial,
  alResponder,
}: {
  binaria: boolean
  enunciado: Ref<HTMLLegendElement>
  texto: string
  icono?: IconoJuego
  opciones: SeleccionPublica['data']['opciones']
  segundos?: number
  seleccionInicial: string
  alResponder: (id: string | null) => void
}) {
  const grupoId = useId()
  const [seleccion, setSeleccion] = useState(seleccionInicial)
  const [restan, setRestan] = useState(segundos)
  const enviada = useRef(false)
  useEffect(() => {
    if (segundos === undefined) return
    const fin = Date.now() + segundos * 1000
    const reloj = window.setInterval(
      () => setRestan(Math.max(0, Math.ceil((fin - Date.now()) / 1000))),
      250,
    )
    return () => window.clearInterval(reloj)
  }, [segundos])
  useEffect(() => {
    if (restan === 0 && !enviada.current) {
      enviada.current = true
      alResponder(null)
    }
  }, [restan, alResponder])

  return (
    <fieldset className="ht18-decision">
      <legend ref={enunciado} tabIndex={-1} className="ht18-enunciado">
        <EtiquetaJuego texto={texto} icono={icono} />
      </legend>
      {restan !== undefined && (
        <p className="text-sm text-ds-text-secondary">Tiempo restante: {restan} s</p>
      )}
      <div className="ht18-respuestas" data-binaria={binaria || undefined}>
        {opciones.map(({ id, texto, icono }) => (
          <label key={id} className="ht18-respuesta" data-elegida={seleccion === id || undefined}>
            <input
              className="sr-only"
              type="radio"
              name={grupoId}
              checked={seleccion === id}
              onChange={() => setSeleccion(id)}
            />
            <EtiquetaJuego
              texto={texto}
              icono={icono ?? (binaria ? iconoBinario(texto) : undefined)}
            />
            <span className="ht18-indicador-respuesta" aria-hidden="true">
              {seleccion === id && <Check size={15} />}
            </span>
          </label>
        ))}
      </div>
      <button
        className="curso-boton curso-boton-principal ht18-accion"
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
