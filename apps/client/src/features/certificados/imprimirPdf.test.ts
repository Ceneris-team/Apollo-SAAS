// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { imprimirPdf } from './imprimirPdf'

afterEach(() => {
  vi.restoreAllMocks()
  vi.useRealTimers()
})

test('imprime el PDF real mediante un iframe oculto y lo quita después', () => {
  vi.useFakeTimers()
  const append = vi.spyOn(document.body, 'append')
  imprimirPdf('blob:certificado')

  const marco = append.mock.calls[0][0] as HTMLIFrameElement
  expect(marco.src).toBe('blob:certificado')
  expect(marco.isConnected).toBe(true)

  const focus = vi.fn()
  const print = vi.fn()
  Object.defineProperty(marco, 'contentWindow', { value: { focus, print } })
  marco.dispatchEvent(new Event('load'))

  expect(focus).toHaveBeenCalled()
  expect(print).toHaveBeenCalled()

  vi.runAllTimers()
  expect(marco.isConnected).toBe(false)
})
