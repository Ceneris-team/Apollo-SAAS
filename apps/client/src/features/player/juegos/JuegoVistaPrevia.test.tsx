// @vitest-environment jsdom
import { cleanup, configure, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { CapsulasCapacitacionModal } from '../../trabajador/CapsulasCapacitacionModal'
import { apiFetch } from '../../../shared/lib/sesion'
import JuegoTrabajadorPage from './JuegoTrabajadorPage'
import { juegoFetch } from './juegosApi'

// Con toda la suite en paralelo el juego tarda más en montarse: se espera hasta 5 s.
configure({ asyncUtilTimeout: 5000 })

vi.mock('./juegosApi', () => ({ juegoFetch: vi.fn() }))
vi.mock('../../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test.each(['admin', 'supervisor'] as const)(
  'abre la pantalla y corrige el juego dentro de la vista previa de %s',
  async (espacio) => {
    const endpoint = '/api/capacitaciones/curso/capsulas/capsula/juego'
    const payload = {
      templateId: 'drag_drop_blocks',
      version: '1.0',
      config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
      data: {
        steps: [
          { id: 'a', texto: 'Uno' },
          { id: 'b', texto: 'Dos' },
          { id: 'c', texto: 'Tres' },
        ],
      },
    }
    vi.mocked(apiFetch).mockImplementation(async (url) => {
      if (url === '/api/capacitaciones/curso/recorrido')
        return Response.json({
          capacitacion: { id: 'curso', titulo: 'Curso demo' },
          pasos: [
            {
              id: 'pantalla',
              titulo: 'Introducción',
              tipo: 'DIAPOSITIVAS',
              contenido: { texto: 'Leer antes de jugar.' },
            },
            { id: 'capsula', titulo: 'Ordenar pasos', tipo: 'JUEGO', contenido: {} },
          ],
        })
      if (url === '/api/capacitaciones/curso/capsulas/pantalla/pantalla')
        return Response.json({
          titulo: 'Introducción',
          contenido: { texto: 'Leer antes de jugar.' },
          preguntas: [],
        })
      throw new Error(url)
    })
    vi.mocked(juegoFetch)
      .mockResolvedValueOnce({ revisionId: 'revision', payload })
      .mockResolvedValueOnce({
        resultado: {
          score: 3,
          maxScore: 3,
          passed: true,
          answers: ['a', 'b', 'c'],
          review: [],
        },
      })
    render(
      <CapsulasCapacitacionModal
        capacitacion={{ id: 'curso', capsulaId: 'pantalla' }}
        espacio={espacio}
        onCerrar={vi.fn()}
      />,
    )
    const modal = within(await screen.findByRole('dialog', { name: 'Curso demo' }))
    expect(
      modal.getByText('Vista previa del curso. El avance y los resultados no se guardan.'),
    ).toBeTruthy()
    expect(await modal.findByText('Leer antes de jugar.')).toBeTruthy()
    const formato = modal.getByRole('button', { name: 'Vista móvil' })
    fireEvent.click(formato)
    expect(formato.getAttribute('aria-pressed')).toBe('true')
    fireEvent.click(modal.getByRole('button', { name: 'Siguiente' }))
    fireEvent.click(await modal.findByRole('button', { name: 'Verificar orden' }))
    expect(await modal.findByText('Aprobado · 3 de 3 puntos')).toBeTruthy()
    expect(juegoFetch).toHaveBeenCalledTimes(2)
    expect(juegoFetch).toHaveBeenNthCalledWith(1, `${endpoint}/vista-previa`, expect.anything())
    expect(juegoFetch).toHaveBeenNthCalledWith(
      2,
      `${endpoint}/revision/vista-previa`,
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify(['a', 'b', 'c']),
      }),
    )
  },
)

test('usa los textos de la revisión calificada al abrir un intento anterior', async () => {
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    revisionId: 'nueva',
    payload: {
      templateId: 'drag_drop_blocks',
      version: '1.0',
      config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
      data: { steps: [{ id: 'd', texto: 'Nuevo' }] },
    },
    resultadoAnterior: {
      score: 1,
      maxScore: 3,
      passed: false,
      answers: ['a', 'c', 'b'],
      review: [
        {
          itemId: 'c',
          item: 'Verificar',
          userAnswer: 'Posición 2',
          correctAnswer: 'Posición 3',
          explanation: 'Motivo',
        },
      ],
      pasos: [
        { id: 'a', texto: 'Cortar' },
        { id: 'b', texto: 'Bloquear' },
        { id: 'c', texto: 'Verificar' },
      ],
    },
  })
  render(<JuegoTrabajadorPage cursoId="curso" capsulaId="capsula" />)
  const lista = await screen.findByRole('list', { name: 'Posiciones verificadas' })
  const textos = within(lista)
    .getAllByRole('listitem')
    .map((elemento) => elemento.textContent)
  expect(textos).toEqual([
    'Posición 1 · Cortar · Correcta',
    'Posición 2 · Verificar · Incorrecta',
    'Posición 3 · Bloquear · Correcta',
  ])
})
