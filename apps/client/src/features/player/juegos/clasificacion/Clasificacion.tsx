import type { Juego } from '@apollo/schemas'
import { useState } from 'react'
import { Destino, Elemento, ZonaJuego } from '../interaccion'

export function Clasificacion({ juego }: { juego: Extract<Juego, { tipo: 'clasificacion' }> }) {
  const [ubicaciones, setUbicaciones] = useState<Partial<Record<string, string>>>({})

  return (
    <ZonaJuego
      etiqueta="Clasificación"
      onMover={(tarjeta, columna) =>
        setUbicaciones((previo) => ({ ...previo, [tarjeta]: columna }))
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <ul aria-label="Tarjetas" className="space-y-2">
          {juego.tarjetas.map(({ id, texto }) => (
            <li key={id}>
              <Elemento id={id} etiqueta={texto} />
              <p className="px-2 text-sm text-ds-text-secondary">
                {juego.columnas.find((columna) => columna.id === ubicaciones[id])?.texto ??
                  'Sin clasificar'}
              </p>
            </li>
          ))}
        </ul>
        <ul aria-label="Columnas" className="space-y-2">
          {juego.columnas.map(({ id, texto }) => (
            <li key={id} className="rounded-ds-control bg-ds-secondary p-2">
              <Destino id={id} etiqueta={texto} />
              <ul aria-label={`Tarjetas en ${texto}`} className="space-y-1 px-2">
                {juego.tarjetas
                  .filter((tarjeta) => ubicaciones[tarjeta.id] === id)
                  .map((tarjeta) => (
                    <li key={tarjeta.id}>{tarjeta.texto}</li>
                  ))}
              </ul>
            </li>
          ))}
        </ul>
      </div>
    </ZonaJuego>
  )
}
