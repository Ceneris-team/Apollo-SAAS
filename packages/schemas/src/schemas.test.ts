import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { Ajv2020 } from 'ajv/dist/2020.js'
import test from 'node:test'
import {
  crearCapacitacionSchema,
  evaluateGame,
  jobMessageJsonSchema,
  jobMessageSchema,
  normalizeEvaluationContent,
  normalizePlayableEvaluationContent,
  validarJuegoAutor,
  orderGame,
  ordenarContentSchema,
  OrdenSchema,
  formatearErrorZod,
  generarValidado,
  publicEvaluationContent,
  seleccionSchema,
} from './index.js'

test('HU-27: decisión exige 2-4 opciones y consecuencias para cada opción', () => {
  const base = {
    templateId: 'decision_scenario',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones: [
        { id: 'detener', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
        { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
      ],
      items: [
        {
          id: 'situacion',
          texto: 'Hay un peligro activo.',
          opcionesIds: ['detener', 'continuar'],
          correctaId: 'detener',
          explanation: 'Primero se controla el peligro.',
        },
      ],
    },
  }
  assert.equal(seleccionSchema.safeParse(base).success, true)
  assert.equal(
    seleccionSchema.safeParse({
      ...base,
      data: { ...base.data, opciones: [base.data.opciones[0]] },
    }).success,
    false,
  )
  assert.equal(
    seleccionSchema.safeParse({
      ...base,
      data: {
        ...base.data,
        opciones: base.data.opciones.map((opcion) =>
          opcion.id === 'continuar' ? { ...opcion, consecuencia: undefined } : opcion,
        ),
      },
    }).success,
    false,
  )
})

test('los juegos de selección solo envían opciones públicas y corrigen contra los IDs privados', () => {
  for (const templateId of ['classify_blocks', 'match_pairs', 'true_false', 'decision_scenario']) {
    const contenido = normalizeEvaluationContent({
      templateId,
      version: '1.0',
      config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
      data: {
        opciones: [
          {
            id: 'x',
            texto: 'Correcta',
            icono: 'hard-hat',
            ...(templateId === 'decision_scenario'
              ? { consecuencia: 'Se aplica la medida correcta.' }
              : {}),
          },
          {
            id: 'y',
            texto: 'Incorrecta',
            ...(templateId === 'decision_scenario'
              ? { consecuencia: 'La situación aumenta el riesgo.' }
              : {}),
          },
        ],
        items: [
          {
            id: 'a',
            texto: 'Texto del ejercicio',
            icono: 'shield-check',
            opcionesIds: ['x', 'y'],
            correctaId: 'x',
            explanation:
              templateId === 'decision_scenario'
                ? 'La situación aumenta el riesgo.'
                : 'Motivo de la respuesta',
          },
          {
            id: 'b',
            texto: 'Otro ejercicio',
            opcionesIds: ['x', 'y'],
            correctaId: 'y',
            explanation: 'Otro motivo',
          },
        ],
      },
    })
    const publico = publicEvaluationContent(contenido)
    assert.match(JSON.stringify(publico), /"icono":"hard-hat"/)
    assert.match(JSON.stringify(publico), /"icono":"shield-check"/)
    assert.equal(JSON.stringify(publico).includes('correctaId'), false)
    assert.equal(JSON.stringify(publico).includes('Motivo de la respuesta'), false)
    if (templateId === 'decision_scenario')
      assert.equal(JSON.stringify(publico).includes('consecuencia'), false)
    assert.equal(
      evaluateGame(contenido, [
        { itemId: 'a', opcionId: 'x' },
        { itemId: 'b', opcionId: 'y' },
      ]).score,
      2,
    )
    assert.equal(
      evaluateGame(contenido, [
        { itemId: 'a', opcionId: 'y' },
        { itemId: 'b', opcionId: 'x' },
      ]).review[0].explanation,
      templateId === 'decision_scenario'
        ? 'La situación aumenta el riesgo.'
        : 'Motivo de la respuesta',
    )
    if (templateId === 'decision_scenario') {
      const resultado = evaluateGame(contenido, [
        { itemId: 'a', opcionId: 'x' },
        { itemId: 'b', opcionId: 'y' },
      ])
      assert.equal(resultado.consequences?.length, 2)
      assert.deepEqual(
        resultado.consequences?.map(({ consequence }) => consequence),
        ['Se aplica la medida correcta.', 'La situación aumenta el riesgo.'],
      )
    }
    assert.throws(() =>
      evaluateGame(contenido, [
        { itemId: 'a', opcionId: 'desconocida' },
        { itemId: 'b', opcionId: 'y' },
      ]),
    )
  }
})

const ordering = orderGame.schema.parse(
  normalizeEvaluationContent({
    type: 'ordenar',
    version: 1,
    content: {
      steps: [
        { id: 'xk', text: 'Cortar', explanation: 'Evita descargas.', icono: 'power' },
        { id: 'mp', text: 'Bloquear', explanation: 'Evita reconexiones.' },
        { id: 'zt', text: 'Verificar', explanation: 'Confirma el aislamiento.' },
      ],
    },
  }),
)

test('DEF-80: los cuatro formatos de HU-37 rechazan cantidades inválidas en español', () => {
  for (const total of [0, 2, 3, 10, 11]) {
    const steps = Array.from({ length: total }, (_, i) => ({
      id: `p${i}`,
      texto: `Paso ${i + 1}`,
      explanation: 'Motivo',
    }))
    const publico = steps.map(({ explanation: _exp, ...paso }) => paso)
    const casos = [
      OrdenSchema.safeParse({
        tipo: 'orden',
        pasos: publico.map((paso, i) => ({ ...paso, posicion: i + 1 })),
      }),
      ordenarContentSchema.safeParse({
        type: 'ordenar',
        version: 1,
        content: { steps: steps.map(({ texto, ...paso }) => ({ ...paso, text: texto })) },
      }),
      orderGame.schema.safeParse({ ...ordering, data: { steps } }),
      orderGame.publicSchema.safeParse({ ...ordering, data: { steps: publico } }),
    ]
    for (const resultado of casos) {
      assert.equal(resultado.success, total >= 3 && total <= 10)
      if (!resultado.success) {
        assert.match(
          formatearErrorZod(resultado.error),
          total < 3 ? /al menos 3 pasos/ : /como máximo 10 pasos/,
        )
        assert.doesNotMatch(formatearErrorZod(resultado.error), /Array must contain/)
      }
    }
  }
})

test('DEF-80: los errores de formato y los reintentos del worker están en español', async () => {
  const sinConfig = orderGame.schema.safeParse({ ...ordering, config: undefined })
  assert.equal(sinConfig.success, false)
  assert.match(formatearErrorZod(sinConfig.error), /campo es obligatorio/)
  const invalido = { ...ordering, data: { steps: ordering.data.steps.slice(0, 2) } }
  const generar = test.mock.fn(async (correcciones?: string) =>
    JSON.stringify(correcciones ? ordering : invalido),
  )
  assert.deepEqual(await generarValidado(orderGame.schema, generar), ordering)
  assert.match(
    generar.mock.calls[1].arguments[0] ?? '',
    /data.steps: El juego debe tener al menos 3 pasos/,
  )
})

test('corrige orden correcto, incorrecto y parcial y devuelve cada fallo', () => {
  assert.deepEqual(evaluateGame(ordering, ['xk', 'mp', 'zt']).review, [])
  assert.equal(evaluateGame(ordering, ['xk', 'mp', 'zt']).score, 3)
  const fallido = evaluateGame(ordering, ['zt', 'xk', 'mp'])
  assert.equal(fallido.score, 0)
  assert.equal(fallido.review.length, 3)
  const parcial = evaluateGame(ordering, ['xk', 'zt', 'mp'])
  assert.equal(parcial.score, 1)
  assert.equal(parcial.passed, false)
  assert.deepEqual(parcial.review[0], {
    itemId: 'mp',
    item: 'Bloquear',
    userAnswer: 'Posición 3',
    correctAnswer: 'Posición 2',
    explanation: 'Evita reconexiones.',
  })
  assert.deepEqual(
    parcial.review.map(({ itemId }) => itemId),
    ['mp', 'zt'],
  )
})

test('rechaza respuestas incompletas o con identificadores ajenos o repetidos', () => {
  for (const answer of [
    ['xk', 'mp'],
    ['xk', 'xk', 'zt'],
    ['xk', '?', 'zt'],
  ]) {
    assert.throws(() => evaluateGame(ordering, answer))
  }
})

test('mezcla el orden público y conserva solo id, texto e ícono opcional', () => {
  const publico = orderGame.toPublic(ordering, () => 0)
  assert.deepEqual(
    publico.data.steps.map(({ id }) => id),
    ['mp', 'zt', 'xk'],
  )
  assert.deepEqual(publico.data.steps, [
    { id: 'mp', texto: 'Bloquear' },
    { id: 'zt', texto: 'Verificar' },
    { id: 'xk', texto: 'Cortar', icono: 'power' },
  ])
  assert.equal(orderGame.publicSchema.safeParse(ordering).success, false)
  assert.equal(orderGame.schema.safeParse(publico).success, false)
})

test('DEF-166/DEF-185: el escenario conserva el orden de las situaciones y se reproduce sin consecuencias', () => {
  const escenario = {
    templateId: 'decision_scenario',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones: [
        { id: 'detener', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
        { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
      ],
      items: Array.from({ length: 6 }, (_, i) => ({
        id: `s${i + 1}`,
        texto: `Situación ${i + 1}`,
        opcionesIds: ['detener', 'continuar'],
        correctaId: 'detener',
        explanation: 'Primero se controla el peligro.',
      })),
    },
  }
  const orden = escenario.data.items.map(({ id }) => id)
  const itemsPublicos = (juego: unknown) =>
    (
      publicEvaluationContent(juego as Parameters<typeof publicEvaluationContent>[0]).data as {
        items: { id: string }[]
      }
    ).items
  for (let intento = 0; intento < 20; intento++) {
    assert.deepEqual(
      itemsPublicos(escenario).map(({ id }) => id),
      orden,
    )
  }

  // DEF-185: un escenario publicado antes de exigir consecuencias sigue abriéndose.
  const historico = {
    ...escenario,
    data: {
      ...escenario.data,
      opciones: escenario.data.opciones.map(({ id, texto }) => ({ id, texto })),
    },
  }
  assert.equal(seleccionSchema.safeParse(historico).success, false)
  assert.equal(itemsPublicos(historico).length, 6)
  const respuestas = orden.map((itemId) => ({ itemId, opcionId: 'continuar' }))
  const resultado = evaluateGame(normalizePlayableEvaluationContent(historico), respuestas)
  assert.equal(resultado.maxScore, 6)
  assert.equal(resultado.review[0].explanation, 'Primero se controla el peligro.')
  assert.throws(() => publicEvaluationContent({ ...historico, version: '1.1' }))
  assert.equal(validarJuegoAutor(escenario).version, '1.1')
})

test('el documento requiere la última página registrada y no tiene errores por elemento', () => {
  const pdf = normalizeEvaluationContent({
    templateId: 'document_viewer',
    version: '1.0',
    assets: { pdf: '/guia.pdf' },
    config: { pointsPerHit: 5, passingScore: 5, requireCompletion: true },
    data: { title: 'Guía', documentAsset: 'pdf', pages: 2 },
  })
  assert.throws(() => evaluateGame(pdf, { lastPage: 1 }))
  assert.throws(() => evaluateGame(pdf, { lastPage: 2, score: 100 }))
  assert.deepEqual(evaluateGame(pdf, { lastPage: 2 }), {
    score: 5,
    maxScore: 5,
    passed: true,
    answers: { lastPage: 2 },
    review: [],
  })
})

test('job schema validates versioned messages and rejects unknown envelope fields', () => {
  const valid = {
    schemaVersion: 1,
    jobId: '69af8e4b-ed35-4f44-8711-7723767a0e95',
    type: 'GENERAR_REPORTE',
    payload: { reporteId: 'reporte-01' },
    createdAt: '2026-12-01T10:00:00.000Z',
  }
  assert.equal(jobMessageSchema.safeParse(valid).success, true)
  assert.equal(jobMessageSchema.safeParse({ ...valid, schemaVersion: 2 }).success, false)
  assert.equal(jobMessageSchema.safeParse({ ...valid, unexpected: true }).success, false)
})

test('training input trims required text and defaults the minimum grade', () => {
  const result = crearCapacitacionSchema.parse({
    titulo: '  Inducción ',
    descripcion: 'Seguridad en planta',
    categoria: 'SST',
    duracionMinutos: 60,
    intentos: 3,
  })
  assert.equal(result.titulo, 'Inducción')
  assert.equal(result.notaMinima, 11)
  assert.equal(crearCapacitacionSchema.safeParse({ ...result, notaMinima: 21 }).success, false)
  assert.equal(crearCapacitacionSchema.safeParse({ ...result, notaMinima: 11.111 }).success, false)
})

test('HT-10 (DEF-55): el JSON Schema del mensaje acepta y rechaza lo mismo que Zod', () => {
  const ajv = new Ajv2020({ allErrors: true, strict: true, validateFormats: false })
  const validar = ajv.compile(jobMessageJsonSchema)
  const valido = {
    schemaVersion: 1,
    jobId: '69af8e4b-ed35-4f44-8711-7723767a0e95',
    type: 'GENERAR_REPORTE',
    payload: { reporteId: 'reporte-01' },
    createdAt: '2026-12-01T10:00:00.000Z',
  }
  const casos: [string, unknown][] = [
    ['válido', valido],
    ['con correlationId', { ...valido, correlationId: 'req-1' }],
    ['sin milisegundos', { ...valido, createdAt: '2026-12-01T10:00:00Z' }],
    ['otra versión', { ...valido, schemaVersion: 2 }],
    ['campo desconocido', { ...valido, extra: true }],
    ['sin payload', { ...valido, payload: undefined }],
    ['payload no objeto', { ...valido, payload: 'x' }],
    ['jobId no UUID', { ...valido, jobId: '123' }],
    ['tipo en minúsculas', { ...valido, type: 'generar' }],
    ['tipo vacío', { ...valido, type: '' }],
    ['tipo largo', { ...valido, type: 'A'.repeat(101) }],
    ['fecha con zona', { ...valido, createdAt: '2026-12-01T10:00:00-05:00' }],
    ['fecha inválida', { ...valido, createdAt: 'ayer' }],
    ['correlationId vacío', { ...valido, correlationId: '' }],
    ['correlationId largo', { ...valido, correlationId: 'x'.repeat(129) }],
    ['no es objeto', 'hola'],
  ]
  for (const [nombre, mensaje] of casos) {
    const limpio = JSON.parse(JSON.stringify(mensaje ?? null))
    assert.equal(
      validar(limpio),
      jobMessageSchema.safeParse(limpio).success,
      `JSON Schema y Zod difieren en «${nombre}»`,
    )
  }
  assert.equal(validar(valido), true)
})

test('HT-10 (DEF-55): job-message.schema.json es la misma definición publicada', () => {
  const archivo = JSON.parse(
    readFileSync(join(__dirname, '..', 'job-message.schema.json'), 'utf8'),
  ) as unknown
  assert.deepEqual(archivo, jobMessageJsonSchema)
})
