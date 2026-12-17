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
  vi.mocked(juegoFetch).mockReset()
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

test('HU-27: muestra el editor visual y genera un escenario', async () => {
  const revision = {
    id: 'revision',
    estado: 'DRAFT',
    contenido: {
      templateId: 'decision_scenario',
      version: '1.0',
      config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
      data: {
        opciones: [
          { id: 'detener', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
          { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
        ],
        items: [
          {
            id: 'situacion',
            texto: 'Hay un peligro activo.',
            opcionesIds: ['detener', 'continuar'],
            correctaId: 'detener',
            explanation: 'Primero se controla el peligro.',
          },
        ],
      },
    },
  }
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce(revision)
    .mockResolvedValueOnce(revision)

  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)

  expect((await screen.findAllByDisplayValue('Detener')).length).toBeGreaterThan(0)
  expect(screen.getByDisplayValue('Se evita la exposición.')).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Situación o tema para generar' }), {
    target: { value: 'Enchufe dañado' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Generar escenario con IA' }))
  await waitFor(() =>
    expect(juegoFetch).toHaveBeenLastCalledWith(
      '/api/capacitaciones/curso/capsulas/capsula/juego/generar-escenario',
      expect.objectContaining({ method: 'POST' }),
    ),
  )
})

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
