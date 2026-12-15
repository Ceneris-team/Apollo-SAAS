// @vitest-environment jsdom

import { act, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { PlazoCurso } from './PlazoCurso'

test('cuenta hasta la medianoche en Perú y muestra el vencimiento sin recargar', () => {
  vi.useFakeTimers()
  try {
    vi.setSystemTime(new Date('2026-12-15T04:59:58Z'))
    const { unmount } = render(<PlazoCurso fecha="2026-12-14" />)
    expect(screen.getByRole('timer').textContent).toBe('Tiempo restante · 2 s')
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.getByRole('timer').textContent).toBe('Tiempo restante · 1 s')
    act(() => vi.advanceTimersByTime(1000))
    expect(screen.queryByRole('timer')).toBeNull()
    expect(screen.getByText('Plazo vencido')).toBeTruthy()
    unmount()
  } finally {
    vi.useRealTimers()
  }
})
