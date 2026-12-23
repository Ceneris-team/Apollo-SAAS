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
import { TarjetaSoloTexto } from '../../../admin/capacitaciones/TarjetaSoloTexto'
import { TemplateRegistry } from '../engine/TemplateRegistry'
import type { TemplateProps } from '../engine/TemplateRegistry'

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

function tarjetasVisualesJuego(activity: GameContract) {
  if (activity.templateId === 'document_viewer') return []
  const assets = activity.assets ?? {}
  const espacios = activity.espaciosImagen ?? []
  const tarjetas: {
    id: string
    descripcion: string
    imagenUrl?: string
    soloTexto?: boolean
  }[] = []
  const cubiertos = new Set<string>()

  for (const espacio of espacios) {
    if (Object.hasOwn(assets, espacio.id)) {
      tarjetas.push({
        id: espacio.id,
        descripcion: espacio.descripcion,
        imagenUrl: assets[espacio.id],
      })
      cubiertos.add(espacio.id)
    } else if (espacio.soloTexto) {
      tarjetas.push({
        id: espacio.id,
        descripcion: espacio.descripcion,
        soloTexto: true,
      })
      cubiertos.add(espacio.id)
    }
  }

  for (const [id, url] of Object.entries(assets)) {
    if (!cubiertos.has(id)) {
      tarjetas.push({ id, descripcion: id, imagenUrl: url })
    }
  }

  return tarjetas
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
  const tarjetas = tarjetasVisualesJuego(activity)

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
      {tarjetas.length > 0 && (
        <section
          aria-label="Imágenes de la actividad"
          className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
        >
          {tarjetas.map((tarjeta) => (
            <figure
              key={tarjeta.id}
              className="overflow-hidden rounded-ds-control border border-ds-border bg-ds-surface"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-ds-surface-subtle">
                {tarjeta.imagenUrl ? (
                  <img
                    src={tarjeta.imagenUrl}
                    alt={tarjeta.descripcion}
                    className="size-full object-cover"
                  />
                ) : (
                  <TarjetaSoloTexto descripcion={tarjeta.descripcion} />
                )}
              </div>
              {tarjeta.imagenUrl && tarjeta.descripcion !== tarjeta.id && (
                <figcaption className="px-3 py-2 text-xs text-ds-text-secondary">
                  {tarjeta.descripcion}
                </figcaption>
              )}
            </figure>
          ))}
        </section>
      )}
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
