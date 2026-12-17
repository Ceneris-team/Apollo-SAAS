// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch } from '../../shared/lib/sesion'
import { ExamenFinal } from './ExamenFinal'

vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})

test('al agotarse el plazo bloquea las preguntas y avisa una sola vez', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({
      venceEn: '2026-12-17T15:00:02.000Z',
      horaServidor: '2026-12-17T15:00:00.000Z',
      preguntas: [
        {
          id: 'p1',
          enunciado: 'Pregunta de prueba',
          tipo: 'OPCION_UNICA',
          opciones: [{ id: 'a', texto: 'Sí' }],
        },
      ],
    }),
  )
  const alVencer = vi.fn()
  vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] })
  await act(async () => {
    render(
      <ExamenFinal
        cursoId="curso"
        guardarAvance={async () => undefined}
        permitirRetroceder
        respuestas={{}}
        alResponder={vi.fn()}
        alCompletar={vi.fn()}
        alVencer={alVencer}
      />,
    )
  })
  expect(screen.getByRole('timer').textContent).toContain('0:02')
  expect(screen.getByRole('radio')).toBeTruthy()
  act(() => vi.advanceTimersByTime(2000))
  expect(screen.getByText('Tiempo de examen agotado')).toBeTruthy()
  expect(screen.queryByRole('radio')).toBeNull()
  act(() => vi.advanceTimersByTime(3000))
  expect(alVencer).toHaveBeenCalledTimes(1)
})
