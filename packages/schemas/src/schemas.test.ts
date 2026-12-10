import assert from 'node:assert/strict'
import test from 'node:test'
import {
  crearCapacitacionSchema,
  evaluateGame,
  jobMessageSchema,
  normalizeEvaluationContent,
  orderGame,
} from './index.js'

const ordering = orderGame.schema.parse(
  normalizeEvaluationContent({
    type: 'ordenar',
    version: 1,
    content: {
      steps: [
        { id: 'xk', text: 'Cortar', explanation: 'Evita descargas.' },
        { id: 'mp', text: 'Bloquear', explanation: 'Evita reconexiones.' },
        { id: 'zt', text: 'Verificar', explanation: 'Confirma el aislamiento.' },
      ],
    },
  }),
)

test('corrige orden correcto, incorrecto y parcial y devuelve cada fallo', () => {
  assert.deepEqual(evaluateGame(ordering, ['xk', 'mp', 'zt']).review, [])
  assert.equal(evaluateGame(ordering, ['xk', 'mp', 'zt']).score, 3)
  const fallido = evaluateGame(ordering, ['zt', 'xk', 'mp'])
  assert.equal(fallido.score, 0)
  assert.equal(fallido.review.length, 3)
  const parcial = evaluateGame(ordering, ['xk', 'zt', 'mp'])
  assert.equal(parcial.score, 1)
  assert.equal(parcial.passed, false)
  assert.deepEqual(parcial.review[0], {
    itemId: 'mp',
    item: 'Bloquear',
    userAnswer: 'Posición 3',
    correctAnswer: 'Posición 2',
    explanation: 'Evita reconexiones.',
  })
  assert.deepEqual(
    parcial.review.map(({ itemId }) => itemId),
    ['mp', 'zt'],
  )
})

test('rechaza respuestas incompletas o con identificadores ajenos o repetidos', () => {
  for (const answer of [
    ['xk', 'mp'],
    ['xk', 'xk', 'zt'],
    ['xk', '?', 'zt'],
  ]) {
    assert.throws(() => evaluateGame(ordering, answer))
  }
})

test('mezcla el orden público y solo transmite id y texto', () => {
  const publico = orderGame.toPublic(ordering, () => 0)
  assert.deepEqual(
    publico.data.steps.map(({ id }) => id),
    ['mp', 'zt', 'xk'],
  )
  for (const elemento of publico.data.steps)
    assert.deepEqual(Object.keys(elemento).sort(), ['id', 'texto'])
  assert.equal(orderGame.publicSchema.safeParse(ordering).success, false)
  assert.equal(orderGame.schema.safeParse(publico).success, false)
})

test('el documento requiere la última página registrada y no tiene errores por elemento', () => {
  const pdf = normalizeEvaluationContent({
    templateId: 'document_viewer',
    version: '1.0',
    assets: { pdf: '/guia.pdf' },
    config: { pointsPerHit: 5, passingScore: 5, requireCompletion: true },
    data: { title: 'Guía', documentAsset: 'pdf', pages: 2 },
  })
  assert.throws(() => evaluateGame(pdf, { lastPage: 1 }))
  assert.throws(() => evaluateGame(pdf, { lastPage: 2, score: 100 }))
  assert.deepEqual(evaluateGame(pdf, { lastPage: 2 }), {
    score: 5,
    maxScore: 5,
    passed: true,
    answers: { lastPage: 2 },
    review: [],
  })
})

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
