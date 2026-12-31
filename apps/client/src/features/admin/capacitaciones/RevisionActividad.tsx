import type { validarJuegoAutor, Pregunta } from '@apollo/schemas'
import { EtiquetaJuego } from '../../player/juegos/components/EtiquetaJuego'

const nombresJuego = {
  drag_drop_blocks: 'Orden de pasos',
  classify_blocks: 'Clasificación',
  match_pairs: 'Emparejamiento',
  true_false: 'Verdadero o falso',
  decision_scenario: 'Escenario de decisión',
}

type Actividad = Pregunta | ReturnType<typeof validarJuegoAutor>

export function RevisionActividad({ actividad }: { actividad: Actividad }) {
  if ('questionText' in actividad) {
    const tipo =
      actividad.type === 'OPCION_MULTIPLE'
        ? 'Selección múltiple'
        : actividad.type === 'VERDADERO_FALSO'
          ? 'Verdadero o falso'
          : 'Opción única'
    return (
      <div className="revision-actividad space-y-2">
        <small className="font-semibold text-ds-accent">{tipo}</small>
        <h3 className="font-semibold">{actividad.questionText}</h3>
        {actividad.options.map((o, i) => (
          <Alternativa
            key={o.id}
            clave={actividad.correctOptionIds.includes(o.id)}
            texto={String.fromCharCode(65 + i) + '. ' + o.text}
          />
        ))}
        {actividad.explanation && (
          <p className="text-sm text-ds-text-secondary">{actividad.explanation}</p>
        )}
      </div>
    )
  }
  if (actividad.templateId === 'document_viewer') return <p>Revisa el documento adjunto.</p>
  return (
    <div className="revision-actividad space-y-3">
      <small className="font-semibold text-ds-accent">{nombresJuego[actividad.templateId]}</small>
      {actividad.templateId === 'drag_drop_blocks' ? (
        <ol className="space-y-2">
          {actividad.data.steps.map((paso, i) => (
            <li key={paso.id} className="rounded-ds-control border border-ds-border p-3">
              <EtiquetaJuego texto={String(i + 1) + '. ' + paso.texto} icono={paso.icono} />
              <p className="text-sm text-ds-text-secondary">{paso.explanation}</p>
            </li>
          ))}
        </ol>
      ) : (
        actividad.data.items.map((item, i) => (
          <div key={item.id} className="space-y-2">
            <h3 className="font-semibold">
              <EtiquetaJuego texto={String(i + 1) + '. ' + item.texto} icono={item.icono} />
            </h3>
            {actividad.data.opciones
              .filter((o) => item.opcionesIds.includes(o.id))
              .map((o) => (
                <Alternativa
                  key={o.id}
                  clave={item.correctaId === o.id}
                  texto={o.texto}
                  icono={o.icono}
                  consecuencia={o.consecuencia}
                />
              ))}
            <p className="text-sm text-ds-text-secondary">{item.explanation}</p>
          </div>
        ))
      )}
    </div>
  )
}

function Alternativa({
  texto,
  clave,
  icono,
  consecuencia,
}: {
  texto: string
  clave: boolean
  icono?: React.ComponentProps<typeof EtiquetaJuego>['icono']
  consecuencia?: string
}) {
  return (
    <div
      className={
        'alternativa rounded-ds-control border p-3 ' +
        (clave ? 'key border-ds-accent bg-ds-accent-subtle' : 'border-ds-border')
      }
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <EtiquetaJuego texto={texto} icono={icono} />
        {clave && <strong className="text-xs text-ds-accent">Clave propuesta</strong>}
      </div>
      {consecuencia && <p className="mt-1 text-sm text-ds-text-secondary">{consecuencia}</p>}
    </div>
  )
}
