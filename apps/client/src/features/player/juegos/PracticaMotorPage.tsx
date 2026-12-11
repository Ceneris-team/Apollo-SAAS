import { evaluateGame, normalizeEvaluationContent, publicEvaluationContent } from '@apollo/schemas'
import type { EvaluatedGame } from '@apollo/schemas'
import { useState } from 'react'
import fixtures from '../../../../../worker/fixtures/plantillas-juego.json'
import { GameEngine } from './components/GameEngine'
import { GameReview } from './components/GameReview'
import guideUrl from './guia-bloqueo.pdf?url&no-inline'

const examples = {
  orden: normalizeEvaluationContent({
    ...fixtures.orden,
    data: {
      steps: [...fixtures.orden.data.pasos]
        .sort((a, b) => a.posicion - b.posicion)
        .map(({ id, texto }, index) => ({
          id,
          texto,
          icono: ['power', 'lock', 'zap-off'][index],
          explanation: [
            'Primero detén el equipo para evitar que siga operando.',
            'El bloqueo impide que otra persona reactive la energía.',
            'Al final, verifica que el equipo quedó desenergizado.',
          ][index],
        })),
    },
  }),
  documento: normalizeEvaluationContent({
    ...fixtures.documento,
    assets: { guia: guideUrl },
    data: { ...fixtures.documento.data, pages: 2 },
  }),
  parejas: normalizeEvaluationContent({
    templateId: 'match_pairs',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 2, requireCompletion: true },
    data: {
      opciones: [
        { id: 'casco', texto: 'Casco de seguridad', icono: 'hard-hat' },
        { id: 'gafas', texto: 'Gafas de seguridad', icono: 'glasses' },
      ],
      items: [
        {
          id: 'cabeza',
          texto: 'Protección de la cabeza',
          opcionesIds: ['casco', 'gafas'],
          correctaId: 'casco',
          explanation: 'El casco protege la cabeza.',
        },
        {
          id: 'ocular',
          texto: 'Protección ocular',
          opcionesIds: ['casco', 'gafas'],
          correctaId: 'gafas',
          explanation: 'Las gafas protegen los ojos.',
        },
      ],
    },
  }),
}

export default function PracticaMotorPage() {
  const [example, setExample] = useState<keyof typeof examples>('orden')
  const [result, setResult] = useState<EvaluatedGame | null>(null)
  const [payload, setPayload] = useState(() => publicEvaluationContent(examples.orden))

  return (
    <main className="ds-app mx-auto grid min-h-screen max-w-4xl content-start gap-6 p-5">
      <h1 className="text-2xl font-semibold">Motor de plantillas</h1>
      <label className="grid max-w-sm gap-2">
        <span>JSON de prueba</span>
        <select
          value={example}
          className="rounded-md border border-ds-border px-3 py-2"
          onChange={(event) => {
            const selected = event.target.value as keyof typeof examples
            setExample(selected)
            setPayload(publicEvaluationContent(examples[selected]))
            setResult(null)
          }}
        >
          <option value="orden">Ordenar bloques</option>
          <option value="documento">Visor de PDF</option>
          <option value="parejas">Emparejar con íconos</option>
        </select>
      </label>
      <GameEngine
        payload={payload}
        onComplete={(answer) => setResult(evaluateGame(examples[example], answer))}
      />
      {result && (
        <section
          className="space-y-2 rounded-md border border-ds-border p-4"
          aria-label="Resultado"
        >
          <GameReview result={result} />
          <details>
            <summary>Ver resultado JSON</summary>
            <pre className="overflow-auto text-sm">{JSON.stringify(result, null, 2)}</pre>
          </details>
        </section>
      )}
    </main>
  )
}
