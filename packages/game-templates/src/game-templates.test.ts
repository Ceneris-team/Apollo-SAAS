import assert from 'node:assert/strict'
import test from 'node:test'
import { gameTemplates, scoreGame } from './index.js'

test('expone los seis contratos del motor con identificadores y versiones únicas', () => {
  const ids = gameTemplates.map((template) => `${template.templateId}:${template.version}`)

  assert.equal(ids.length, 6)
  assert.equal(new Set(ids).size, ids.length)
  assert.deepEqual(
    new Set(ids),
    new Set([
      'drag_drop_blocks:1.0',
      'document_viewer:1.0',
      'classify_blocks:1.0',
      'match_pairs:1.0',
      'true_false:1.0',
      'decision_scenario:1.1',
    ]),
  )
})

test('aplica el umbral sin perder precisión decimal y respeta la finalización', () => {
  const config = { pointsPerHit: 0.1, passingScore: 0.3, requireCompletion: true }
  const submission = { hits: 3, total: 4, completed: false, answers: ['a', 'b', 'c'] }
  assert.deepEqual(scoreGame(config, submission), {
    score: 0.3,
    maxScore: 0.4,
    passed: false,
    answers: submission.answers,
  })
  assert.equal(scoreGame(config, { ...submission, completed: true }).passed, true)
  assert.equal(scoreGame({ ...config, requireCompletion: false }, submission).passed, true)
})
