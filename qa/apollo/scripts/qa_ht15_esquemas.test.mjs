// QA HT-15 (APO-384) · CP-362 a CP-367. Requiere `pnpm build`.
// node --test qa/apollo/scripts/qa_ht15_esquemas.test.mjs
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { crearHandlerGenerarExamen } from '../../../apps/worker/dist/handlers/generar-examen.js'

const require = createRequire(import.meta.url)
const s = require('../../../packages/schemas/dist/index.js')

const examen = JSON.parse(
  readFileSync(new URL('../../../apps/worker/fixtures/examen-seguridad.json', import.meta.url)),
)
const juego = (tipo) => structuredClone(examen.bloques.find((b) => b.juego.tipo === tipo).juego)
const TIPOS = ['clasificacion', 'orden', 'emparejar', 'verdadero_falso', 'escenario']

const pregunta = () => ({
  id: 'p1',
  type: 'OPCION_UNICA',
  questionText: '¿Qué haces ante un derrame?',
  options: [
    { id: 'a', text: 'Aviso' },
    { id: 'b', text: 'Lo ignoro' },
  ],
  correctOptionIds: ['a'],
  explanation: 'Se debe avisar.',
})
const capsula = () => ({
  title: 'Derrames',
  sourceReference: { videoTimestampStart: 1, videoTimestampEnd: 5 },
  summaryText: 'Resumen',
  questions: [pregunta()],
  scenarios: [
    {
      situation: 'Hay un derrame',
      options: [
        { choice: 'Avisar', consequence: 'Bien' },
        { choice: 'Ignorar', consequence: 'Mal' },
      ],
    },
  ],
})

const rechaza = (esquema, base, mutar, nombre) => {
  const datos = base()
  const r = esquema.safeParse(mutar(datos) ?? datos)
  assert.equal(r.success, false, `Debía rechazar: ${nombre}`)
}

for (const tipo of TIPOS) {
  test(`CP-362 ${tipo}: acepta contenido válido`, () => {
    assert.equal(s.JuegoSchema.safeParse(juego(tipo)).success, true)
  })
}

const invalidos = {
  clasificacion: {
    'una sola columna': (j) => void (j.columnas.length = 1),
    'menos de 4 tarjetas': (j) => void (j.tarjetas.length = 3),
    '13 tarjetas': (j) => {
      j.tarjetas = Array.from({ length: 13 }, (_, i) => ({ ...j.tarjetas[0], id: `t${i}` }))
    },
    'columna inexistente': (j) => void (j.tarjetas[0].columnaId = 'no-existe'),
    'IDs de tarjeta repetidos': (j) => void (j.tarjetas[1].id = j.tarjetas[0].id),
    'texto solo espacios': (j) => void (j.tarjetas[0].texto = '   '),
    'campo de más': (j) => void (j.extra = 1),
  },
  orden: {
    'dos pasos': (j) => void (j.pasos.length = 2),
    'posición repetida': (j) => void (j.pasos[1].posicion = j.pasos[0].posicion),
    'posición mayor que la cantidad': (j) => void (j.pasos[0].posicion = 10),
    'posición decimal': (j) => void (j.pasos[0].posicion = 1.5),
    'posición como texto': (j) => void (j.pasos[0].posicion = '1'),
  },
  emparejar: {
    'dos pares': (j) => void (j.pares.length = 2),
    'IDs repetidos': (j) => void (j.pares[1].id = j.pares[0].id),
    'imagen con javascript:': (j) =>
      void (j.pares[0].izquierda = { tipo: 'imagen', url: 'javascript:alert(1)' }),
    'pieza sin texto': (j) => void (j.pares[0].derecha = { tipo: 'texto' }),
  },
  verdadero_falso: {
    'cuatro afirmaciones': (j) => void (j.afirmaciones.length = 4),
    'tiempo 4 s': (j) => void (j.tiempoPorAfirmacionSeg = 4),
    'tiempo 121 s': (j) => void (j.tiempoPorAfirmacionSeg = 121),
    'esVerdadera como texto': (j) => void (j.afirmaciones[0].esVerdadera = 'true'),
  },
  escenario: {
    'sin nodos': (j) => void (j.nodos = []),
    'nodo inicial inexistente': (j) => void (j.nodoInicialId = 'zz'),
    'destino inexistente': (j) =>
      void (j.nodos.find((n) => n.opciones.length).opciones[0].siguienteNodoId = 'zz'),
    ciclo: (j) => {
      j.nodos = [
        { id: 'a', texto: 'A', opciones: [{ texto: 'x', siguienteNodoId: 'b' }] },
        { id: 'b', texto: 'B', opciones: [{ texto: 'y', siguienteNodoId: 'a' }] },
      ]
      j.nodoInicialId = 'a'
    },
    'cuatro niveles': (j) => {
      j.nodos = ['a', 'b', 'c', 'd'].map((id, i, l) => ({
        id,
        texto: id,
        opciones: l[i + 1] ? [{ texto: 'x', siguienteNodoId: l[i + 1] }] : [],
      }))
      j.nodoInicialId = 'a'
    },
    'nodo no alcanzable': (j) => void j.nodos.push({ id: 'suelto', texto: 'S', opciones: [] }),
  },
}

