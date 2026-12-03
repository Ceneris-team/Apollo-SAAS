import {
  ErrorGeneracionInvalida,
  IdSchema,
  JuegoSchema,
  TextoSchema,
  generarValidado,
  z,
  type Juego,
} from '@apollo/schemas'
import type { JobHandler } from '../index.js'

export const GENERAR_EXAMEN = 'GENERAR_EXAMEN'

const bloqueSchema = z
  .object({
    id: IdSchema,
    tipo: z.enum(['clasificacion', 'orden', 'emparejar', 'verdadero_falso', 'escenario']),
  })
  .strict()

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

export type ResultadoExamen =
  | { estado: 'COMPLETO'; titulo: string; bloques: { id: string; juego: Juego }[] }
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
    const bloques: { id: string; juego: Juego }[] = []

    for (const bloque of plan.bloques) {
      const esquema = JuegoSchema.refine((juego) => juego.tipo === bloque.tipo, {
        path: ['tipo'],
        message: `El bloque requiere un juego de tipo ${bloque.tipo}.`,
      })

      try {
        const juego = await generarValidado(esquema, (correcciones) =>
          generarBloque(bloque, correcciones),
        )
        bloques.push({ id: bloque.id, juego })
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
