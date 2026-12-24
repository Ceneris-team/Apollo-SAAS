import { seleccionPublicaSchema, type RespuestaSeleccion } from '@apollo/schemas'
import { useEffect, useRef, useState } from 'react'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import { TarjetasVisualesJuego } from '../components/TarjetasVisualesJuego'
import '../interaccion/interaccion.css'

export type EstadoTemporizador = {
  id: string
  respuestas: RespuestaSeleccion
  venceEn: string | null
  serverNow: string
}

export function TemporizadoServidor({
  payload,
  estado,
  ocupado,
  onResponder,
  onCompletar,
}: {
  payload: unknown
  estado: EstadoTemporizador
  ocupado: boolean
  onResponder: (itemId: string, opcionId: string | null) => void
  onCompletar: () => void
}) {
  const actividad = seleccionPublicaSchema.parse(payload)
  const indice = estado.respuestas.length
  const item = actividad.data.items[indice]
  const [seleccion, setSeleccion] = useState('')
  const [restan, setRestan] = useState(0)
  const enviado = useRef(false)
  const completo = useRef(false)
  const respuesta = useRef(onResponder)
  respuesta.current = onResponder
  const fin = useRef(0)
  useEffect(() => {
    if (!estado.venceEn) return
    fin.current =
      performance.now() + Math.max(0, Date.parse(estado.venceEn) - Date.parse(estado.serverNow))
    enviado.current = false
    setSeleccion('')
    const tick = () => setRestan(Math.max(0, Math.ceil((fin.current - performance.now()) / 1000)))
    tick()
    const t = window.setInterval(tick, 150)
    return () => window.clearInterval(t)
  }, [estado.venceEn, estado.serverNow, item?.id])
  useEffect(() => {
    if (!item && !completo.current) {
      completo.current = true
      onCompletar()
    }
  }, [item, onCompletar])
  useEffect(() => {
    if (!item || !estado.venceEn || ocupado || enviado.current || performance.now() < fin.current)
      return
    enviado.current = true
    respuesta.current(item.id, null)
  }, [restan, item, ocupado, estado.venceEn, estado.serverNow])
  if (!item) return <p role="status">Calificando afirmaciones…</p>
  const opciones = actividad.data.opciones
    .filter((o) => item.opcionesIds.includes(o.id))
    .sort((a, b) => b.texto.localeCompare(a.texto))
  return (
    <section className="ht18-zona">
      <TarjetasVisualesJuego activity={actividad} />
      <div className="ht18-avance">
        <p>
          Afirmación {indice + 1} de {actividad.data.items.length}
        </p>
        <progress
          aria-label="Afirmación actual"
          value={indice + 1}
          max={actividad.data.items.length}
        />
      </div>
      <div className="rounded-ds-card border border-ds-border bg-ds-surface p-4">
        <div className="flex items-center justify-between gap-2">
          <span className="text-sm font-medium">Tiempo restante</span>
          <strong
            className={
              restan <= 5 ? 'text-ds-danger text-2xl tabular-nums' : 'text-2xl tabular-nums'
            }
          >
            {restan} s
          </strong>
        </div>
        <progress
          className="w-full"
          aria-label="Tiempo restante"
          value={restan}
          max={actividad.data.segundos ?? 20}
        />
        <p className="text-xs text-ds-text-secondary">
          El tiempo continúa aunque cierres o recargues la página. No puedes volver a una afirmación
          respondida.
        </p>
      </div>
      <fieldset disabled={ocupado || restan === 0} className="ht18-decision">
        <legend className="ht18-enunciado">
          <EtiquetaJuego texto={item.texto} icono={item.icono} />
        </legend>
        <div className="ht18-respuestas" data-binaria="true">
          {opciones.map((o) => (
            <label
              key={o.id}
              className="ht18-respuesta"
              data-elegida={seleccion === o.id || undefined}
            >
              <input
                className="sr-only"
                type="radio"
                name={`afirmacion-${item.id}`}
                checked={seleccion === o.id}
                onChange={() => setSeleccion(o.id)}
              />
              <EtiquetaJuego
                texto={o.texto}
                icono={
                  o.icono ?? (o.texto.toLowerCase() === 'verdadero' ? 'circle-check' : 'circle-x')
                }
              />
            </label>
          ))}
        </div>
        <button
          type="button"
          className="curso-boton curso-boton-principal ht18-accion"
          disabled={!seleccion || ocupado || restan === 0}
          onClick={() => {
            if (enviado.current) return
            enviado.current = true
            onResponder(item.id, performance.now() >= fin.current ? null : seleccion)
          }}
        >
          Confirmar respuesta
        </button>
      </fieldset>
    </section>
  )
}
