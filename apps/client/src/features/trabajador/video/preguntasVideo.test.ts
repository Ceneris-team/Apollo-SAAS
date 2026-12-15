import { describe, expect, it } from 'vitest'
import { alternarOpcion, inicioFragmento } from './preguntasVideo'

const preguntas = [
  { id: 'p1', segundo: 40 },
  { id: 'p2', segundo: 90 },
  { id: 'p3', segundo: 150 },
]

describe('HU-46 D3: volver a ver el fragmento', () => {
  it('la primera pregunta vuelve al inicio de la cápsula', () => {
    expect(inicioFragmento(preguntas, 'p1', 10)).toBe(10)
  })

  it('las siguientes vuelven a la pregunta anterior', () => {
    expect(inicioFragmento(preguntas, 'p2', 10)).toBe(40)
    expect(inicioFragmento(preguntas, 'p3', 10)).toBe(90)
  })

  it('nunca antes del inicio del fragmento', () => {
    expect(
      inicioFragmento(
        [
          { id: 'a', segundo: 5 },
          { id: 'b', segundo: 50 },
        ],
        'b',
        20,
      ),
    ).toBe(20)
  })
})

describe('HU-46: elegir opciones', () => {
  it('en única y V/F reemplaza la elección', () => {
    expect(alternarOpcion(['a'], 'b', false)).toEqual(['b'])
  })

  it('en varias correctas marca y desmarca', () => {
    expect(alternarOpcion(['a'], 'b', true)).toEqual(['a', 'b'])
    expect(alternarOpcion(['a', 'b'], 'a', true)).toEqual(['b'])
  })
})
