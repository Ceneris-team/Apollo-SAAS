// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useCelebrarCertificado } from './useCelebrarCertificado'

const animacion = vi.hoisted(() => {
  const disparar = Object.assign(vi.fn(), { reset: vi.fn() })
  return { disparar, crear: vi.fn(() => disparar) }
})
vi.mock('canvas-confetti', () => ({ default: { create: animacion.crear } }))

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

test('celebra al mostrar el documento y retira el confeti a los cinco segundos', async () => {
  vi.stubGlobal('matchMedia', () => ({ matches: false }))
  vi.useFakeTimers()
  const { rerender } = renderHook(
    ({ codigo }: { codigo?: string }) => useCelebrarCertificado(codigo),
    { initialProps: {} },
  )
  expect(document.querySelector('.cert-confeti')).toBeNull()
  rerender({ codigo: 'emitido' })
  await act(async () => vi.dynamicImportSettled())
  expect(document.querySelector('.cert-confeti')).not.toBeNull()
  expect(animacion.disparar).toHaveBeenCalled()
  await vi.advanceTimersByTimeAsync(4999)
  expect(document.querySelector('.cert-confeti')).not.toBeNull()
  await vi.advanceTimersByTimeAsync(1)
  expect(document.querySelector('.cert-confeti')).toBeNull()
  expect(animacion.disparar.reset).toHaveBeenCalled()
})
