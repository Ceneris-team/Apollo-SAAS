import { z } from 'zod'

export const jobMessageSchema = z
  .object({
    schemaVersion: z.literal(1),
    jobId: z.string().uuid(),
    type: z
      .string()
      .min(1)
      .max(100)
      .regex(/^[A-Z][A-Z0-9_]*$/),
    payload: z.record(z.string(), z.unknown()),
    createdAt: z.string().datetime(),
    correlationId: z.string().min(1).max(128).optional(),
  })
  .strict()

export type JobMessage = z.infer<typeof jobMessageSchema>

/**
 * HT-10 (DEF-55): contrato del mensaje de la cola SQS en JSON Schema (draft
 * 2020-12), para quien produzca o lea mensajes sin TypeScript. Es el mismo
 * contrato que `jobMessageSchema`: schemas.test.ts comprueba con Ajv que ambos
 * aceptan y rechazan los mismos mensajes, y que `job-message.schema.json` (la
 * copia en archivo que enlaza docs/ht10-sqs.md) es idéntica a esta constante.
 */
export const jobMessageJsonSchema = {
  $schema: 'https://json-schema.org/draft/2020-12/schema',
  $id: 'https://apollo.local/schemas/job-message.schema.json',
  title: 'Mensaje de trabajo asíncrono de Apollo (cola SQS)',
  type: 'object',
  additionalProperties: false,
  required: ['schemaVersion', 'jobId', 'type', 'payload', 'createdAt'],
  properties: {
    schemaVersion: { description: 'Versión del contrato.', const: 1 },
    jobId: {
      description: 'Id de la fila en trabajos_async (UUID).',
      type: 'string',
      format: 'uuid',
      pattern: '^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
    },
    type: {
      description: 'Tipo de trabajo: mayúsculas, dígitos y guiones bajos (p. ej. GENERAR_REPORTE).',
      type: 'string',
      minLength: 1,
      maxLength: 100,
      pattern: '^[A-Z][A-Z0-9_]*$',
    },
    payload: {
      description:
        'Datos del trabajo: JSON serializable, sin secretos; archivos grandes por referencia a S3.',
      type: 'object',
    },
    createdAt: {
      description: 'Fecha de creación en ISO 8601 UTC.',
      type: 'string',
      format: 'date-time',
      pattern: '^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}:\\d{2}(\\.\\d+)?Z$',
    },
    correlationId: {
      description: 'Opcional: id para seguir el trabajo en los logs.',
      type: 'string',
      minLength: 1,
      maxLength: 128,
    },
  },
} as const

export const crearCapacitacionSchema = z
  .object({
    titulo: z.string().trim().min(1).max(200),
    descripcion: z.string().trim().min(1).max(5000),
    categoria: z.string().trim().min(1).max(120),
    duracionMinutos: z.number().int().min(1).max(2_147_483_647),
    notaMinima: z
      .number()
      .min(0)
      .max(20)
      .refine((value) => Math.round(value * 100) / 100 === value)
      .default(11),
    intentos: z.number().int().min(1).max(2_147_483_647),
  })
  .strict()

export type CrearCapacitacionInput = z.input<typeof crearCapacitacionSchema>
export type CrearCapacitacion = z.output<typeof crearCapacitacionSchema>

export const fichaCapacitacionIaSchema = crearCapacitacionSchema
  .pick({
    titulo: true,
    descripcion: true,
    categoria: true,
    duracionMinutos: true,
  })
  .strict()

export type FichaCapacitacionIa = z.output<typeof fichaCapacitacionIaSchema>

export const gameTemplateSchema = z
  .object({
    id: z
      .string()
      .min(1)
      .max(80)
      .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    name: z.string().trim().min(1).max(120),
    description: z.string().trim().min(1).max(500),
    version: z.string().regex(/^\d+\.\d+\.\d+$/),
    kind: z.enum(['multiple-choice', 'true-false']),
    config: z.record(z.string(), z.unknown()),
  })
  .strict()

export type GameTemplate = z.infer<typeof gameTemplateSchema>

export { z }
export { IdSchema, TextoSchema, ElementoSchema, PuntajeSchema } from './comun.js'
export type { Id, Texto, Elemento, Puntaje } from './comun.js'
export * from './contenido.js'
export * from './paquete-capacitacion-ia.js'
export * from './juegos/index.js'
export { ErrorGeneracionInvalida, generarValidado } from './validar.js'
