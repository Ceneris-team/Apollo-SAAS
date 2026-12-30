// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { useDescargarCertificado, avisoDeCertificado } from './useDescargarCertificado'
import { ErrorSolicitudCertificado, obtenerPdfCertificado } from './descargarCertificado'

vi.mock('./descargarCertificado', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./descargarCertificado')>()),
  obtenerPdfCertificado: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('no inicia dos consultas simultáneas y cancela al desmontar', async () => {
  let signal: AbortSignal | undefined
  vi.mocked(obtenerPdfCertificado).mockImplementation((_codigo, opciones) => {
    signal = opciones?.signal
    return new Promise((_resolve, reject) =>
      signal?.addEventListener(
        'abort',
        () => {
          const error = new Error('cancelado')
          error.name = 'AbortError'
          reject(error)
        },
        { once: true },
      ),
    )
  })
  const { result, unmount } = renderHook(() => useDescargarCertificado('abc'))
  let consulta: Promise<void>
  act(() => {
    consulta = result.current.cargarPdf()
    void result.current.cargarPdf()
  })
  expect(obtenerPdfCertificado).toHaveBeenCalledTimes(1)
  expect(result.current.ocupado).toBe(true)
  unmount()
  expect(signal?.aborted).toBe(true)
  await consulta!
})

test.each([
  [401, 'sesion'],
  [403, 'permiso'],
  [404, 'no-encontrado'],
  [500, 'error'],
] as const)('clasifica el HTTP %i sin confundirlo con un 202', (status, tipo) => {
  expect(avisoDeCertificado(new ErrorSolicitudCertificado(status)).tipo).toBe(tipo)
})