for (const [tipo, casos] of Object.entries(invalidos)) {
  for (const [nombre, mutar] of Object.entries(casos)) {
    test(`CP-363 ${tipo}: rechaza ${nombre}`, () =>
      rechaza(s.JuegoSchema, () => juego(tipo), mutar, nombre))
  }
}
test('CP-363 rechaza tipo de juego desconocido, null, lista y texto', () => {
  for (const dato of [{ tipo: 'sopa' }, null, [], 'hola']) {
    assert.equal(s.JuegoSchema.safeParse(dato).success, false)
  }
})

test('CP-364 acepta pregunta y cápsula válidas', () => {
  assert.equal(s.PreguntaSchema.safeParse(pregunta()).success, true)
  assert.equal(s.CapsulaTeoriaSchema.safeParse(capsula()).success, true)
})
const preguntasMalas = {
  'correcta inexistente': (p) => void (p.correctOptionIds = ['z']),
  'dos correctas en opción única': (p) => void (p.correctOptionIds = ['a', 'b']),
  'múltiple con todas correctas': (p) => {
    p.type = 'OPCION_MULTIPLE'
    p.correctOptionIds = ['a', 'b']
  },
  'verdadero/falso con 3 opciones': (p) => {
    p.type = 'VERDADERO_FALSO'
    p.options.push({ id: 'c', text: 'Quizá' })
  },
  'una sola opción': (p) => void (p.options.length = 1),
  'sin explicación': (p) => void delete p.explanation,
  'segundo de video negativo': (p) => void (p.videoSecond = -1),
}
for (const [nombre, mutar] of Object.entries(preguntasMalas)) {
  test(`CP-364 pregunta: rechaza ${nombre}`, () => rechaza(s.PreguntaSchema, pregunta, mutar, nombre))
}
const capsulasMalas = {
  'fin de video anterior al inicio': (c) => void (c.sourceReference.videoTimestampEnd = 0),
  'preguntas con ID repetido': (c) => void c.questions.push(pregunta()),
  'escenario con una opción': (c) => void (c.scenarios[0].options.length = 1),
  'sin resumen': (c) => void delete c.summaryText,
}
for (const [nombre, mutar] of Object.entries(capsulasMalas)) {
  test(`CP-364 cápsula: rechaza ${nombre}`, () =>
    rechaza(s.CapsulaTeoriaSchema, capsula, mutar, nombre))
}

const generador = (salidas) => {
  const llamadas = []
  const fn = async (correcciones) => {
    llamadas.push(correcciones)
    return salidas[llamadas.length - 1]
  }
  return { fn, llamadas }
}
const OK = JSON.stringify(juego('orden'))

