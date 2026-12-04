// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { EscenarioPrueba } from './escenarioPrueba'
import { simularGeometria } from './geometria'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('permite tocar una tarjeta y luego el destino', async () => {
  const mover = vi.fn()
  const user = userEvent.setup()
  render(<EscenarioPrueba onMover={mover} />)
  const estado = within(screen.getByRole('region', { name: 'Juego de prueba' })).getByRole('status')

  await user.pointer({
    keys: '[TouchA]',
    target: screen.getByRole('button', { name: 'Tarjeta A' }),
  })
  expect(estado.textContent).toContain('Tarjeta A seleccionada')
  await user.pointer({
    keys: '[TouchA]',
    target: screen.getByRole('button', { name: 'Columna B' }),
  })
  expect(mover).toHaveBeenCalledExactlyOnceWith('tarjeta', 'columna-b')
  expect(estado.textContent).toContain('Tarjeta A colocada en Columna B')
})

it('tocar dos veces deselecciona y un destino sin selección no mueve la tarjeta', async () => {
  const mover = vi.fn()
  const user = userEvent.setup()
  render(<EscenarioPrueba onMover={mover} />)
  const tarjeta = screen.getByRole('button', { name: 'Tarjeta A' })
  await user.click(tarjeta)
  await user.click(tarjeta)
  await user.click(screen.getByRole('button', { name: 'Columna B' }))

  expect(tarjeta.getAttribute('aria-pressed')).toBe('false')
  expect(mover).not.toHaveBeenCalled()
})

it('suelta fuera de los destinos sin mover la tarjeta', async () => {
  const mover = vi.fn()
  render(<EscenarioPrueba onMover={mover} />)
  const asa = screen.getByRole('button', { name: 'Arrastrar Tarjeta A' })
  fireEvent.mouseDown(asa, { button: 0, clientX: 5, clientY: 5 })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 35, clientY: 35 })
  expect(asa.getAttribute('aria-pressed')).toBe('true')
  fireEvent.mouseUp(document, { clientX: 35, clientY: 35 })

  expect(mover).not.toHaveBeenCalled()
})

it('activa el arrastre táctil tras mantener el asa y coloca la pieza', async () => {
  simularGeometria()
  const mover = vi.fn()
  render(<EscenarioPrueba onMover={mover} />)
  const asa = screen.getByRole('button', { name: 'Arrastrar Tarjeta A' })
  const inicio = { identifier: 1, clientX: 5, clientY: 5, target: asa }
  fireEvent.touchStart(asa, { touches: [inicio] })
  expect(asa.getAttribute('aria-pressed')).not.toBe('true')
  await waitFor(() => expect(asa.getAttribute('aria-pressed')).toBe('true'))

  const destino = { ...inicio, clientX: 200, clientY: 95 }
  fireEvent.touchMove(asa, { touches: [destino] })
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Columna B' }).hasAttribute('data-sobre')).toBe(true),
  )
  fireEvent.touchEnd(asa, { touches: [], changedTouches: [destino] })
  expect(mover).toHaveBeenCalledExactlyOnceWith('tarjeta', 'columna-b')
})
