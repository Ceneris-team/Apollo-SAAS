// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import fixtures from '../../../../../../worker/fixtures/plantillas-juego.json'
import { GameEngine } from './GameEngine'
import { GameReview } from './GameReview'
import {
  evaluateGame,
  normalizeEvaluationContent,
  normalizePlayableEvaluationContent,
  publicEvaluationContent,
  validatePublicGameAnswer,
  type GameContract,
} from '@apollo/schemas'

const ordenPublico = {
  ...fixtures.orden,
  data: { steps: fixtures.orden.data.steps.map(({ id, texto }) => ({ id, texto })) },
}
const documento = fixtures.documento

const pdf = vi.hoisted(() => ({
  numPages: 2,
  getPage: vi.fn(async () => ({
    getViewport: () => ({ width: 600, height: 340 }),
    render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
  })),
}))

vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.resolve(pdf), destroy: async () => {} }),
}))

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

test('muestra errores de contrato, versión o contenido sin montar una actividad', () => {
  const onComplete = vi.fn()
  const view = render(<GameEngine payload={null} onComplete={onComplete} />)
  expect(screen.getByRole('alert').textContent).toMatch(/JSON/)

  view.rerender(
    <GameEngine payload={{ ...ordenPublico, version: '2.0' }} onComplete={onComplete} />,
  )
  expect(screen.getByRole('alert').textContent).toMatch(/drag_drop_blocks:2.0/)

  view.rerender(<GameEngine payload={{ ...documento, assets: {} }} onComplete={onComplete} />)
  expect(screen.getByRole('alert').textContent).toMatch(/data\.documentAsset/)
  expect(onComplete).not.toHaveBeenCalled()
})

