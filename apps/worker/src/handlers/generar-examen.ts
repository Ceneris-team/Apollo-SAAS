import {
  ErrorGeneracionInvalida,
  IdSchema,
  JuegoSchema,
  TextoSchema,
  gameTemplateKey,
  gameTemplateReferenceSchema,
  generarValidado,
  getGameContractSchema,
  validarJuegoAutor,
  z,
  type GameContract,
  type Juego,
} from '@apollo/schemas'
import type { JobHandler } from '../index.js'

export const GENERAR_EXAMEN = 'GENERAR_EXAMEN'

const bloqueJuegoSchema = z
  .object({
    id: IdSchema,
    tipo: z.enum(['clasificacion', 'orden', 'emparejar', 'verdadero_falso', 'escenario']),
  })
  .strict()

const bloquePlantillaSchema = gameTemplateReferenceSchema
  .extend({
    id: IdSchema,
    revisionContent: z.literal(true).optional(),
  })
  .strict()
const bloqueSchema = z.union([bloqueJuegoSchema, bloquePlantillaSchema])

const planSchema = z
  .object({ titulo: TextoSchema.max(200), bloques: z.array(bloqueSchema).nonempty() })
  .strict()
  .superRefine(({ bloques }, ctx) => {
    const ids = new Set<string>()
    for (const [indice, { id }] of bloques.entries()) {
      if (ids.has(id)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['bloques', indice, 'id'],
          message: 'ID de bloque repetido.',
        })
      }
      ids.add(id)
    }
  })

export type BloqueExamen = z.infer<typeof bloqueSchema>
type BloqueGenerado = { id: string } & ({ juego: Juego } | { plantilla: GameContract })

export type ResultadoExamen =
  | { estado: 'COMPLETO'; titulo: string; bloques: BloqueGenerado[] }
  | { estado: 'FALLIDO'; bloqueId: string; detalle: string; intentos: number }

interface Dependencias {
  generarBloque: (bloque: BloqueExamen, correcciones?: string) => Promise<string>
  guardarResultado: (jobId: string, resultado: ResultadoExamen) => Promise<void>
}

export function crearHandlerGenerarExamen({
  generarBloque,
  guardarResultado,
}: Dependencias): JobHandler {
  return async (job) => {
    const plan = planSchema.parse(job.payload)
    const bloques: BloqueGenerado[] = []

    for (const bloque of plan.bloques) {
      try {
        if ('tipo' in bloque) {
          const esquema = JuegoSchema.refine((juego) => juego.tipo === bloque.tipo, {
            path: ['tipo'],
            message: `El bloque requiere un juego de tipo ${bloque.tipo}.`,
          })
          const juego = await generarValidado(esquema, (correcciones) =>
            generarBloque(bloque, correcciones),
          )
          bloques.push({ id: bloque.id, juego })
        } else {
          const esquema = getGameContractSchema(bloque)
          if (!esquema) {
            await guardarResultado(job.jobId, {
              estado: 'FALLIDO',
              bloqueId: bloque.id,
              detalle: `La plantilla o versión ${gameTemplateKey(bloque)} no está disponible.`,
              intentos: 0,
            })
            return
          }
          const contratoAutor = esquema.superRefine((contenido, ctx) => {
            try {
              validarJuegoAutor(contenido)
            } catch (error) {
              if (!(error instanceof z.ZodError)) throw error
              for (const issue of error.issues) ctx.addIssue(issue)
            }
          })
          const plantilla = await generarValidado(contratoAutor, (correcciones) =>
            generarBloque(bloque, correcciones),
          )
          bloques.push({ id: bloque.id, plantilla })
        }
      } catch (error) {
        if (!(error instanceof ErrorGeneracionInvalida)) throw error
        await guardarResultado(job.jobId, {
          estado: 'FALLIDO',
          bloqueId: bloque.id,
          detalle: error.detalle,
          intentos: error.intentos,
        })
        return
      }
    }

    await guardarResultado(job.jobId, { estado: 'COMPLETO', titulo: plan.titulo, bloques })
  }
}
