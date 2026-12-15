import { useState } from 'react'
import type { ElementoJuego } from '@apollo/schemas'
import { EtiquetaJuego } from '../components/EtiquetaJuego'
import { Destino, Elemento, ZonaJuego, reordenar } from '../interaccion'

export function Orden({
  juego,
  onVerify,
}: {
  juego: { pasos: ElementoJuego[] }
  onVerify?: (pasos: string[]) => void
}) {
  const [pasos, setPasos] = useState(juego.pasos)
  const [verificado, setVerificado] = useState(false)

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
