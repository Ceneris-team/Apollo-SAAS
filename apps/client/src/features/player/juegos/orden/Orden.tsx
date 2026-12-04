import type { Juego } from '@apollo/schemas'
import { useState } from 'react'
import { Destino, Elemento, ZonaJuego, reordenar } from '../interaccion'

export function Orden({ juego }: { juego: Extract<Juego, { tipo: 'orden' }> }) {
  const [pasos, setPasos] = useState(juego.pasos)

  return (
    <ZonaJuego
      etiqueta="Orden"
      onMover={(origen, destino) =>
        setPasos((actual) =>
          reordenar(
            actual,
            actual.findIndex(({ id }) => id === origen),
            Number(destino),
          ),
        )
      }
    >
      <ol aria-label="Pasos" className="space-y-2">
        {pasos.map(({ id, texto }, indice) => (
          <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Elemento id={id} etiqueta={texto} />
            <Destino id={String(indice)} etiqueta={`Posición ${indice + 1}`} />
          </li>
        ))}
      </ol>
    </ZonaJuego>
  )
}
