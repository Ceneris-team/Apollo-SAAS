import { expect, test } from 'vitest'
import { formatoNota } from './formatoNota'

test('muestra las notas enteras y decimales con el mismo formato que el resultado', () => {
  expect(formatoNota(14.4)).toBe('14,4')
  expect(formatoNota(13.75)).toBe('13,75')
  expect(formatoNota(11)).toBe('11')
})
