// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { Orden } from './orden/Orden'
import { asignacionesGuardadas } from './interaccion/asignaciones'
import { Decisiones, VerdaderoFalso } from './templates/SeleccionPasos'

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

test('HU-47: verdadero o falso retoma la pregunta y los segundos que le quedaban', () => {
  const alCambiarBorrador = vi.fn()
  render(
    <VerdaderoFalso
      data={{
        segundos: 30,
        opciones: [
          { id: 'v', texto: 'Verdadero' },
          { id: 'f', texto: 'Falso' },
        ],
        items: [
          { id: 'p1', texto: 'Primera', opcionesIds: ['v', 'f'] },
          { id: 'p2', texto: 'Segunda', opcionesIds: ['v', 'f'] },
        ],
      }}
      assets={{}}
      config={{ pointsPerHit: 1, passingScore: 1, requireCompletion: true }}
      permitirRetroceder
      onSubmit={vi.fn()}
      borrador={{
        respuestas: [{ itemId: 'p1', opcionId: 'v' }],
        indice: 1,
        restantes: { p2: 7 },
      }}
      alCambiarBorrador={alCambiarBorrador}
    />,
  )
  expect(screen.getByText('Pregunta 2 de 2')).toBeTruthy()
  // No vuelve a empezar en 30 s: sigue con los 7 que quedaban.
  expect(screen.getByText('Tiempo restante: 7 s')).toBeTruthy()
  expect(alCambiarBorrador).toHaveBeenLastCalledWith({
    respuestas: [{ itemId: 'p1', opcionId: 'v' }],
    indice: 1,
    restantes: { p2: 7 },
  })
  // En Verdadero o falso con cuenta regresiva no debe poder retroceder a la pregunta anterior.
  expect(screen.queryByRole('button', { name: 'Pregunta anterior' })).toBeNull()
})

test('Decisiones permite retroceder cuando permitirRetroceder está activo', () => {
  render(
    <Decisiones
      data={{
        opciones: [
          { id: 'a', texto: 'Opción A' },
          { id: 'b', texto: 'Opción B' },
        ],
        items: [
          { id: 'p1', texto: 'Primera', opcionesIds: ['a', 'b'] },
          { id: 'p2', texto: 'Segunda', opcionesIds: ['a', 'b'] },
        ],
      }}
      assets={{}}
      config={{ pointsPerHit: 1, passingScore: 1, requireCompletion: true }}
      permitirRetroceder
      onSubmit={vi.fn()}
      borrador={{
        respuestas: [{ itemId: 'p1', opcionId: 'a' }],
        indice: 1,
        restantes: {},
      }}
    />,
  )
  expect(screen.getByRole('button', { name: 'Pregunta anterior' })).toBeTruthy()
})
