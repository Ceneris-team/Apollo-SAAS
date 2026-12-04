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
export * from './juegos/index.js'
export { ErrorGeneracionInvalida, generarValidado } from './validar.js'
