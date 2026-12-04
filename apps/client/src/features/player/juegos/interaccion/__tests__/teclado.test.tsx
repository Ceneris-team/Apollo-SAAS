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

it('selecciona con Espacio, navega con Tab y coloca con Intro', async () => {
  const mover = vi.fn()
  const user = userEvent.setup()
  render(<EscenarioPrueba onMover={mover} />)

  await user.tab()
  expect(document.activeElement?.textContent).toBe('Tarjeta A')
  await user.keyboard('[Space]')
  await user.tab()
  await user.tab()
  expect(document.activeElement?.textContent).toBe('Columna A')
  await user.keyboard('[Enter]')
  expect(mover).toHaveBeenCalledExactlyOnceWith('tarjeta', 'columna-a')
})

it('cancela con Escape y conserva el foco', async () => {
  const mover = vi.fn()
  const user = userEvent.setup()
  render(<EscenarioPrueba onMover={mover} />)
  await user.tab()
  const tarjeta = document.activeElement
  await user.keyboard('[Enter][Escape]')

  expect(document.activeElement).toBe(tarjeta)
  const estado = within(screen.getByRole('region', { name: 'Juego de prueba' })).getByRole('status')
  expect(estado.textContent).toBe('Selección cancelada.')
  expect(mover).not.toHaveBeenCalled()
})

it('arrastra con el sensor de teclado y suelta en el segundo destino', async () => {
  simularGeometria()
  const mover = vi.fn()
  const user = userEvent.setup()
  render(<EscenarioPrueba onMover={mover} />)

  await user.tab()
  await user.tab()
  await user.keyboard('[Space]')
  await waitFor(() =>
    expect(
      screen.getByRole('button', { name: 'Arrastrar Tarjeta A' }).getAttribute('aria-pressed'),
    ).toBe('true'),
  )
  await user.keyboard('[ArrowDown]')
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Columna A' }).hasAttribute('data-sobre')).toBe(true),
  )
  await user.keyboard('[ArrowDown]')
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Columna B' }).hasAttribute('data-sobre')).toBe(true),
  )
  await user.keyboard('[Enter]')
  expect(mover).toHaveBeenCalledExactlyOnceWith('tarjeta', 'columna-b')
})

it('arrastra y suelta con el sensor de mouse', async () => {
  simularGeometria()
  const mover = vi.fn()
  render(<EscenarioPrueba onMover={mover} />)
  fireEvent.mouseDown(screen.getByRole('button', { name: 'Arrastrar Tarjeta A' }), {
    button: 0,
    clientX: 5,
    clientY: 5,
  })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 25, clientY: 5 })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 200, clientY: 95 })
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Columna B' }).hasAttribute('data-sobre')).toBe(true),
  )
  fireEvent.mouseUp(document, { clientX: 200, clientY: 95 })
  expect(mover).toHaveBeenCalledExactlyOnceWith('tarjeta', 'columna-b')
})
