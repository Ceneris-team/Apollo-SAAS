import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CapsulaTeoriaSchema,
  ClasificacionSchema,
  ElementoSchema,
  EmparejarSchema,
  ErrorGeneracionInvalida,
  EscenarioSchema,
  erroresEscenario,
  JuegoSchema,
  OrdenSchema,
  PaqueteCapacitacionIaSchema,
  PreguntaSchema,
  PuntajeSchema,
  VerdaderoFalsoSchema,
  fichaCapacitacionIaSchema,
  generarValidado,
  type Juego,
} from './index.js'

const elemento = (indice: number) => ({ id: `item-${indice}`, texto: `Elemento ${indice}` })
const elementos = (total: number) => Array.from({ length: total }, (_, i) => elemento(i + 1))

const clasificacion = {
  tipo: 'clasificacion',
  columnas: elementos(2),
  tarjetas: elementos(4).map((tarjeta) => ({ ...tarjeta, columnaId: 'item-1' })),
} satisfies Juego

const orden = {
  tipo: 'orden',
  pasos: elementos(3).map((paso, i) => ({ ...paso, posicion: i + 1 })),
} satisfies Juego

const emparejar = {
  tipo: 'emparejar',
  pares: elementos(3).map(({ id, texto }) => ({
    id,
    izquierda: { tipo: 'texto', texto },
    derecha: { tipo: 'imagen', url: `https://example.org/${id}.png` },
  })),
} satisfies Juego

const verdaderoFalso = {
  tipo: 'verdadero_falso',
  tiempoPorAfirmacionSeg: 5,
  afirmaciones: elementos(5).map((afirmacion) => ({ ...afirmacion, esVerdadera: true })),
} satisfies Juego

/** Paso con una opción por destino; completa con opciones que terminan hasta tener dos. */
const nodo = (id: string, ...destinos: (string | null)[]) => ({
  id,
  situacion: `Situación ${id}`,
  opciones: [...destinos, null, null]
    .slice(0, Math.max(2, destinos.length))
    .map((siguienteNodoId, indice) => ({
      id: `op${indice}`,
      texto: 'Continuar',
      consecuencia: 'Algo ocurre por esta decisión.',
      siguienteNodoId,
    })),
})

const escenario = {
  tipo: 'escenario',
  nodoInicialId: 'inicio',
  nodos: [nodo('inicio', 'fin', 'medio'), nodo('medio', 'fin'), nodo('fin')],
} satisfies Juego

test('los esquemas atómicos recortan texto y rechazan valores fuera de límites', () => {
  assert.deepEqual(ElementoSchema.parse({ id: ' item ', texto: ' Texto ' }), {
    id: 'item',
    texto: 'Texto',
  })
  assert.equal(ElementoSchema.safeParse({ id: 'item', texto: '  ' }).success, false)
  assert.equal(PuntajeSchema.safeParse(0).success, true)
  assert.equal(PuntajeSchema.safeParse(100).success, true)
  for (const puntaje of [-1, 100.5, 101])
    assert.equal(PuntajeSchema.safeParse(puntaje).success, false)
})

test('la cápsula de teoría valida sus preguntas, escenarios y referencia de origen', () => {
  const pregunta = {
    id: 'p1',
    type: 'OPCION_UNICA',
    questionText: '¿Qué equipo protege la cabeza?',
    options: [
      { id: 'a', text: 'Casco' },
      { id: 'b', text: 'Guantes' },
    ],
    correctOptionIds: ['a'],
    explanation: 'El casco protege la cabeza.',
  }
  const capsula = {
    title: '  Equipos de protección  ',
    sourceReference: { videoTimestampStart: 0, videoTimestampEnd: 60 },
    summaryText: 'Elige el equipo adecuado a la tarea.',
    questions: [pregunta],
    scenarios: [
      {
        situation: 'Debes ingresar a la planta.',
        options: [
          { choice: 'Usar casco', consequence: 'Entras con protección.' },
          { choice: 'Omitir casco', consequence: 'Te expones a lesiones.' },
        ],
      },
    ],
  }
  assert.equal(CapsulaTeoriaSchema.parse(capsula).title, 'Equipos de protección')
  assert.equal(PreguntaSchema.safeParse({ ...pregunta, correctOptionIds: ['c'] }).success, false)
  assert.equal(PreguntaSchema.safeParse({ ...pregunta, type: 'OPCION_MULTIPLE' }).success, false)
  assert.equal(
    CapsulaTeoriaSchema.safeParse({ ...capsula, questions: [pregunta, pregunta] }).success,
    false,
  )
  assert.equal(
    CapsulaTeoriaSchema.safeParse({
      ...capsula,
      sourceReference: {
        videoTimestampStart: 60,
        videoTimestampEnd: 1,
      },
    }).success,
    false,
  )
})

