// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { axe } from 'vitest-axe'
import { EscenarioPrueba } from './escenarioPrueba'

afterEach(cleanup)

it('expone controles con nombre y no presenta violaciones detectables por axe', async () => {
  const user = userEvent.setup()
  const { container } = render(<EscenarioPrueba onMover={vi.fn()} />)
  const destino = screen.getByRole('button', { name: 'Columna A' })
  expect(destino.getAttribute('aria-disabled')).toBe('true')
  expect((await axe(container)).violations).toEqual([])

  await user.click(screen.getByRole('button', { name: 'Tarjeta A' }))
  expect(destino.getAttribute('aria-disabled')).toBe('false')
  expect((await axe(container)).violations).toEqual([])
})
