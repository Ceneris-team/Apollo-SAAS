// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { JuegoSchema } from '@apollo/schemas'
import { afterEach, expect, it } from 'vitest'
import examen from '../../../../../worker/fixtures/examen-seguridad.json'
import { Clasificacion } from './clasificacion/Clasificacion'
import { Emparejar } from './emparejar/Emparejar'
import { Orden } from './orden/Orden'

afterEach(cleanup)

it('muestra la tarjeta en la columna que eligió el trabajador', async () => {
  const user = userEvent.setup()
  const juego = JuegoSchema.parse(examen.bloques[0].juego)
  if (juego.tipo !== 'clasificacion') throw new Error('Bloque de clasificación esperado.')
  render(<Clasificacion juego={juego} />)

  const tarjeta = () => screen.getByRole('button', { name: 'Pasillo libre de obstáculos' })
  await user.pointer({ keys: '[TouchA]', target: tarjeta() })
  await user.pointer({
    keys: '[TouchA]',
    target: screen.getByRole('button', { name: 'Condición segura' }),
  })

  const columna = screen.getByRole('list', { name: 'Tarjetas en Condición segura' })
  const pendientes = screen.getByRole('list', { name: 'Tarjetas' })
  expect(columna.contains(tarjeta())).toBe(true)
  expect(pendientes.contains(tarjeta())).toBe(false)

  await user.click(tarjeta())
  await user.click(screen.getByRole('button', { name: 'Condición de riesgo' }))
  expect(columna.contains(tarjeta())).toBe(false)
  expect(
    screen.getByRole('list', { name: 'Tarjetas en Condición de riesgo' }).contains(tarjeta()),
  ).toBe(true)
})

it('actualiza el orden de los pasos al elegir su nueva posición', async () => {
  const user = userEvent.setup()
  const juego = JuegoSchema.parse(examen.bloques[1].juego)
  if (juego.tipo !== 'orden') throw new Error('Bloque de orden esperado.')
  render(<Orden juego={juego} />)

  await user.click(screen.getByRole('button', { name: 'Detener la tarea de forma segura' }))
  await user.click(screen.getByRole('button', { name: 'Posición 1' }))

  expect(screen.getAllByRole('listitem')[0].textContent).toContain(
    'Detener la tarea de forma segura',
  )
})

it('asocia la opción elegida y libera la pieza que la tenía antes', async () => {
  const user = userEvent.setup()
  const juego = JuegoSchema.parse(examen.bloques[2].juego)
  if (juego.tipo !== 'emparejar') throw new Error('Bloque de emparejar esperado.')
  render(<Emparejar juego={juego} />)

  const casco = screen.getByRole('button', { name: 'Casco de seguridad' })
  await user.click(screen.getByRole('button', { name: 'Protección ocular' }))
  await user.click(casco)
  await user.click(screen.getByRole('button', { name: 'Protección de la cabeza' }))
  await user.click(casco)

  expect(casco.getAttribute('aria-description')).toBe('Emparejada con Protección de la cabeza')
  expect(screen.getByText(`1 de ${juego.pares.length} parejas asignadas`)).toBeTruthy()

  await user.click(casco)
  expect(casco.getAttribute('aria-description')).toBe('Sin emparejar')
  expect(screen.getByText(`0 de ${juego.pares.length} parejas asignadas`)).toBeTruthy()
})
