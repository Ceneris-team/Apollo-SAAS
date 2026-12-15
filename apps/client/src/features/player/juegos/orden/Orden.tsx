import { useEffect, useState } from 'react'
import type { ElementoJuego } from '@apollo/schemas'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import { Destino, Elemento, ZonaJuego, reordenar } from '../interaccion'

export function Orden({
  juego,
  onVerify,
  borrador,
  alCambiar,
}: {
  juego: { pasos: ElementoJuego[] }
  onVerify?: (pasos: string[]) => void
  /** HU-47: orden que llevaba (ids); se ignora si no calza con los pasos. */
  borrador?: unknown
  alCambiar?: (orden: string[]) => void
}) {
  const [pasos, setPasos] = useState(() => ordenGuardado(juego.pasos, borrador))
  const [verificado, setVerificado] = useState(false)
  useEffect(() => {
    alCambiar?.(pasos.map(({ id }) => id))
  }, [pasos, alCambiar])

  return (
    <ZonaJuego
      etiqueta="Orden"
      onMover={(origen, destino) => {
        if (verificado) return
        setPasos((actual) =>
          reordenar(
            actual,
            actual.findIndex(({ id }) => id === origen),
            actual.findIndex(({ id }) => id === destino),
          ),
        )
      }}
    >
      <ol aria-label="Pasos" className="space-y-2">
        {pasos.map(({ id, texto, icono }, indice) => (
          <li key={id}>
            <Destino
              id={id}
              etiqueta={`Posición ${indice + 1}`}
              contenidoFila={
                <Elemento id={id} etiqueta={texto}>
                  <EtiquetaJuego texto={texto} icono={icono} />
                </Elemento>
              }
            />
          </li>
        ))}
      </ol>
      {onVerify && (
        <button
          type="button"
          className="curso-boton curso-boton-principal ht18-accion"
          disabled={verificado}
          onClick={() => {
            setVerificado(true)
            onVerify(pasos.map(({ id }) => id))
          }}
        >
          Verificar orden
        </button>
      )}
    </ZonaJuego>
  )
}

/** HU-47: aplica el orden guardado solo si tiene exactamente los mismos pasos. */
function ordenGuardado(pasos: ElementoJuego[], borrador: unknown) {
  if (!Array.isArray(borrador) || borrador.length !== pasos.length) return pasos
  const porId = new Map(pasos.map((paso) => [paso.id, paso]))
  const orden = borrador.flatMap((id) => (typeof id === 'string' && porId.get(id)) || [])
  return new Set(orden).size === pasos.length ? orden : pasos
}
