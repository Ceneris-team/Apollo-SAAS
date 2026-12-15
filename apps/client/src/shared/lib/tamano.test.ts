import { expect, it } from 'vitest'
import { cantidad, formatoTamano } from './tamano'

it('DEF-40: redondea los GB a 2 decimales y los MB a 1', () => {
  expect(formatoTamano(2_223_510_974)).toBe('2.22 GB')
  expect(formatoTamano(5_000_000_000)).toBe('5 GB')
  expect(formatoTamano(1_500_000_000)).toBe('1.5 GB')
  expect(formatoTamano(750_000_000)).toBe('750 MB')
  expect(formatoTamano(1_540_000)).toBe('1.5 MB')
})

it('DEF-65: un archivo pequeño nunca se muestra como «0 MB»', () => {
  expect(formatoTamano(1_731)).toBe('2 KB')
  expect(formatoTamano(300_000)).toBe('300 KB')
  expect(formatoTamano(999)).toBe('999 bytes')
  expect(formatoTamano(1)).toBe('1 byte')
})

it('DEF-64: singular y plural de páginas y diapositivas', () => {
  expect(cantidad(1, 'página')).toBe('1 página')
  expect(cantidad(3, 'página')).toBe('3 páginas')
  expect(cantidad(1, 'diapositiva')).toBe('1 diapositiva')
  expect(cantidad(1_200, 'diapositiva')).toBe('1,200 diapositivas')
})