test('JuegoSchema discrimina y valida las cinco variantes', () => {
  for (const juego of [clasificacion, orden, emparejar, verdaderoFalso, escenario]) {
    assert.deepEqual(JuegoSchema.parse(juego), juego)
  }
  assert.equal(JuegoSchema.safeParse({ tipo: 'otro' }).success, false)
  assert.equal(JuegoSchema.safeParse({ ...verdaderoFalso, tipo: 'verdadero-falso' }).success, false)
})

test('clasificación exige de 2 a 4 columnas y de 4 a 12 tarjetas', () => {
  for (const total of [1, 5]) {
    assert.equal(
      ClasificacionSchema.safeParse({ ...clasificacion, columnas: elementos(total) }).success,
      false,
    )
  }
  for (const total of [3, 12, 15]) {
    const tarjetas = elementos(total).map((tarjeta) => ({ ...tarjeta, columnaId: 'item-1' }))
    assert.equal(
      ClasificacionSchema.safeParse({ ...clasificacion, tarjetas }).success,
      total === 12,
    )
  }
})

test('clasificación señala el ID exacto de la tarjeta con columna inexistente', () => {
  const tarjetas = [
    { ...clasificacion.tarjetas[0], columnaId: 'ausente' },
    ...clasificacion.tarjetas.slice(1),
  ]
  const resultado = JuegoSchema.safeParse({ ...clasificacion, tarjetas })
  assert.equal(resultado.success, false)
  assert.deepEqual(resultado.error.issues[0].path, ['tarjetas', 0, 'columnaId'])
})

test('orden admite pasos desordenados y exige posiciones únicas y correlativas', () => {
  assert.equal(OrdenSchema.safeParse({ ...orden, pasos: [...orden.pasos].reverse() }).success, true)
  for (const posicion of [0, 2, 4, 2.5]) {
    const pasos = [orden.pasos[0], orden.pasos[1], { ...orden.pasos[2], posicion }]
    assert.equal(JuegoSchema.safeParse({ ...orden, pasos }).success, false)
  }
  for (const total of [2, 10, 11]) {
    const pasos = elementos(total).map((paso, i) => ({ ...paso, posicion: i + 1 }))
    assert.equal(OrdenSchema.safeParse({ ...orden, pasos }).success, total === 10)
  }
})

test('emparejar discrimina texto e imagen y comprueba el número de pares', () => {
  for (const total of [2, 8, 9]) {
    const pares = elementos(total).map(({ id }) => ({ ...emparejar.pares[0], id }))
    assert.equal(EmparejarSchema.safeParse({ ...emparejar, pares }).success, total === 8)
  }
  const pares = [
    { ...emparejar.pares[0], derecha: { tipo: 'imagen', texto: 'No es una URL' } },
    ...emparejar.pares.slice(1),
  ]
  assert.equal(EmparejarSchema.safeParse({ ...emparejar, pares }).success, false)
})

test('verdadero o falso valida los límites de afirmaciones y del temporizador', () => {
  for (const total of [4, 15, 16]) {
    const afirmaciones = elementos(total).map((afirmacion) => ({
      ...afirmacion,
      esVerdadera: false,
    }))
    assert.equal(
      VerdaderoFalsoSchema.safeParse({ ...verdaderoFalso, afirmaciones }).success,
      total === 15,
    )
  }
  for (const tiempoPorAfirmacionSeg of [4, 5, 5.5, 120, 121]) {
    assert.equal(
      VerdaderoFalsoSchema.safeParse({ ...verdaderoFalso, tiempoPorAfirmacionSeg }).success,
      [5, 120].includes(tiempoPorAfirmacionSeg),
    )
  }
})

