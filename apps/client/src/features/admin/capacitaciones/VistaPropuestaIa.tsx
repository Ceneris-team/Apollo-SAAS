import { useMemo, useState, type ReactNode } from 'react'
import {
  aceptacionContenido,
  UMBRAL_ACEPTACION,
  propuestaCursoIaSchema,
  validarJuegoAutor,
  publicEvaluationContent,
  evaluateGame,
  type GameContract,
  type EvaluatedGame,
} from '@apollo/schemas'
import { GameEngine } from '../../player/juegos/components/GameEngine'
import { GameReview } from '../../player/juegos/components/GameReview'
import { RevisionActividad } from './RevisionActividad'

function ProbarJuego({ contenido }: { contenido: GameContract }) {
  const [partida, setPartida] = useState<GameContract>()
  const [resultado, setResultado] = useState<EvaluatedGame>()
  return (
    <div className="space-y-3">
      <button
        className="font-semibold text-ds-accent"
        type="button"
        onClick={() => {
          setResultado(undefined)
          setPartida(partida ? undefined : publicEvaluationContent(contenido))
        }}
      >
        {partida ? 'Cerrar prueba' : 'Probar como participante'}
      </button>
      {partida &&
        (resultado ? (
          <GameReview result={resultado} />
        ) : (
          <GameEngine
            payload={partida}
            onComplete={(respuesta) => setResultado(evaluateGame(contenido, respuesta))}
          />
        ))}
    </div>
  )
}

export function VistaPropuestaIa({ json }: { json: string }) {
  const curso = useMemo(() => {
    try {
      const parsed = propuestaCursoIaSchema.safeParse(JSON.parse(json))
      return parsed.success ? parsed.data : undefined
    } catch {
      return undefined
    }
  }, [json])
  const [votos, setVotos] = useState<Record<string, boolean>>({})
  const bruto = (
    <pre className="max-h-96 overflow-auto whitespace-pre-wrap break-words rounded-ds-control bg-ds-secondary p-4 text-sm">
      {json}
    </pre>
  )
  if (!curso)
    return (
      <>
        <p role="alert">
          La propuesta aún no cumple el formato de Apollo. Al validar, el sistema podrá solicitar
          una corrección.
        </p>
        {bruto}
      </>
    )
  const total = curso.capsulas.reduce((n, c) => n + c.questions.length, 0) + curso.juegos.length
  const revision = aceptacionContenido(
    total,
    Object.keys(votos).length,
    Object.values(votos).filter(Boolean).length,
  )
  const completa = curso.juegos.length > 0 && total > curso.juegos.length
  function revisar(id: string, contenido: ReactNode) {
    return (
      <div key={id} className="space-y-3 rounded-ds-control border border-ds-border p-4">
        {contenido}
        <div role="group" aria-label={'Revisión de ' + id} className="flex flex-wrap gap-2">
          {[true, false].map((v) => (
            <button
              key={String(v)}
              type="button"
              aria-pressed={votos[id] === v}
              className="rounded-ds-control border border-ds-border px-3 py-2 text-sm font-semibold aria-pressed:bg-ds-accent aria-pressed:text-white"
              onClick={() => setVotos((actual) => ({ ...actual, [id]: v }))}
            >
              {v ? 'Aceptar' : 'Rechazar'}
            </button>
          ))}
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-4 break-words">
      <h3 className="text-xl font-semibold">{curso.ficha.titulo}</h3>
      <p>{curso.ficha.descripcion}</p>
      <p className="text-sm text-ds-text-secondary">
        Revisa las preguntas, las soluciones y el significado de cada icono. Cada juego cuenta como
        una actividad. Esta revisión es local y se reinicia al cerrar la vista previa.
      </p>
      {curso.capsulas.map((cap, i) => (
        <div key={i} className="space-y-3">
          <h4 className="font-semibold">
            {i + 1}. {cap.title}
          </h4>
          <p>{cap.summaryText}</p>
          {cap.questions.map((p, k) =>
            revisar('pregunta ' + (i + 1) + '.' + (k + 1), <RevisionActividad actividad={p} />),
          )}
        </div>
      ))}
      {curso.juegos.map((j, i) =>
        revisar(
          'juego ' + (i + 1),
          <>
            <h4 className="font-semibold">{j.titulo}</h4>
            <ProbarJuego contenido={j.contenido} />
            <details>
              <summary className="cursor-pointer">Revisar claves, iconos y explicaciones</summary>
              <RevisionActividad actividad={validarJuegoAutor(j.contenido)} />
            </details>
          </>,
        ),
      )}
      <div role="status" className="rounded-ds-control bg-ds-secondary p-4">
        <strong>
          Revisión manual · {revision.revisadas} de {total} actividades revisadas
        </strong>
        <p>
          {!completa
            ? 'Propuesta incompleta. Se requieren preguntas y un juego.'
            : revision.porcentaje === null
              ? 'Revisa todas las actividades para calcular la aceptación.'
              : revision.aceptadas +
                ' de ' +
                total +
                ' aceptadas (' +
                revision.porcentaje.toLocaleString('es-PE', { maximumFractionDigits: 2 }) +
                ' %). ' +
                (revision.cumple ? 'Alcanza el mínimo de aceptación.' : 'Requiere correcciones.')}
        </p>
        <p className="text-sm">
          Mínimo de aceptación del contenido · {UMBRAL_ACEPTACION} %. Guardar un borrador no publica
          el curso.
        </p>
      </div>
      <details>
        <summary className="cursor-pointer">Ver JSON generado</summary>
        {bruto}
      </details>
    </div>
  )
}
