import Ajv, { type AnySchema } from 'ajv';

export interface JobMessage {
  schemaVersion: 1;
  jobId: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
  correlationId?: string;
}

export const JOB_MESSAGE_SCHEMA: AnySchema = {
  $schema: 'http://json-schema.org/draft-07/schema#',
  title: 'Apollo asynchronous job message',
  type: 'object',
  additionalProperties: false,
  properties: {
    schemaVersion: { const: 1 },
    jobId: {
      type: 'string',
      pattern: '^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$',
    },
    type: {
      type: 'string',
      minLength: 1,
      maxLength: 100,
      pattern: '^[A-Z][A-Z0-9_]*$',
    },
    payload: {
      type: 'object',
      additionalProperties: true,
    },
    createdAt: {
      type: 'string',
      minLength: 20,
      maxLength: 40,
    },
    correlationId: {
      type: 'string',
      minLength: 1,
      maxLength: 128,
    },
  },
  required: ['schemaVersion', 'jobId', 'type', 'payload', 'createdAt'],
};

const validateSchema = new Ajv({ allErrors: true }).compile<JobMessage>(JOB_MESSAGE_SCHEMA);

export function validarMensajeTrabajo(value: unknown): value is JobMessage {
  if (!validateSchema(value)) return false;
  return !Number.isNaN(Date.parse(value.createdAt));
}
