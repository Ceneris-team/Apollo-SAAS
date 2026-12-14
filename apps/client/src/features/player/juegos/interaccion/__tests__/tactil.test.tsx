// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { EscenarioPrueba } from './escenarioPrueba'
import { simularGeometria } from './geometria'
import { Orden } from '../../orden/Orden'
import { Emparejar } from '../../emparejar/Emparejar'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

it('muestra la ficha asignada en el destino y permuta dos parejas al corregirlas', async () => {
  const verificar = vi.fn()
  render(
    <Emparejar
      juego={{
        pares: [
          { id: 'a', izquierda: { tipo: 'texto', texto: 'Cabeza' } },
          { id: 'b', izquierda: { tipo: 'texto', texto: 'Ojos' } },
        ],
        opciones: [
          { id: 'x', derecha: { tipo: 'texto', texto: 'Casco', icono: 'hard-hat' } },
          { id: 'y', derecha: { tipo: 'texto', texto: 'Gafas', icono: 'glasses' } },
        ],
      }}
      onVerify={verificar}
    />,
  )
  const user = userEvent.setup()
  const pieza = (name: string) => screen.getByRole('button', { name })
  await user.click(pieza('Cabeza'))
  await user.click(pieza('Gafas'))
  await user.click(pieza('Ojos'))
  await user.click(pieza('Casco'))
  expect(pieza('Gafas').getAttribute('aria-description')).toBe('Emparejada con Cabeza')
  await user.click(pieza('Cabeza'))
  await user.click(pieza('Casco'))
  expect(pieza('Casco').getAttribute('aria-description')).toBe('Emparejada con Cabeza')
  expect(pieza('Gafas').getAttribute('aria-description')).toBe('Emparejada con Ojos')
  await user.click(pieza('Comprobar parejas'))
  expect(verificar).toHaveBeenCalledExactlyOnceWith([
    { itemId: 'a', opcionId: 'x' },
    { itemId: 'b', opcionId: 'y' },
  ])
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

it('reordena al soltar con el ratón sobre el texto de otra fila', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    const fila = this.closest('li')
    const indice = fila?.parentElement ? Array.from(fila.parentElement.children).indexOf(fila) : 0
    return new DOMRect(0, indice * 60, this.classList.contains('ht18-fila-destino') ? 400 : 180, 48)
  })
  render(
    <Orden
      juego={{
        pasos: [
          { id: 'a', texto: 'Uno' },
          { id: 'b', texto: 'Dos' },
        ],
      }}
    />,
  )
  const asa = screen.getByRole('button', { name: 'Arrastrar Uno' })
  fireEvent.mouseDown(asa, { button: 0, clientX: 10, clientY: 10 })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 24, clientY: 20 })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 24, clientY: 80 })
  await waitFor(() =>
    expect(
      screen
        .getByRole('button', { name: 'Dos' })
        .closest('.ht18-fila-destino')
        ?.hasAttribute('data-sobre'),
    ).toBe(true),
  )
  fireEvent.mouseUp(document, { clientX: 24, clientY: 80 })
  const [primera, segunda] = within(screen.getByRole('list', { name: 'Pasos' })).getAllByRole(
    'listitem',
  )
  expect(within(primera).getByRole('button', { name: 'Dos' })).toBeTruthy()
  expect(within(segunda).getByRole('button', { name: 'Uno' })).toBeTruthy()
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

it('empareja al soltar con el ratón aunque el origen y el destino compartan ID del JSON', async () => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.classList.contains('ht18-destino')
      ? new DOMRect(200, 60, 160, 44)
      : new DOMRect(0, 0, 140, 44)
  })
  render(
    <Emparejar
      juego={{
        pares: [{ id: 'a', izquierda: { tipo: 'texto', texto: 'Cabeza' } }],
        opciones: [{ id: 'a', derecha: { tipo: 'texto', texto: 'Casco' } }],
      }}
    />,
  )
  const asa = screen.getByRole('button', { name: 'Arrastrar Cabeza' })
  const destino = screen.getByRole('button', { name: 'Casco' })
  fireEvent.mouseDown(asa, { button: 0, clientX: 32, clientY: 20 })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 55, clientY: 24 })
  fireEvent.mouseMove(document, { buttons: 1, clientX: 251, clientY: 85 })
  await waitFor(() => expect(destino.hasAttribute('data-sobre')).toBe(true))
  fireEvent.mouseUp(document, { clientX: 251, clientY: 85 })
  expect(destino.getAttribute('aria-description')).toBe('Emparejada con Cabeza')
})
