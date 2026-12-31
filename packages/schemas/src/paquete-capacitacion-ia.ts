import { z } from 'zod'
import { TextoSchema } from './comun.js'
import { IconoJuegoSchema } from './juegos/iconos.js'
import { PreguntaSchema } from './contenido.js'
import { espaciosImagenJuegoSchema } from './juegos/gameContract.schema.js'

const rangoVideo = z
  .object({
    inicioSeg: z.number().finite().nonnegative(),
    finSeg: z.number().finite().positive(),
  })
  .strict()
  .refine((rango) => rango.finSeg > rango.inicioSeg)

const rangoDiapositivas = z
  .object({
    desde: z.number().int().positive(),
    hasta: z.number().int().positive(),
  })
  .strict()
  .refine((rango) => rango.hasta >= rango.desde)

const PreguntaPaqueteIaSchema = PreguntaSchema.and(z.object({ type: z.literal('OPCION_UNICA') }))

export const CapsulaPaqueteIaSchema = z
  .object({
    materialId: z.string().uuid(),
    titulo: TextoSchema.max(120),
    resumen: TextoSchema.max(1000),
    video: rangoVideo.optional(),
    diapositivas: rangoDiapositivas.optional(),
    preguntas: z.array(PreguntaPaqueteIaSchema).min(1).max(10),
  })
  .strict()
  .refine((capsula) => Number(!!capsula.video) + Number(!!capsula.diapositivas) === 1)

export const EscenarioPaqueteIaSchema = z
  .object({
    situacion: TextoSchema.max(2000),
    opciones: z
      .array(
        z
          .object({
            eleccion: TextoSchema.max(500),
            consecuencia: TextoSchema.max(1000),
          })
          .strict(),
      )
      .min(2)
      .max(5),
  })
  .strict()

export const JuegoSugeridoIaSchema = z
  .object({
    titulo: TextoSchema.max(120),
    descripcion: TextoSchema.max(1000),
    espaciosImagen: espaciosImagenJuegoSchema.optional(),
    pasos: z
      .array(
        z
          .object({
            texto: TextoSchema.max(200),
            explicacion: TextoSchema.max(1000),
            icono: IconoJuegoSchema.optional(),
          })
          .strict(),
      )
      .min(3)
      .max(10),
  })
  .strict()

export const PaqueteCapacitacionIaSchema = z
  .object({
    resumen: TextoSchema.max(5000),
    capsulas: z.array(CapsulaPaqueteIaSchema).min(1).max(50),
    escenarios: z.array(EscenarioPaqueteIaSchema).max(20),
    juegos: z.array(JuegoSugeridoIaSchema).max(10),
  })
  .strict()

export type PaqueteCapacitacionIa = z.infer<typeof PaqueteCapacitacionIaSchema>
