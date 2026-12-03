import type { Juego } from '@apollo/schemas'
import { useState } from 'react'
import { Destino, Elemento, ZonaJuego } from '../interaccion'

type Pieza = Extract<Juego, { tipo: 'emparejar' }>['pares'][number]['izquierda']

const etiquetaPieza = (pieza: Pieza, indice: number) =>
  pieza.tipo === 'texto' ? pieza.texto : (pieza.textoAlternativo ?? `Imagen ${indice + 1}`)

function ContenidoPieza({ pieza, etiqueta }: { pieza: Pieza; etiqueta: string }) {
  return pieza.tipo === 'texto' ? (
    pieza.texto
  ) : (
    <span className="grid gap-1">
      <img
        src={pieza.url}
        alt=""
        draggable={false}
        className="h-16 max-w-full object-contain"
        onError={(event) => {
          event.currentTarget.hidden = true
        }}
      />
      {etiqueta}
    </span>
  )
}

export function Emparejar({ juego }: { juego: Extract<Juego, { tipo: 'emparejar' }> }) {
  const [parejas, setParejas] = useState<Partial<Record<string, string>>>({})
  const opciones = [...juego.pares.slice(1), juego.pares[0]]

  return (
    <ZonaJuego
      etiqueta="Emparejar"
      onMover={(origen, destino) =>
        setParejas((previo) => ({
          ...Object.fromEntries(Object.entries(previo).filter(([, id]) => id !== destino)),
          [origen]: destino,
        }))
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <ul aria-label="Piezas" className="space-y-2">
          {juego.pares.map(({ id, izquierda }, indice) => {
            const etiqueta = etiquetaPieza(izquierda, indice)
            const opcion = opciones.findIndex((par) => par.id === parejas[id])
            return (
              <li key={id}>
                <Elemento id={id} etiqueta={etiqueta}>
                  <ContenidoPieza pieza={izquierda} etiqueta={etiqueta} />
                </Elemento>
                <p className="px-2 text-sm text-ds-text-secondary">
                  {opcion < 0
                    ? 'Sin emparejar'
                    : `Pareja: ${etiquetaPieza(opciones[opcion].derecha, opcion)}`}
                </p>
              </li>
            )
          })}
        </ul>
        <ul aria-label="Opciones" className="space-y-2">
          {opciones.map(({ id, derecha }, indice) => {
            const etiqueta = etiquetaPieza(derecha, indice)
            return (
              <li key={id}>
                <Destino id={id} etiqueta={etiqueta}>
                  <ContenidoPieza pieza={derecha} etiqueta={etiqueta} />
                </Destino>
              </li>
            )
          })}
        </ul>
      </div>
    </ZonaJuego>
  )
}