test.each(['1.0', '1.1'])('DEF-5013: reproduce y completa un escenario %s', async (version) => {
  const contenido =
    version === '1.0'
      ? {
          ...fixtures.escenario,
          version,
          data: {
            ...fixtures.escenario.data,
            opciones: fixtures.escenario.data.opciones.map(({ id, texto }) => ({ id, texto })),
          },
        }
      : fixtures.escenario
  const juego = normalizePlayableEvaluationContent(contenido)
  const onComplete = vi.fn()
  render(<GameEngine payload={publicEvaluationContent(juego)} onComplete={onComplete} />)
  fireEvent.click(
    screen.getByRole('radio', { name: 'Avisar al responsable desde una zona segura' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Confirmar respuesta' }))
  expect(onComplete).toHaveBeenCalledExactlyOnceWith([{ itemId: 'salida', opcionId: 'avisar' }])
  expect(evaluateGame(juego, onComplete.mock.calls[0][0]).passed).toBe(true)
})

test.each(['classify_blocks', 'match_pairs', 'true_false', 'decision_scenario'])(
  'rechaza referencias inexistentes para %s antes de montar el juego',
  (templateId) => {
    const onComplete = vi.fn()
    render(
      <GameEngine
        onComplete={onComplete}
        payload={{
          templateId,
          version: '1.0',
          config: ordenPublico.config,
          data: {
            opciones: [
              { id: 'a', texto: 'A' },
              { id: 'b', texto: 'B' },
            ],
            items: [{ id: 'item', texto: 'Pregunta', opcionesIds: ['a', 'ausente'] }],
          },
        }}
      />,
    )
    expect(screen.getByRole('alert').textContent).toMatch(/opcionesIds/)
    expect(onComplete).not.toHaveBeenCalled()
  },
)

test('rechaza pasos repetidos en el contenido público de ordenar', () => {
  render(
    <GameEngine
      onComplete={vi.fn()}
      payload={{
        ...ordenPublico,
        data: { steps: [ordenPublico.data.steps[0], ...ordenPublico.data.steps.slice(0, 2)] },
      }}
    />,
  )
  expect(screen.getByRole('alert').textContent).toMatch(/steps/)
})

test('bloquea el montaje de emparejar si dos opciones tienen el mismo texto con distinto ID', () => {
  const onComplete = vi.fn()
  render(
    <GameEngine
      payload={{
        templateId: 'match_pairs',
        version: '1.0',
        config: ordenPublico.config,
        data: {
          opciones: [
            { id: 'a', texto: 'Casco' },
            { id: 'b', texto: ' CASCO ' },
          ],
          items: [
            { id: 'i1', texto: 'Cabeza', opcionesIds: ['a', 'b'] },
            { id: 'i2', texto: 'Manos', opcionesIds: ['a', 'b'] },
          ],
        },
      }}
      onComplete={onComplete}
    />,
  )
  expect(screen.getByRole('alert').textContent).toContain('data.opciones.1.texto')
  expect(onComplete).not.toHaveBeenCalled()
})

test.each(['classify_blocks', 'match_pairs', 'true_false', 'decision_scenario'])(
  'valida las respuestas públicas de %s',
  (templateId) => {
    const actividad: GameContract = {
      templateId,
      version: '1.0',
      config: ordenPublico.config,
      data: {
        opciones: [
          { id: 'a', texto: 'A' },
          { id: 'b', texto: 'B' },
        ],
        items: [
          { id: 'item', texto: 'Pregunta', opcionesIds: ['a', 'b'] },
          { id: 'item2', texto: 'Otra pregunta', opcionesIds: ['a', 'b'] },
        ],
      },
    }
    expect(
      validatePublicGameAnswer(actividad, [
        { itemId: 'item', opcionId: 'a' },
        { itemId: 'item2', opcionId: 'b' },
      ]).success,
    ).toBe(true)
    expect(
      validatePublicGameAnswer(actividad, [
        { itemId: 'item', opcionId: 'ausente' },
        { itemId: 'item2', opcionId: 'b' },
      ]).success,
    ).toBe(false)
    expect(
      validatePublicGameAnswer(actividad, [
        { itemId: 'otro', opcionId: 'a' },
        { itemId: 'item2', opcionId: 'b' },
      ]).success,
    ).toBe(false)
  },
)
test('valida orden y última página antes de enviar', () => {
  expect(validatePublicGameAnswer(ordenPublico, ['apagar', 'bloquear', 'verificar']).success).toBe(
    true,
  )
  expect(validatePublicGameAnswer(ordenPublico, ['apagar', 'bloquear', 'ausente']).success).toBe(
    false,
  )
  expect(validatePublicGameAnswer(documento, { lastPage: 2 }).success).toBe(true)
  expect(validatePublicGameAnswer(documento, { lastPage: 1 }).success).toBe(false)
})

test('permite mover un bloque y envía solo el orden elegido una vez', () => {
  const onComplete = vi.fn()
  render(<GameEngine payload={ordenPublico} onComplete={onComplete} />)
  fireEvent.click(
    screen.getByRole('button', { name: 'Verificar que el equipo esté desenergizado' }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Posición 3' }))
  const verify = screen.getByRole('button', { name: 'Verificar orden' })
  fireEvent.click(verify)
  fireEvent.click(verify)

  expect(onComplete).toHaveBeenCalledExactlyOnceWith(['apagar', 'bloquear', 'verificar'])
})

test('envía la finalización después de renderizar la última página del PDF', async () => {
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  )
  const onComplete = vi.fn()
  render(<GameEngine payload={documento} onComplete={onComplete} />)

  await screen.findByRole('img', { name: 'Página 1 del PDF' })
  expect(onComplete).not.toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Siguiente' }))
  await screen.findByRole('img', { name: 'Página 2 del PDF' })
  await waitFor(() => expect(onComplete).toHaveBeenCalledExactlyOnceWith({ lastPage: 2 }))
})

test.each([
  ['true_false', 'La salida debe estar libre.', 'Verdadero', 'Falso'],
  ['decision_scenario', 'Hay materiales en la salida. ¿Qué haces?', 'Avisar', 'Ignorar'],
])('completa %s con teclado', async (templateId, enunciado, primera, segunda) => {
  const user = userEvent.setup()
  const onComplete = vi.fn()
  render(
    <GameEngine
      onComplete={onComplete}
      payload={{
        templateId,
        version: '1.0',
        config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
        data: {
          opciones: [
            { id: 'a', texto: primera },
            { id: 'b', texto: segunda },
          ],
          items: [{ id: 'paso', texto: enunciado, opcionesIds: ['a', 'b'] }],
        },
      }}
    />,
  )

  const confirmar = screen.getByRole<HTMLButtonElement>('button', { name: 'Confirmar respuesta' })
  expect(confirmar.disabled).toBe(true)
  await user.tab()
  await user.keyboard('[ArrowRight]')
  expect(screen.getByRole<HTMLInputElement>('radio', { name: segunda }).checked).toBe(true)
  expect(onComplete).not.toHaveBeenCalled()
  await user.tab()
  expect(document.activeElement).toBe(confirmar)
  await user.keyboard('[Enter]')
  expect(onComplete).toHaveBeenCalledExactlyOnceWith([{ itemId: 'paso', opcionId: 'b' }])
})

test.each([
  ['correcta', 'a', 'Se evita la exposición.'],
  ['incorrecta', 'b', 'Aumenta el riesgo.'],
])(
  'DEF-219: en %s no revela la consecuencia hasta confirmar, incluyendo al cambiar de opción',
  async (_resultado, opcionId, consecuencia) => {
    const contenido: GameContract = {
      templateId: 'decision_scenario',
      version: '1.1',
      config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
      data: {
        opciones: [
          { id: 'a', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
          { id: 'b', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
        ],
        items: [
          {
            id: 'situacion',
            texto: 'Hay un peligro activo.',
            opcionesIds: ['a', 'b'],
            correctaId: 'a',
            explanation: 'Se detiene la tarea.',
          },
        ],
      },
    }
    function EscenarioConfirmado() {
      const [resultado, setResultado] = useState<ReturnType<typeof evaluateGame> | null>(null)
      return resultado ? (
        <GameReview result={resultado} />
      ) : (
        <GameEngine
          payload={publicEvaluationContent(contenido)}
          onComplete={(respuesta) => setResultado(evaluateGame(contenido, respuesta))}
        />
      )
    }

    expect(JSON.stringify(publicEvaluationContent(contenido))).not.toContain('consecuencia')
    render(<EscenarioConfirmado />)
    fireEvent.click(screen.getByRole('radio', { name: 'Detener' }))
    expect(screen.queryByText('Consecuencia:')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: 'Continuar' }))
    expect(screen.queryByText('Consecuencia:')).toBeNull()
    fireEvent.click(screen.getByRole('radio', { name: opcionId === 'a' ? 'Detener' : 'Continuar' }))
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar respuesta' }))
    expect(await screen.findByText(consecuencia)).toBeTruthy()
    expect(screen.getByRole('list', { name: 'Consecuencias de las decisiones' })).toBeTruthy()
  },
)

test('muestra solo los errores devueltos con su respuesta y explicación', () => {
  const privado = normalizeEvaluationContent({
    type: 'ordenar',
    version: 1,
    content: {
      steps: [
        { id: 'a', text: 'Cortar', explanation: 'Evita descargas' },
        { id: 'b', text: 'Bloquear', explanation: 'Evita reconexiones' },
        { id: 'c', text: 'Verificar', explanation: 'Confirma el corte' },
      ],
    },
  })
  render(<GameReview result={evaluateGame(privado, ['a', 'c', 'b'])} />)
  expect(screen.getAllByRole('listitem')).toHaveLength(2)
  expect(screen.queryByText('Evita descargas')).toBeNull()
  expect(screen.getByText('Evita reconexiones')).toBeTruthy()
  expect(screen.getAllByText('Respuesta correcta')).toHaveLength(2)
})

test('DEF-203: muestra las fotos asignadas en assets y tarjetas solo texto en el juego público', async () => {
  const descripcion = 'Revisa que el área se mantenga señalizada. '.repeat(8).slice(0, 300)
  const privado = normalizeEvaluationContent({
    ...fixtures.orden,
    espaciosImagen: [
      { id: 'foto-tablero', descripcion: 'Tablero eléctrico con candado' },
      { id: 'foto-aviso', descripcion, soloTexto: true },
    ],
    assets: { 'foto-tablero': '/api/imagenes-banco/11111111-1111-4111-8111-111111111111' },
  })
  const publico = publicEvaluationContent(privado)
  expect(publico.assets).toEqual({
    'foto-tablero': '/api/imagenes-banco/11111111-1111-4111-8111-111111111111',
  })

  render(<GameEngine payload={publico} onComplete={vi.fn()} />)
  const img = await screen.findByRole('img', { name: 'Tablero eléctrico con candado' })
  expect(img.getAttribute('src')).toBe('/api/imagenes-banco/11111111-1111-4111-8111-111111111111')
  expect(img.parentElement?.classList.contains('aspect-[4/3]')).toBe(true)
  const tarjeta = screen.getByRole('region', { name: 'Tarjeta solo texto' })
  const texto = tarjeta.querySelector('p')!
  expect(texto.textContent).toBe(descripcion)
  expect(texto.className).not.toContain('line-clamp')
  expect(tarjeta.classList.contains('size-full')).toBe(false)
  expect(tarjeta.parentElement?.className).not.toContain('overflow-hidden')
  expect(tarjeta.parentElement?.className).not.toContain('aspect-')
})
