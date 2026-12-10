import assert from 'node:assert/strict'
import test from 'node:test'
import { gameTemplates, scoreGame } from './index.js'

test('exports uniquely identified game templates with valid versions', () => {
  const ids = gameTemplates.map((template) => template.id)

  assert.equal(new Set(ids).size, ids.length)
  assert.ok(gameTemplates.every((template) => /^\d+\.\d+\.\d+$/.test(template.version)))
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
