// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { EvaluacionPage } from './EvaluacionPage'
import { apiFetch } from '../../shared/lib/sesion'

vi.mock('../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/')
})

const curso = {
  id: 'curso',
  titulo: 'Uso de EPP',
  descripcion: 'd',
  categoria: 'c',
  duracionMinutos: 30,
  empresaId: 'e',
  creadoPorId: 'u',
  notaMinima: 11,
  intentos: 2,
  preguntasEvaluacion: null,
  esperaIntentosHoras: 0,
  estado: 'DRAFT',
  creadoEn: '2026-12-16T00:00:00.000Z',
}

test('un enlace desde la revisión muestra solo la evaluación del curso seleccionado', async () => {
  window.history.replaceState(null, '', '/admin/evaluacion?curso=curso')
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json([curso, { ...curso, id: 'otro', titulo: 'Otro curso' }]),
  )
  render(<EvaluacionPage />)
  expect(await screen.findByText('Uso de EPP')).toBeTruthy()
  expect(screen.queryByText('Otro curso')).toBeNull()
  expect(
    screen
      .getByRole('link', { name: 'Volver a configuración de la capacitación' })
      .getAttribute('href'),
  ).toBe('/admin/capacitaciones/curso/revision')
})

test('HU-54: guarda el número de intentos y la espera en horas', async () => {
  vi.mocked(apiFetch).mockImplementation(async (_ruta, init) =>
    init?.method === 'PATCH' ? Response.json({}) : Response.json([curso]),
  )
  render(<EvaluacionPage />)
  const intentos = await screen.findByLabelText('Intentos permitidos')
  expect((intentos as HTMLInputElement).value).toBe('2')
  fireEvent.change(intentos, { target: { value: '3' } })
  fireEvent.change(screen.getByLabelText('Espera entre intentos (horas)'), {
    target: { value: '24' },
  })
  fireEvent.change(screen.getByLabelText('Tiempo de examen (minutos)'), {
    target: { value: '15' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar evaluación' }))
  await waitFor(() => expect(screen.getByRole('status').textContent).toBe('Evaluación guardada.'))
  const [ruta, opciones] = vi.mocked(apiFetch).mock.calls[1]
  expect(ruta).toBe('/api/capacitaciones/curso/evaluacion')
  expect(JSON.parse(String(opciones?.body))).toEqual({
    notaMinima: 11,
    preguntasEvaluacion: null,
    intentos: 3,
    esperaIntentosHoras: 24,
    tiempoExamenMinutos: 15,
  })
})
