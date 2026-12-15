import { useState } from 'react'
import { cancelada, colocada } from './anuncios'
import type { MoverElemento } from './tipos'

export function useSeleccionar(onMover: MoverElemento) {
  const [seleccion, setSeleccion] = useState<{ id: string; etiqueta: string } | null>(null)
  const [mensaje, setMensaje] = useState('')

  function cancelar(anunciar = true) {
    setSeleccion(null)
    setMensaje(anunciar ? cancelada : '')
  }

  return {
    seleccionado: seleccion?.id ?? null,
    mensaje,
    anunciar: setMensaje,
    cancelar,
    seleccionar(id: string, etiqueta: string) {
      if (seleccion?.id === id) {
        cancelar()
        return
      }
      setSeleccion({ id, etiqueta })
      setMensaje(`${etiqueta} seleccionada.`)
    },
    colocar(id: string, etiqueta: string) {
      if (!seleccion) return
      if (onMover(seleccion.id, id) === false) return
      setMensaje(colocada(seleccion.etiqueta, etiqueta))
      setSeleccion(null)
    },
  }
}
