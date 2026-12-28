// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import JuegoTrabajadorPage from './JuegoTrabajadorPage'
import { juegoFetch } from './juegosApi'

vi.mock('./juegosApi', () => ({ juegoFetch: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})
const payload = {
  templateId: 'true_false',
  version: '1.0',
  config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
  data: {
    segundos: 20,
    opciones: [
      { id: 'v', texto: 'Verdadero' },
      { id: 'f', texto: 'Falso' },
    ],
    items: [
      { id: 'p1', texto: 'Primera afirmación', opcionesIds: ['v', 'f'] },
      { id: 'p2', texto: 'Segunda afirmación', opcionesIds: ['v', 'f'] },
    ],
  },
}
const base = { revisionId: 'revision', payload }
test('HU-39 recupera la afirmación actual y el tiempo del servidor al volver a abrir', async () => {
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    ...base,
    temporizador: {
      id: 'sesion',
      respuestas: [{ itemId: 'p1', opcionId: 'v' }],
      serverNow: '2026-12-17T15:00:00Z',
      venceEn: '2026-12-17T15:00:03Z',
    },
  })
  render(<JuegoTrabajadorPage cursoId="curso" capsulaId="capsula" />)
  expect(await screen.findByText('Segunda afirmación')).toBeTruthy()
  await waitFor(() => expect(screen.getByText('3 s')).toBeTruthy())
  expect(screen.queryByText('Primera afirmación')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Pregunta anterior' })).toBeNull()
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce({
      ...base,
      temporizador: {
        id: 'sesion',
        respuestas: [
          { itemId: 'p1', opcionId: 'v' },
          { itemId: 'p2', opcionId: 'f' },
        ],
        serverNow: '2026-12-17T15:00:01Z',
        venceEn: null,
      },
    })
    .mockResolvedValueOnce({
      resultado: {
        score: 1,
        maxScore: 2,
        passed: true,
        answers: [
          { itemId: 'p1', opcionId: 'v' },
          { itemId: 'p2', opcionId: 'f' },
        ],
        review: [],
      },
    })
  fireEvent.click(screen.getByRole('radio', { name: 'Falso' }))
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar respuesta' }))
  await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(3))
  expect(juegoFetch).toHaveBeenNthCalledWith(
    2,
    expect.stringContaining('/temporizado/respuesta'),
    expect.objectContaining({
      body: JSON.stringify({ sesionId: 'sesion', itemId: 'p2', opcionId: 'f' }),
    }),
  )
  expect(juegoFetch).toHaveBeenNthCalledWith(
    3,
    expect.stringContaining('/intentos'),
    expect.objectContaining({ body: expect.stringContaining('"clave":"sesion"') }),
  )
})

test('DEF-203: Verdadero o Falso del trabajador muestra las fotos asignadas y tarjetas solo texto', async () => {
  const descripcion = 'Comprueba el estado del tablero y la señalización. '.repeat(7).slice(0, 300)
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    revisionId: 'revision',
    payload: {
      ...payload,
      espaciosImagen: [
        { id: 'foto-tablero', descripcion: 'Tablero bloqueado con candado' },
        { id: 'foto-aviso', descripcion, soloTexto: true },
      ],
      assets: { 'foto-tablero': '/api/imagenes-banco/11111111-1111-4111-8111-111111111111' },
    },
    temporizador: {
      id: 'sesion',
      respuestas: [],
      serverNow: '2026-12-24T10:00:00Z',
      venceEn: '2026-12-24T10:00:20Z',
    },
  })

  render(<JuegoTrabajadorPage cursoId="curso" capsulaId="capsula" />)

  const img = await screen.findByRole('img', { name: 'Tablero bloqueado con candado' })
  expect(img.getAttribute('src')).toBe('/api/imagenes-banco/11111111-1111-4111-8111-111111111111')
  const texto = screen.getByRole('region', { name: 'Tarjeta solo texto' }).querySelector('p')!
  expect(texto.textContent).toBe(descripcion)
  expect(texto.className).not.toContain('line-clamp')
})
