import { Injectable } from '@nestjs/common';
import type { JobMessage } from './job-message.schema';

export interface JobProcessorContext {
  jobId: string;
  attempt: number;
}

export type JobProcessor = (
  payload: Record<string, unknown>,
  context: JobProcessorContext,
) => Promise<void>;

@Injectable()
export class JobProcessorRegistry {
  private readonly processors = new Map<string, JobProcessor>();

  register(type: string, processor: JobProcessor) {
    if (this.processors.has(type)) {
      throw new Error(`A processor is already registered for job type ${type}.`);
    }
    this.processors.set(type, processor);
  }

  async process(message: JobMessage, attempt: number) {
    const processor = this.processors.get(message.type);
    if (!processor) {
      throw new Error(`No processor is registered for job type ${message.type}.`);
    }
    await processor(message.payload, { jobId: message.jobId, attempt });
  }
}
