import assert from 'node:assert/strict'
import test from 'node:test'
import { gameTemplates } from './index.js'

test('exports uniquely identified game templates with valid versions', () => {
  const ids = gameTemplates.map((template) => template.id)

  assert.equal(new Set(ids).size, ids.length)
  assert.ok(gameTemplates.every((template) => /^\d+\.\d+\.\d+$/.test(template.version)))
})
