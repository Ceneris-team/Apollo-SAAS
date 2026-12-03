import type { JobMessage } from '@apollo/schemas'

export type JobHandler = (message: JobMessage) => Promise<void>

export class WorkerRegistry {
  private readonly handlers = new Map<string, JobHandler>()

  register(type: string, handler: JobHandler) {
    if (this.handlers.has(type)) {
      throw new Error(`A worker handler is already registered for "${type}".`)
    }
    this.handlers.set(type, handler)
  }

  async process(message: JobMessage) {
    const handler = this.handlers.get(message.type)
    if (!handler) {
      throw new Error(`No worker handler is registered for "${message.type}".`)
    }
    await handler(message)
  }
}

export interface MessageSource {
  /** Receives or long-polls until a message arrives or the signal is aborted. */
  receive(signal: AbortSignal): Promise<JobMessage | undefined>
  acknowledge(message: JobMessage): Promise<void>
}

export class WorkerRuntime {
  constructor(
    private readonly registry: WorkerRegistry,
    private readonly source: MessageSource,
  ) {}

  async run(signal: AbortSignal) {
    while (!signal.aborted) {
      const message = await this.source.receive(signal)
      if (!message) continue

      await this.registry.process(message)
      await this.source.acknowledge(message)
    }
  }
}
