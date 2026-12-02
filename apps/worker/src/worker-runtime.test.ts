import assert from 'node:assert/strict'
import test from 'node:test'
import type { JobMessage } from '@apollo/schemas'
import { WorkerRegistry, WorkerRuntime, type MessageSource } from './index.js'

const message: JobMessage = {
  schemaVersion: 1,
  jobId: '69af8e4b-ed35-4f44-8711-7723767a0e95',
  type: 'GENERAR_REPORTE',
  payload: { reporteId: 'reporte-01' },
  createdAt: '2026-12-01T10:00:00.000Z',
}

test('dispatches a message to its registered worker handler', async () => {
  const registry = new WorkerRegistry()
  let processedId: string | undefined
  registry.register('GENERAR_REPORTE', async (job) => {
    processedId = job.jobId
  })

  await registry.process(message)

  assert.equal(processedId, message.jobId)
})

test('acknowledges a message only after its handler succeeds', async () => {
  const registry = new WorkerRegistry()
  const calls: string[] = []
  registry.register('GENERAR_REPORTE', async () => {
    calls.push('processed')
  })
  const controller = new AbortController()
  const source: MessageSource = {
    async receive() {
      if (calls.includes('received')) {
        controller.abort()
        return undefined
      }
      calls.push('received')
      return message
    },
    async acknowledge() {
      calls.push('acknowledged')
      controller.abort()
    },
  }

  await new WorkerRuntime(registry, source).run(controller.signal)

  assert.deepEqual(calls, ['received', 'processed', 'acknowledged'])
})

test('does not acknowledge a message if its handler fails', async () => {
  const registry = new WorkerRegistry()
  registry.register('GENERAR_REPORTE', async () => {
    throw new Error('Temporary failure')
  })
  let acknowledged = false
  const source: MessageSource = {
    async receive() {
      return message
    },
    async acknowledge() {
      acknowledged = true
    },
  }

  await assert.rejects(
    new WorkerRuntime(registry, source).run(new AbortController().signal),
    /Temporary failure/,
  )
  assert.equal(acknowledged, false)
})