for (const [nombre, mala] of Object.entries({
  'texto que no es JSON': 'Claro, aquí tienes el juego',
  'JSON cortado': OK.slice(0, 40),
  'respuesta vacía': '',
  'JSON que no cumple el esquema': '{"tipo":"orden","pasos":[]}',
})) {
  test(`CP-365 ${nombre} y luego válido: un reintento con correcciones`, async () => {
    const g = generador([mala, OK])
    assert.equal((await s.generarValidado(g.fn)).tipo, 'orden')
    assert.equal(g.llamadas.length, 2)
    assert.equal(g.llamadas[0], undefined)
    assert.ok(g.llamadas[1].length > 0)
  })
}
test('CP-365 acepta JSON válido dentro de un bloque Markdown sin reintentar', async () => {
  const g = generador(['```json\n' + OK + '\n```'])
  await s.generarValidado(g.fn)
  assert.equal(g.llamadas.length, 1)
})

test('CP-366 dos inválidas: exactamente dos llamadas y error', async () => {
  const g = generador(['no', '{"tipo":"orden"}', OK])
  await assert.rejects(s.generarValidado(g.fn), s.ErrorGeneracionInvalida)
  assert.equal(g.llamadas.length, 2)
})

const ejecutar = async (salidaPorBloque) => {
  const guardados = []
  const llamadas = {}
  const handler = crearHandlerGenerarExamen({
    generarBloque: async (bloque) => {
      llamadas[bloque.id] = (llamadas[bloque.id] ?? 0) + 1
      return salidaPorBloque(bloque)
    },
    guardarResultado: async (jobId, resultado) => void guardados.push(resultado),
  })
  await handler({
    jobId: 'j1',
    payload: {
      titulo: 'Examen QA',
      bloques: examen.bloques.map((b) => ({ id: b.id, tipo: b.juego.tipo })),
    },
  })
  return { guardados, llamadas }
}
const salidaBuena = (bloque) => JSON.stringify(examen.bloques.find((b) => b.id === bloque.id).juego)

test('CP-367 examen válido: se guarda una vez como COMPLETO con los 5 bloques', async () => {
  const { guardados } = await ejecutar(salidaBuena)
  assert.equal(guardados.length, 1)
  assert.equal(guardados[0].estado, 'COMPLETO')
  assert.equal(guardados[0].bloques.length, 5)
})
test('CP-367 el tercer bloque inválido: FALLIDO, sin bloques parciales y 2 intentos', async () => {
  const malo = examen.bloques[2].id
  const { guardados, llamadas } = await ejecutar((b) => (b.id === malo ? '{}' : salidaBuena(b)))
  assert.equal(guardados.length, 1)
  assert.equal(guardados[0].estado, 'FALLIDO')
  assert.equal(guardados[0].bloques, undefined)
  assert.equal(llamadas[malo], 2)
  assert.equal(llamadas[examen.bloques[3].id], undefined)
})
test('CP-367 juego válido pero de otro tipo que el pedido: se rechaza', async () => {
  const { guardados } = await ejecutar(() => JSON.stringify(juego('orden')))
  assert.equal(guardados[0].estado, 'FALLIDO')
})

// Sondeo (no afecta el veredicto): contenido pobre que hoy el esquema acepta.
test('Sondeo: contenido que el esquema acepta', () => {
  const sondeo = {
    'escenario de un solo nodo sin opciones': {
      tipo: 'escenario',
      nodoInicialId: 'a',
      nodos: [{ id: 'a', texto: 'A', opciones: [] }],
    },
    'clasificación con todas las tarjetas en una columna': (() => {
      const j = juego('clasificacion')
      j.tarjetas.forEach((t) => (t.columnaId = j.columnas[0].id))
      return j
    })(),
    'emparejar con textos repetidos': (() => {
      const j = juego('emparejar')
      j.pares[1].izquierda = j.pares[0].izquierda
      j.pares[1].derecha = j.pares[0].derecha
      return j
    })(),
  }
  for (const [nombre, dato] of Object.entries(sondeo)) {
    console.log(`SONDEO ${nombre}: ${s.JuegoSchema.safeParse(dato).success ? 'ACEPTA' : 'rechaza'}`)
  }
})
