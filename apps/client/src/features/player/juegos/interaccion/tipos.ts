import { createContext, useContext } from 'react'

export type MoverElemento = (origenId: string, destinoId: string) => void | false

type ControlInteraccion = {
  seleccionado: string | null
  seleccionar: (id: string, etiqueta: string) => void
  colocar: (id: string, etiqueta: string) => void
}

export const InteraccionContext = createContext<ControlInteraccion | null>(null)

export function useInteraccion() {
  const interaccion = useContext(InteraccionContext)
  if (!interaccion) throw new Error('Los controles de juego deben estar dentro de ZonaJuego.')
  return interaccion
}
