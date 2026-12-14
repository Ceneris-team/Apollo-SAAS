import { expect, test } from 'vitest'
import { unirPuntos } from './puntoGuardado'

const respuesta = (ids: string[]) => ({
  ids,
  correcta: true,
  respuestas: ids,
  explicacion: '',
})

test('HU-47: sin punto en el servidor se usa la copia local', () => {
  expect(unirPuntos({ completadas: ['a'], respuestas: {}, seccionId: 'a' }, undefined)).toEqual({
    completadas: ['a'],
    respuestas: {},
    seccionId: 'a',
    posiciones: {},
  })
})

test('HU-47: suma lo completado y en lo demás manda el servidor', () => {
  const unido = unirPuntos(
    {
      completadas: ['a'],
      respuestas: { p: { q1: respuesta(['x']), q2: respuesta(['y']) } },
      seccionId: 'a',
      posiciones: { v: { segundo: 10 }, d: { diapositiva: 2 } },
    },
    {
      version: '1:1',
      seccionId: 'b',
      completadas: ['b'],
      respuestas: { p: { q1: respuesta(['z']) } },
      posiciones: { v: { segundo: 80 } },
    },
  )
  expect(unido.completadas.sort()).toEqual(['a', 'b'])
  expect(unido.seccionId).toBe('b')
  expect(unido.respuestas.p.q1.ids).toEqual(['z'])
  expect(unido.respuestas.p.q2.ids).toEqual(['y'])
  expect(unido.posiciones).toEqual({ v: { segundo: 80 }, d: { diapositiva: 2 } })
})
