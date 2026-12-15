import { gameContractSchema, gameTemplateKey, getPublicGameSchema } from '@apollo/schemas'
import type { GameContract } from '@apollo/schemas'
import { Suspense, useRef } from 'react'
import type { ComponentType } from 'react'
import { CargaContenido } from '../../../../shared/components/ui/Carga'
import { TemplateRegistry } from '../engine/TemplateRegistry'
import type { TemplateProps } from '../engine/TemplateRegistry'

interface GameEngineProps {
  payload: unknown
  onComplete: (answer: unknown) => void
  permitirRetroceder?: boolean
  borrador?: unknown
  alCambiarBorrador?: (estado: unknown) => void
}

export function GameEngine({
  payload,
  onComplete,
  permitirRetroceder,
  borrador,
  alCambiarBorrador,
}: GameEngineProps) {
  const envelope = gameContractSchema.safeParse(payload)
  if (!envelope.success) return <p role="alert">El JSON de la actividad no es válido.</p>

  const key = gameTemplateKey(envelope.data)
  const schema = getPublicGameSchema(envelope.data)
  if (!schema || !Object.hasOwn(TemplateRegistry, key)) {
    return <p role="alert">La plantilla o versión {key} no está disponible.</p>
  }

  const activity = schema.safeParse(envelope.data)
  if (!activity.success) {
    return (
      <p role="alert">
        El contenido de {key} no es válido. Revisa {activity.error.issues[0].path.join('.')}.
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
  return (
    <Template
      data={activity.data}
      assets={activity.assets}
      config={activity.config}
      permitirRetroceder={permitirRetroceder}
      borrador={borrador}
      alCambiarBorrador={alCambiarBorrador}
      onSubmit={(answer) => {
        if (submitted.current) return
        submitted.current = true
        onComplete(answer)
      }}
    />
  )
}
