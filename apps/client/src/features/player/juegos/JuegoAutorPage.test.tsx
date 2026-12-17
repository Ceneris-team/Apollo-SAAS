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
    vi.mocked(juegoFetch).mockResolvedValueOnce({
      id: 'revision',
      estado: 'DRAFT',
      contenido: contenido(total),
    })
    render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
    const campo = await screen.findByRole('textbox', { name: 'Texto del paso 1' })
    expect(screen.queryByRole('textbox', { name: 'Contenido JSON' })).toBeNull()
    fireEvent.change(campo, { target: { value: 'Paso corregido' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      total < 3 ? 'al menos 3 pasos' : 'como máximo 10 pasos',
    )
    expect(juegoFetch).toHaveBeenCalledTimes(1)

    if (total < 3) {
      fireEvent.click(screen.getByRole('button', { name: 'Agregar paso' }))
      fireEvent.change(screen.getByRole('textbox', { name: 'Texto del paso 3' }), {
        target: { value: 'Paso nuevo' },
      })
      fireEvent.change(
        screen.getAllByRole('textbox', { name: /Explicación de la respuesta correcta/ })[2],
        { target: { value: 'Motivo nuevo' } },
      )
    } else fireEvent.click(screen.getByRole('button', { name: 'Eliminar paso 11' }))
    const corregido = contenido(total < 3 ? 3 : 10)
    vi.mocked(juegoFetch).mockResolvedValueOnce({
      id: 'revision',
      estado: 'DRAFT',
      contenido: corregido,
    })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
    expect(juegoFetch).toHaveBeenLastCalledWith(
      '/api/capacitaciones/curso/capsulas/capsula/juego/borrador',
      expect.objectContaining({ method: 'PUT', body: expect.any(String) }),
    )
    const body = JSON.parse(vi.mocked(juegoFetch).mock.calls[1][1]!.body as string)
    expect(body.data.steps).toHaveLength(total < 3 ? 3 : 10)
    expect(body.data.steps[0].texto).toBe('Paso corregido')
    expect((await screen.findByRole('status')).textContent).toContain('Borrador')
  },
)

test('permite crear un verdadero/falso y seleccionar gráficamente la solución', async () => {
  vi.mocked(juegoFetch).mockResolvedValueOnce(null)
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: /Verdadero o falso/ }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Texto de afirmación 1' }), {
    target: { value: 'Usar casco es obligatorio.' },
  })
  fireEvent.click(screen.getAllByRole('radio', { name: 'Verdadero' })[0])
  fireEvent.change(
    screen.getAllByRole('textbox', { name: /Explicación de la respuesta correcta/ })[0],
    {
      target: { value: 'Protege la cabeza.' },
    },
  )
  expect((screen.getAllByRole('radio', { name: 'Verdadero' })[0] as HTMLInputElement).checked).toBe(
    true,
  )
  expect(screen.queryByRole('textbox', { name: 'Contenido JSON' })).toBeNull()
})

test.each([
  ['Emparejar elementos', 'Pieza', 'Pareja', 'Pareja correcta'],
  ['Clasificación', 'Tarjeta', 'Categoría', 'Categoría correcta'],
  ['Escenario de decisión', 'Situación', 'Opción', 'Respuesta correcta'],
])('crea %s con su formulario y guarda el contrato', async (plantilla, item, opcion, solucion) => {
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce(null)
    .mockImplementationOnce(async (_url, init) => ({
      id: 'revision',
      estado: 'DRAFT',
      contenido: JSON.parse(init!.body as string),
    }))
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(plantilla) }))
  for (let i = 1; i <= (plantilla === 'Emparejar elementos' ? 3 : 2); i++)
    fireEvent.change(screen.getByRole('textbox', { name: `${opcion} ${i}` }), {
      target: { value: `Respuesta ${i}` },
    })
  const cantidad = plantilla === 'Escenario de decisión' ? 1 : plantilla === 'Clasificación' ? 4 : 3
  for (let i = 1; i <= cantidad; i++) {
    fireEvent.change(screen.getByRole('textbox', { name: `Texto de ${item.toLowerCase()} ${i}` }), {
      target: { value: `Elemento ${i}` },
    })
    fireEvent.change(
      screen.getAllByRole('textbox', { name: /Explicación de la respuesta correcta/ })[i - 1],
      { target: { value: `Motivo ${i}` } },
    )
  }
  if (cantidad === 1) fireEvent.click(screen.getByRole('radio', { name: 'Respuesta 1' }))
  if (plantilla === 'Emparejar elementos')
    fireEvent.change(screen.getAllByRole('textbox', { name: 'URL de imagen (opcional)' })[0], {
      target: { value: '/senal.png' },
    })
  expect(screen.getAllByText(solucion).length).toBe(cantidad)
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('configura un visor de PDF sin editar JSON', async () => {
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce(null)
    .mockImplementationOnce(async (_url, init) => ({
      id: 'revision',
      estado: 'DRAFT',
      contenido: JSON.parse(init!.body as string),
    }))
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: /Visor de documentos/ }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Título del documento' }), {
    target: { value: 'Manual SST' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'URL del PDF' }), {
    target: { value: '/manual.pdf' },
  })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Número de páginas' }), {
    target: { value: '3' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
})
