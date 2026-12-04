import { Destino, Elemento, ZonaJuego } from '..'
import type { MoverElemento } from '..'

export function EscenarioPrueba({ onMover }: { onMover: MoverElemento }) {
  return (
    <main>
      <ZonaJuego etiqueta="Juego de prueba" onMover={onMover}>
        <Elemento id="tarjeta" etiqueta="Tarjeta A" />
        <Destino id="columna-a" etiqueta="Columna A" />
        <Destino id="columna-b" etiqueta="Columna B" />
      </ZonaJuego>
    </main>
  )
}
