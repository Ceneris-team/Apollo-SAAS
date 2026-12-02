import assert from 'node:assert/strict'
import test from 'node:test'
import { crearCapacitacionSchema, jobMessageSchema } from './index.js'

test('job schema validates versioned messages and rejects unknown envelope fields', () => {
  const valid = {
    schemaVersion: 1,
    jobId: '69af8e4b-ed35-4f44-8711-7723767a0e95',
    type: 'GENERAR_REPORTE',
    payload: { reporteId: 'reporte-01' },
    createdAt: '2026-12-01T10:00:00.000Z',
  }
  assert.equal(jobMessageSchema.safeParse(valid).success, true)
  assert.equal(jobMessageSchema.safeParse({ ...valid, schemaVersion: 2 }).success, false)
  assert.equal(jobMessageSchema.safeParse({ ...valid, unexpected: true }).success, false)
})

test('training input trims required text and defaults the minimum grade', () => {
  const result = crearCapacitacionSchema.parse({
    titulo: '  Inducción ',
    descripcion: 'Seguridad en planta',
    categoria: 'SST',
    duracionMinutos: 60,
    intentos: 3,
  })
  assert.equal(result.titulo, 'Inducción')
  assert.equal(result.notaMinima, 11)
  assert.equal(crearCapacitacionSchema.safeParse({ ...result, notaMinima: 21 }).success, false)
  assert.equal(crearCapacitacionSchema.safeParse({ ...result, notaMinima: 11.111 }).success, false)
})
