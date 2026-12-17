// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import JuegoAutorPage from './JuegoAutorPage'
import { juegoFetch } from './juegosApi'

vi.mock('./juegosApi', () => ({ juegoFetch: vi.fn() }))
vi.mock('../../trabajador/CapsulasCapacitacionModal', () => ({
  CapsulasCapacitacionModal: () => null,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

function contenido(total: number) {
  return {
    templateId: 'drag_drop_blocks',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      steps: Array.from({ length: total }, (_, i) => ({
        id: `p${i}`,
        texto: `Paso ${i + 1}`,
        explanation: 'Motivo',
      })),
    },
  }
}

test.each([2, 11])(
  'DEF-80: avisa en español al guardar %i pasos y no envía contenido inválido',
  async (total) => {
    vi.mocked(juegoFetch).mockResolvedValueOnce(null)
    render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
    const campo = await screen.findByRole('textbox', { name: 'Contenido JSON' })
    fireEvent.change(campo, { target: { value: JSON.stringify(contenido(total)) } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      total < 3 ? 'al menos 3 pasos' : 'como máximo 10 pasos',
    )
    expect(juegoFetch).toHaveBeenCalledTimes(1)

    const corregido = contenido(total < 3 ? 3 : 10)
    vi.mocked(juegoFetch).mockResolvedValueOnce({
      id: 'revision',
      estado: 'DRAFT',
      contenido: corregido,
    })
    fireEvent.change(campo, { target: { value: JSON.stringify(corregido) } })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
    expect(juegoFetch).toHaveBeenLastCalledWith(
      '/api/capacitaciones/curso/capsulas/capsula/juego/borrador',
      expect.objectContaining({ method: 'PUT', body: JSON.stringify(corregido) }),
    )
    expect((await screen.findByRole('status')).textContent).toContain('Borrador')
  },
)
