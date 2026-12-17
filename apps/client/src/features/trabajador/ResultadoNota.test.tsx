// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { ResultadoMiCapacitacionDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { apiFetch } from '../../shared/lib/sesion'
import { ResultadoNota } from './ResultadoNota'

vi.mock('../../shared/lib/sesion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/lib/sesion')>()
  return { ...actual, apiFetch: vi.fn() }
})

const resultado: ResultadoMiCapacitacionDto = {
  nota: 13.8,
  notaMinima: 11,
  aprobada: true,
  intentosUsados: 2,
  intentosMaximos: 3,
  calificadoEn: '2026-12-10T15:00:00.000Z',
  actividades: [
    {
      id: 'v',
      tipo: 'VIDEO',
      titulo: 'Uso del extintor',
      peso: 20,
      aciertos: 2,
      total: 2,
      nota: 20,
    },
    {
      id: 'j',
      tipo: 'JUEGO',
      titulo: 'Clasifica los riesgos',
      peso: 30,
      aciertos: 2,
      total: 4,
      nota: 10,
    },
    {
      id: 'EVALUACION',
      tipo: 'EVALUACION',
      titulo: 'Evaluación final',
      peso: 50,
      aciertos: 3,
      total: 5,
      nota: 12,
    },
  ],
}

beforeEach(() => {
  vi.mocked(apiFetch).mockResolvedValue(Response.json(resultado))
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('CA1: muestra la nota total de 0 a 20, si aprobó y que es la del mejor intento', async () => {
  render(<ResultadoNota cursoId="curso" />)
  expect(await screen.findByLabelText('Nota 13,8 de 20')).toBeTruthy()
  expect(screen.getByText('Aprobado')).toBeTruthy()
  expect(screen.getByText(/Se muestra tu mejor intento de 2\./)).toBeTruthy()
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/mis-capacitaciones/curso/resultado',
    expect.objectContaining({ cache: 'no-store' }),
  )
  // El detalle se abre a pedido.
  expect(screen.queryByRole('list', { name: 'Nota por actividad' })).toBeNull()
})

test('CA2: al abrir el detalle muestra la nota de cada juego, del video y de la evaluación', async () => {
  render(<ResultadoNota cursoId="curso" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Ver detalle por actividad' }))
  const items = within(screen.getByRole('list', { name: 'Nota por actividad' })).getAllByRole(
    'listitem',
  )
  expect(items).toHaveLength(3)
  expect(items[0].textContent).toContain('Uso del extintor')
  expect(items[0].textContent).toContain('Preguntas del video · 2 de 2 correctas')
  expect(items[0].textContent).toContain('Te fue bien')
  expect(items[1].textContent).toContain(
    'Actividad práctica · 2 de 4 aciertos · pesa 30 % de la nota',
  )
  expect(items[1].textContent).toContain('10 / 20')
  expect(items[1].textContent).toContain('Por mejorar')
  expect(items[2].textContent).toContain('Evaluación final')
  expect(items[2].textContent).toContain('12 / 20')
})

test('CA1: indica cuando no aprobó', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({ ...resultado, nota: 8, aprobada: false, intentosUsados: 1 }),
  )
  render(<ResultadoNota cursoId="curso" />)
  expect(await screen.findByText('Desaprobado')).toBeTruthy()
  expect(screen.getByText(/Nota de tu intento\./)).toBeTruthy()
})

test('abre el detalle directamente al venir de «Ver el detalle de mi nota»', async () => {
  render(<ResultadoNota cursoId="curso" abrirDetalle />)
  expect(await screen.findByRole('list', { name: 'Nota por actividad' })).toBeTruthy()
})

test('avisa si no se pudo cargar el resultado', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({ message: 'Aún no tienes una nota en esta capacitación.' }, { status: 404 }),
  )
  render(<ResultadoNota cursoId="curso" />)
  expect(await screen.findByText('Aún no tienes una nota en esta capacitación.')).toBeTruthy()
})
