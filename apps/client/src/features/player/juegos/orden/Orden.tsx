import { useState } from 'react'
import { Destino, Elemento, ZonaJuego, reordenar } from '../interaccion'

export function Orden({
  juego,
  onVerify,
}: {
  juego: { pasos: { id: string; texto: string }[] }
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
            Number(destino),
          ),
        )
      }}
    >
      <ol aria-label="Pasos" className="space-y-2">
        {pasos.map(({ id, texto }, indice) => (
          <li key={id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
            <Elemento id={id} etiqueta={texto} />
            <Destino id={String(indice)} etiqueta={`Posición ${indice + 1}`} />
          </li>
        ))}
      </ol>
      {onVerify && (
        <button
          type="button"
          className="rounded-md border border-ds-border px-4 py-2 disabled:opacity-50"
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
