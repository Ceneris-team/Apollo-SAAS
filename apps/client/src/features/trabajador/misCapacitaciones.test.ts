import { describe, expect, it } from 'vitest'
import { modulosHechos } from './misCapacitaciones'

const k = (completada: boolean) => ({
  id: String(Math.random()),
  titulo: 'x',
  tipo: 'VIDEO' as const,
  completada,
})

describe('HU-45: módulos hechos en la vista del curso', () => {
  it('usa lo que registró el servidor, aunque no sea en orden', () => {
    expect(modulosHechos([k(false), k(true), k(false)], 1, false)).toEqual([false, true, false])
  })

  it('sin registros por cápsula, los primeros n están hechos (avance anterior)', () => {
    expect(modulosHechos([k(false), k(false), k(false)], 2, false)).toEqual([true, true, false])
  })

  it('una capacitación aprobada tiene todo hecho', () => {
    expect(modulosHechos([k(false), k(false)], 0, true)).toEqual([true, true])
  })
})
