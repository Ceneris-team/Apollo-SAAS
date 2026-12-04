// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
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

  await user.click(screen.getByRole('button', { name: 'Pasillo libre de obstáculos' }))
  await user.click(screen.getByRole('button', { name: 'Condición segura' }))

  const columna = screen.getByRole('list', { name: 'Tarjetas en Condición segura' })
  expect(within(columna).getByRole('listitem').textContent).toBe('Pasillo libre de obstáculos')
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

  const piezas = within(screen.getByRole('list', { name: 'Piezas' })).getAllByRole('listitem')
  expect(piezas[0].textContent).toContain('Pareja: Casco de seguridad')
  expect(piezas[1].textContent).toContain('Sin emparejar')
})
