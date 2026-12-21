import { z } from 'zod'
import { ElementoSchema } from '../comun.js'

export const iconosJuego = [
  'hard-hat',
  'headphones',
  'glasses',
  'eye',
  'hand',
  'ear',
  'shield-check',
  'lock',
  'power',
  'zap',
  'zap-off',
  'triangle-alert',
  'circle-check',
  'circle-x',
  'file-text',
  'wrench',
] as const

export const IconoJuegoSchema = z.enum(iconosJuego)
export const ElementoJuegoSchema = ElementoSchema.extend({
  icono: IconoJuegoSchema.optional(),
  consecuencia: z.string().trim().max(1000).optional(),
})
export type IconoJuego = z.infer<typeof IconoJuegoSchema>
export type ElementoJuego = z.infer<typeof ElementoJuegoSchema>
