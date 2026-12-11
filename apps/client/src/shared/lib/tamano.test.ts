import { expect, it } from 'vitest'
import { formatoTamano } from './tamano'

it('DEF-40: redondea los GB a 2 decimales y los MB a 1', () => {
  expect(formatoTamano(2_223_510_974)).toBe('2.22 GB')
  expect(formatoTamano(5_000_000_000)).toBe('5 GB')
  expect(formatoTamano(1_500_000_000)).toBe('1.5 GB')
  expect(formatoTamano(750_000_000)).toBe('750 MB')
  expect(formatoTamano(1_540_000)).toBe('1.5 MB')
})
