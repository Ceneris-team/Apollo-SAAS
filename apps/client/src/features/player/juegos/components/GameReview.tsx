import type { EvaluatedGame } from '@apollo/game-templates'

export function GameReview({ result }: { result: EvaluatedGame }) {
  return (
    <section
      aria-labelledby="resultado-juego"
      className="space-y-4 rounded-ds-card border border-ds-border p-4"
    >
      <h2 id="resultado-juego" className="text-lg font-semibold">
        Resultado
      </h2>
      <p role="status">
        {result.passed ? 'Aprobado' : 'No aprobado'} · {result.score} de {result.maxScore} puntos
      </p>
      {result.review.length > 0 && (
        <ul aria-label="Respuestas para revisar" className="space-y-3">
          {result.review.map((failure) => (
            <li key={failure.itemId} className="space-y-2 rounded-ds-control bg-ds-secondary p-3">
              <h3 className="font-medium">{failure.item}</h3>
              <dl className="grid gap-1 text-sm">
                <div>
                  <dt className="inline font-medium">Tu respuesta </dt>
                  <dd className="inline">{failure.userAnswer}</dd>
                </div>
                <div>
                  <dt className="inline font-medium">Respuesta correcta </dt>
                  <dd className="inline">{failure.correctAnswer}</dd>
                </div>
              </dl>
              <p className="text-sm">{failure.explanation}</p>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
