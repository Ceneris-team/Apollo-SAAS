import {
  gameContractSchema,
  formatearErrorZod,
  gameTemplateKey,
  getPublicGameSchema,
  validatePublicGameAnswer,
} from '@apollo/schemas'
import type { GameContract } from '@apollo/schemas'
import { Suspense, useRef, useState } from 'react'
import type { ComponentType } from 'react'
import { CargaContenido } from '../../../../shared/components/ui/Carga'
import { TemplateRegistry } from '../engine/TemplateRegistry'
import type { TemplateProps } from '../engine/TemplateRegistry'
import { TarjetasVisualesJuego } from './TarjetasVisualesJuego'

interface GameEngineProps {
  payload: unknown
  onComplete: (answer: unknown) => void
  permitirRetroceder?: boolean
  borrador?: unknown
  alCambiarBorrador?: (estado: unknown) => void
  mostrarDetalleError?: boolean
}

export function GameEngine({
  payload,
  onComplete,
  permitirRetroceder,
  borrador,
  alCambiarBorrador,
  mostrarDetalleError = true,
}: GameEngineProps) {
  const mensaje =
    'No se pudo abrir este juego. Informa a tu administrador o supervisor. Tu progreso anterior se conserva.'
  const envelope = gameContractSchema.safeParse(payload)
  if (!envelope.success)
    return (
      <p role="alert">
        {mensaje}{' '}
        {mostrarDetalleError &&
          `El JSON de la actividad no es válido. ${formatearErrorZod(envelope.error)}`}
      </p>
    )

  const key = gameTemplateKey(envelope.data)
  const schema = getPublicGameSchema(envelope.data)
  if (!schema || !Object.hasOwn(TemplateRegistry, key)) {
    return (
      <p role="alert">
        {mensaje} {mostrarDetalleError && `La plantilla o versión ${key} no está disponible.`}
      </p>
    )
  }

  const activity = schema.safeParse(envelope.data)
  if (!activity.success) {
    return (
      <p role="alert">
        {mensaje}{' '}
        {mostrarDetalleError &&
          `El contenido de ${key} no es válido. ${formatearErrorZod(activity.error)}`}
      </p>
    )
  }

  return (
    <Suspense fallback={<CargaContenido mensaje="Cargando actividad…" />}>
      <GameSession
        key={JSON.stringify(activity.data)}
        activity={activity.data}
        Template={TemplateRegistry[key]}
        onComplete={onComplete}
        permitirRetroceder={permitirRetroceder}
        borrador={borrador}
        alCambiarBorrador={alCambiarBorrador}
      />
    </Suspense>
  )
}

function GameSession({
  activity,
  Template,
  onComplete,
  permitirRetroceder,
  borrador,
  alCambiarBorrador,
}: {
  activity: GameContract
  Template: ComponentType<TemplateProps>
  onComplete: GameEngineProps['onComplete']
  permitirRetroceder?: boolean
  borrador?: unknown
  alCambiarBorrador?: (estado: unknown) => void
}) {
  const submitted = useRef(false)
  const [error, setError] = useState('')
  const [reinicio, setReinicio] = useState(0)

  return (
    <>
      {error && (
        <div className="flex flex-wrap items-center gap-2">
          <p role="alert" className="text-sm text-ds-danger">
            {error}
          </p>
          <button
            type="button"
            className="curso-boton"
            onClick={() => {
              setError('')
              setReinicio((actual) => actual + 1)
              alCambiarBorrador?.(undefined)
            }}
          >
            Reiniciar actividad
          </button>
        </div>
      )}
      <TarjetasVisualesJuego activity={activity} />
      <Template
        key={reinicio}
        version={activity.version}
        data={activity.data}
        assets={activity.assets}
        config={activity.config}
        permitirRetroceder={permitirRetroceder}
        borrador={reinicio ? undefined : borrador}
        alCambiarBorrador={alCambiarBorrador}
        onSubmit={(answer) => {
          if (submitted.current) return
          const resultado = validatePublicGameAnswer(activity, answer)
          if (!resultado.success) {
            setError(formatearErrorZod(resultado.error))
            return
          }
          setError('')
          submitted.current = true
          onComplete(resultado.data)
        }}
      />
    </>
  )
}
