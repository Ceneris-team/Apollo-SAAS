// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Orden } from './orden/Orden'
import { asignacionesGuardadas } from './interaccion/asignaciones'

afterEach(cleanup)

const pasos = [
  { id: 'x', texto: 'Uno' },
  { id: 'y', texto: 'Dos' },
  { id: 'z', texto: 'Tres' },
]
const orden = () =>
  within(screen.getByRole('list', { name: 'Pasos' }))
    .getAllByRole('listitem')
    .map((li) => li.textContent?.replace(/Posición \d+/, ''))

test('HU-47: el juego de ordenar retoma el orden que llevaba y avisa cada cambio', () => {
  const alCambiar = vi.fn()
  render(<Orden juego={{ pasos }} borrador={['z', 'x', 'y']} alCambiar={alCambiar} />)
  expect(orden()).toEqual(['Tres', 'Uno', 'Dos'])
  expect(alCambiar).toHaveBeenLastCalledWith(['z', 'x', 'y'])
})

test('HU-47: un borrador que no calza con el juego publicado se ignora', () => {
  render(<Orden juego={{ pasos }} borrador={['z', 'x', 'otro']} />)
  expect(orden()).toEqual(['Uno', 'Dos', 'Tres'])
})

test('HU-47: solo se restauran asignaciones válidas', () => {
  expect(
    asignacionesGuardadas(
      { a: 'c1', b: 'c2', fantasma: 'c1', d: 'no-existe' },
      [{ id: 'a' }, { id: 'b', opcionesIds: ['c1'] }, { id: 'd' }],
      ['c1', 'c2'],
    ),
  ).toEqual({ a: 'c1' })
  expect(asignacionesGuardadas(['a'], [{ id: 'a' }], ['c1'])).toEqual({})
})
