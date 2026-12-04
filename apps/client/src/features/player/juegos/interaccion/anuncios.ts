import type { Announcements } from '@dnd-kit/core'

export const instrucciones = 'Selecciona una pieza y elige un destino. Escape cancela la selección.'

export const instruccionesArrastre =
  'Pulsa Espacio o Intro para empezar a arrastrar. Usa las flechas para elegir un destino. Pulsa Espacio o Intro para soltar, o Escape para cancelar.'

export const colocada = (pieza: string, destino: string) => `${pieza} colocada en ${destino}.`
export const cancelada = 'Selección cancelada.'
export const sinDestino = 'No se movió la pieza. Elige un destino.'

export const anuncios: Announcements = {
  onDragStart: ({ active }) => `${active.data.current?.etiqueta} seleccionada.`,
  onDragOver: ({ over }) => (over ? `Destino: ${over.data.current?.etiqueta}.` : undefined),
  onDragEnd: ({ active, over }) =>
    over ? colocada(active.data.current?.etiqueta, over.data.current?.etiqueta) : sinDestino,
  onDragCancel: () => cancelada,
}