test('escenario señala el nodo inicial y los destinos que falten', () => {
  const sinInicio = EscenarioSchema.safeParse({ ...escenario, nodoInicialId: 'ausente' })
  assert.equal(sinInicio.success, false)
  assert.deepEqual(sinInicio.error.issues[0].path, ['nodoInicialId'])

  const nodos = [nodo('inicio', 'ausente'), ...escenario.nodos.slice(1)]
  const sinDestino = JuegoSchema.safeParse({ ...escenario, nodos })
  assert.equal(sinDestino.success, false)
  assert.deepEqual(sinDestino.error.issues[0].path, ['nodos', 0, 'opciones', 0, 'siguienteNodoId'])
})

test('escenario rechaza ciclos, nodos desconectados y ramas de cuatro niveles', () => {
  for (const nodos of [
    [nodo('inicio', 'inicio')],
    [nodo('inicio', 'medio'), nodo('medio', 'inicio')],
    [...escenario.nodos, nodo('aislado')],
    [nodo('inicio', 'fin', 'a'), nodo('a', 'b'), nodo('b', 'fin'), nodo('fin')],
  ]) {
    assert.equal(EscenarioSchema.safeParse({ ...escenario, nodos }).success, false)
  }
})

test('escenario exige entre 2 y 4 opciones por paso, cada una con su consecuencia', () => {
  const [opcion] = nodo('x').opciones
  const conOpciones = (cantidad: number) =>
    EscenarioSchema.safeParse({
      tipo: 'escenario',
      nodoInicialId: 'inicio',
      nodos: [
        {
          id: 'inicio',
          situacion: 'Situación',
          opciones: Array.from({ length: cantidad }, (_, indice) => ({
            ...opcion,
            id: `o${indice}`,
          })),
        },
      ],
    }).success
  assert.deepEqual([1, 2, 3, 4, 5].map(conOpciones), [false, true, true, true, false])

  const [inicial, ...resto] = escenario.nodos
  const sinConsecuencia = {
    ...inicial,
    opciones: inicial.opciones.map(({ consecuencia: _omitida, ...opcion }) => opcion),
  }
  const resultado = EscenarioSchema.safeParse({ ...escenario, nodos: [sinConsecuencia, ...resto] })
  assert.equal(resultado.success, false)
  assert.deepEqual(resultado.error.issues[0].path, ['nodos', 0, 'opciones', 0, 'consecuencia'])
})

test('escenario termina con siguienteNodoId nulo y rechaza opciones repetidas', () => {
  const unPaso = { tipo: 'escenario', nodoInicialId: 'inicio', nodos: [nodo('inicio')] }
  assert.equal(EscenarioSchema.safeParse(unPaso).success, true)

  const repetidas = structuredClone(unPaso)
  repetidas.nodos[0].opciones[1].id = 'op0'
  const resultado = EscenarioSchema.safeParse(repetidas)
  assert.equal(resultado.success, false)
  assert.deepEqual(resultado.error.issues[0].path, ['nodos', 0, 'opciones', 1, 'id'])
})

test('erroresEscenario explica en español qué campo corregir', () => {
  assert.equal(erroresEscenario(escenario), null)
  const vacio = structuredClone(escenario)
  vacio.nodos[0].situacion = '  '
  vacio.nodos[1].opciones = vacio.nodos[1].opciones.slice(0, 1)
  assert.deepEqual(erroresEscenario(vacio), [
    { ruta: 'nodos.0.situacion', mensaje: 'Completa este campo.' },
    { ruta: 'nodos.1.opciones', mensaje: 'Cada paso necesita entre 2 y 4 opciones.' },
  ])
})

test('escenario admite como máximo ocho pasos', () => {
  // p0 abre cuatro ramas (p1..p4) y cada rama lleva a un paso final propio.
  const conPasos = (cantidad: number) => {
    const finales = Array.from({ length: cantidad - 5 }, (_, indice) => `f${indice}`)
    const ramas = ['p1', 'p2', 'p3', 'p4'].map((id, indice) => nodo(id, finales[indice] ?? null))
    const nodos = [nodo('p0', 'p1', 'p2', 'p3', 'p4'), ...ramas, ...finales.map((id) => nodo(id))]
    return EscenarioSchema.safeParse({ tipo: 'escenario', nodoInicialId: 'p0', nodos }).success
  }
  assert.equal(conPasos(8), true)
  assert.equal(conPasos(9), false)
})

test('generarValidado devuelve el juego en el primer intento válido', async () => {
  const generar = test.mock.fn(async () => JSON.stringify(clasificacion))
  assert.deepEqual(await generarValidado(generar), clasificacion)
  assert.equal(generar.mock.callCount(), 1)
})

