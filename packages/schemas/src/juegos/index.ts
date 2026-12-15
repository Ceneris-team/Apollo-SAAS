import { z } from 'zod'
import { ClasificacionObjeto, validarClasificacion } from './clasificacion.js'
import { EmparejarObjeto, validarEmparejar } from './emparejar.js'
import { EscenarioObjeto, validarEscenario } from './escenario.js'
import { OrdenObjeto, validarOrden } from './orden.js'
import { VerdaderoFalsoObjeto, validarVerdaderoFalso } from './verdadero-falso.js'

export { ClasificacionSchema } from './clasificacion.js'
export { OrdenSchema } from './orden.js'
export { EmparejarSchema } from './emparejar.js'
export { VerdaderoFalsoSchema } from './verdadero-falso.js'
export {
  EscenarioSchema,
  erroresEscenario,
  ESCENARIO_JSON_SCHEMA,
  ESCENARIO_MAX_NODOS,
  ESCENARIO_MAX_OPCIONES,
  ESCENARIO_MAX_PASOS,
  ESCENARIO_MIN_OPCIONES,
  LIMITES_ESCENARIO,
} from './escenario.js'
export type { ErrorEscenario, Escenario, NodoEscenario, OpcionEscenario } from './escenario.js'
export * from './gameContract.schema.js'
export * from './evaluation.js'
export * from './selectionGame.js'
export * from './iconos.js'
export * from './score.js'

// Zod 3 requiere objetos sin efectos para construir la unión discriminada.
export const JuegoSchema = z
  .discriminatedUnion('tipo', [
    ClasificacionObjeto,
    OrdenObjeto,
    EmparejarObjeto,
    VerdaderoFalsoObjeto,
    EscenarioObjeto,
  ])
  .superRefine((juego, ctx) => {
    switch (juego.tipo) {
      case 'clasificacion':
        return validarClasificacion(juego, ctx)
      case 'orden':
        return validarOrden(juego, ctx)
      case 'emparejar':
        return validarEmparejar(juego, ctx)
      case 'verdadero_falso':
        return validarVerdaderoFalso(juego, ctx)
      case 'escenario':
        return validarEscenario(juego, ctx)
    }
  })

export type Juego = z.infer<typeof JuegoSchema>
