import type { EvaluatedGame } from '@apollo/game-templates'

export function GameReview({
  result,
  pasos,
}: {
  result: EvaluatedGame
  pasos?: { id: string; texto: string }[]
}) {
  const textos = pasos && new Map(pasos.map(({ id, texto }) => [id, texto]))
  const fallos = new Set(result.review.map(({ itemId }) => itemId))
  return (
    <section
      aria-labelledby="resultado-juego"
      className="space-y-4 rounded-ds-card border border-ds-border p-4"
    >
      <h2 id="resultado-juego" className="text-lg font-semibold">
        Resultado
      </h2>
      <p role="status" className="curso-feedback" data-correcta={result.passed}>
        {result.passed ? 'Aprobado' : 'No aprobado'} · {result.score} de {result.maxScore} puntos
      </p>
      {Array.isArray(result.answers) && (
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="rounded-ds-control border border-ds-border p-3">
            <strong className="block text-xl tabular-nums">
              {Math.max(0, result.answers.length - fallos.size)}
            </strong>
            <span className="text-sm text-ds-text-secondary">Aciertos</span>
          </div>
          <div className="rounded-ds-control border border-ds-border p-3">
            <strong className="block text-xl tabular-nums">{fallos.size}</strong>
            <span className="text-sm text-ds-text-secondary">Errores</span>
          </div>
        </div>
      )}
      {textos &&
        Array.isArray(result.answers) &&
        result.answers.every((id) => typeof id === 'string') && (
          <ol aria-label="Posiciones verificadas" className="grid gap-2">
            {result.answers.map((id, i) => (
              <li key={id} className="curso-feedback" data-correcta={!fallos.has(id)}>
                <strong>Posición {i + 1}</strong> · {textos.get(id)} ·{' '}
                {fallos.has(id) ? 'Incorrecta' : 'Correcta'}
              </li>
            ))}
          </ol>
        )}
      {result.review.length > 0 && (
        <ul aria-label="Respuestas para revisar" className="space-y-3">
          {result.review.map((failure) => (
            <li key={failure.itemId} className="curso-feedback space-y-2" data-correcta="false">
              <h3 className="font-medium">{failure.item}</h3>
              <dl className="grid gap-1 text-sm">
                <div>
                  <dt className="inline font-medium">Tu respuesta </dt>
                  <dd className="curso-respuesta-incorrecta inline">{failure.userAnswer}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Respuesta correcta </dt>
                  <dd className="curso-respuesta-correcta inline">{failure.correctAnswer}</dd>
                </div>
              </dl>
              {!result.consequences && <p className="text-sm">{failure.explanation}</p>}
            </li>
          ))}
        </ul>
      )}
      {result.consequences && result.consequences.length > 0 && (
        <ol aria-label="Consecuencias de las decisiones" className="grid gap-3">
          {result.consequences.map(({ itemId, item, userAnswer, consequence }) => (
            <li key={itemId} className="curso-feedback space-y-1">
              <h3 className="font-medium">{item}</h3>
              <p className="text-sm">Tu respuesta: {userAnswer}</p>
              <p className="text-sm">
                <strong>Consecuencia:</strong> {consequence}
              </p>
            </li>
          ))}
        </ol>
      )}
    </section>
  )
}