test('generarValidado envía la ruta del error al reintentar', async () => {
  const generar = test.mock.fn(async (correcciones?: string) =>
    correcciones
      ? JSON.stringify(clasificacion)
      : JSON.stringify({ ...clasificacion, columnas: elementos(1) }),
  )
  assert.deepEqual(await generarValidado(generar), clasificacion)
  assert.equal(generar.mock.callCount(), 2)
  assert.deepEqual(generar.mock.calls[0].arguments, [])
  assert.match(generar.mock.calls[1].arguments[0] ?? '', /^columnas:/)
})

test('generarValidado reintenta una vez ante JSON inválido y aborta antes del guardado', async () => {
  const generar = test.mock.fn(async (correcciones?: string) =>
    correcciones ? '{}' : '```json```',
  )
  const guardar = test.mock.fn()
  await assert.rejects(generarValidado(generar).then(guardar), (error: unknown) => {
    assert.ok(error instanceof ErrorGeneracionInvalida)
    assert.match(error.detalle, /^tipo:/)
    return true
  })
  assert.equal(generar.mock.callCount(), 2)
  assert.match(generar.mock.calls[1].arguments[0] ?? '', /JSON válido/)
  assert.equal(guardar.mock.callCount(), 0)
})

test('generarValidado propaga errores del proveedor sin reintentarlos como errores de contenido', async () => {
  const falla = new Error('Proveedor no disponible')
  const generar = test.mock.fn(async () => {
    throw falla
  })
  await assert.rejects(generarValidado(generar), falla)
  assert.equal(generar.mock.callCount(), 1)
})

test('generarValidado valida esquemas de capacitación y cápsula con Zod y limpia bloques Markdown', async () => {
  const fichaValida = {
    titulo: ' Uso de EPP ',
    descripcion: 'Capacitación práctica de seguridad.',
    categoria: 'SST',
    duracionMinutos: 25,
  }
  const generar = test.mock.fn(async (correcciones?: string) =>
    correcciones
      ? `\`\`\`json\n${JSON.stringify(fichaValida)}\n\`\`\``
      : JSON.stringify({ ...fichaValida, duracionMinutos: -5, extra: true }),
  )

  const resultado = await generarValidado(fichaCapacitacionIaSchema, generar)
  assert.deepEqual(resultado, { ...fichaValida, titulo: 'Uso de EPP' })
  assert.equal(generar.mock.callCount(), 2)
  const errores = generar.mock.calls[1].arguments[0] ?? ''
  assert.match(errores, /duracionMinutos:/)
  assert.match(errores, /contenido:/)

  const capsulaInvalida = test.mock.fn(async () => JSON.stringify({ title: '' }))
  await assert.rejects(generarValidado(CapsulaTeoriaSchema, capsulaInvalida), (error: unknown) => {
    assert.ok(error instanceof ErrorGeneracionInvalida)
    assert.equal(error.intentos, 2)
    assert.match(error.detalle, /title:/)
    assert.match(error.detalle, /sourceReference:/)
    return true
  })

  assert.equal(capsulaInvalida.mock.callCount(), 2)
})

test('el paquete HU-23 solo admite preguntas de opción única', () => {
  const paquete = {
    resumen: 'Resumen del material.',
    capsulas: [
      {
        materialId: '8be0b8d5-b013-40d0-9721-3a65b055db90',
        titulo: 'Prevención',
        resumen: 'Pasos principales.',
        diapositivas: { desde: 1, hasta: 2 },
        preguntas: [
          {
            id: 'pregunta-1',
            type: 'OPCION_UNICA',
            questionText: '¿Qué debe hacerse primero?',
            options: [
              { id: 'a', text: 'Revisar el área' },
              { id: 'b', text: 'Iniciar la tarea' },
            ],
            correctOptionIds: ['a'],
            explanation: 'La revisión identifica riesgos.',
          },
        ],
      },
    ],
    escenarios: [],
    juegos: [],
  }
  assert.equal(PaqueteCapacitacionIaSchema.safeParse(paquete).success, true)
  assert.equal(
    PaqueteCapacitacionIaSchema.safeParse({
      ...paquete,
      capsulas: [
        {
          ...paquete.capsulas[0],
          preguntas: [{ ...paquete.capsulas[0].preguntas[0], type: 'OPCION_MULTIPLE' }],
        },
      ],
    }).success,
    false,
  )
})
