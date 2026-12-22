import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'
import {
  IdSchema,
  JuegoSchema,
  TextoSchema,
  jobMessageSchema,
  z,
  type Juego,
} from '@apollo/schemas'
import { WorkerRegistry, WorkerRuntime, type MessageSource } from './index.js'
import {
  GENERAR_EXAMEN,
  crearHandlerGenerarExamen,
  type BloqueExamen,
  type ResultadoExamen,
} from './handlers/generar-examen.js'

const fixture = z
  .object({
    titulo: TextoSchema,
    bloques: z.array(z.object({ id: IdSchema, juego: JuegoSchema })),
  })
  .parse(
    JSON.parse(readFileSync(new URL('../fixtures/examen-seguridad.json', import.meta.url), 'utf8')),
  )

const mensaje = jobMessageSchema.parse({
  schemaVersion: 1,
  jobId: '69af8e4b-ed35-4f44-8711-7723767a0e95',
  type: GENERAR_EXAMEN,
  createdAt: '2026-12-01T10:00:00.000Z',
  payload: {
    titulo: fixture.titulo,
    bloques: fixture.bloques.map(({ id, juego }) => ({ id, tipo: juego.tipo })),
  },
})

const resultadoCompleto = { estado: 'COMPLETO', ...fixture } satisfies ResultadoExamen
const juegos = new Map(fixture.bloques.map(({ id, juego }) => [id, juego]))
const orden = fixture.bloques.map(({ id }) => id)

function juegoPara(id: string) {
  const juego = juegos.get(id)
  assert.ok(juego, `Falta el bloque ${id} en el fixture`)
  return juego
}

function invalidar(juego: Juego) {
  switch (juego.tipo) {
    case 'clasificacion':
      return {
        ...juego,
        tarjetas: juego.tarjetas.map((tarjeta, i) =>
          i === 0 ? { ...tarjeta, columnaId: 'inexistente' } : tarjeta,
        ),
      }
    case 'orden':
      return {
        ...juego,
        pasos: juego.pasos.map((paso, i) =>
          i === 1 ? { ...paso, posicion: juego.pasos[0].posicion } : paso,
        ),
      }
    case 'emparejar':
      return {
        ...juego,
        pares: juego.pares.map((par, i) =>
          i === 0 ? { ...par, derecha: { tipo: 'imagen' } } : par,
        ),
      }
    case 'verdadero_falso':
      return { ...juego, afirmaciones: juego.afirmaciones.slice(0, 4) }
    case 'escenario':
      return {
        ...juego,
        nodos: juego.nodos.map((nodo) =>
          nodo.id === juego.nodoInicialId
            ? { ...nodo, opciones: [{ texto: 'Volver al inicio', siguienteNodoId: nodo.id }] }
            : nodo,
        ),
      }
  }
}

function entorno(responder: (id: string, correcciones?: string) => string, trabajo = mensaje) {
  const resultados = new Map<string, ResultadoExamen>()
  const confirmados: string[] = []
  const control = new AbortController()
  const generarBloque = test.mock.fn(async ({ id }: BloqueExamen, correcciones?: string) =>
    responder(id, correcciones),
  )
  const registry = new WorkerRegistry()
  let entregado = false
  const fuente: MessageSource = {
    async receive() {
      assert.equal(entregado, false)
      entregado = true
      return trabajo
    },
    async acknowledge(job) {
      assert.ok(resultados.has(job.jobId), 'El resultado debe guardarse antes de confirmar')
      confirmados.push(job.jobId)
      control.abort()
    },
  }

  registry.register(
    GENERAR_EXAMEN,
    crearHandlerGenerarExamen({
      generarBloque,
      async guardarResultado(id, resultado) {
        assert.equal(resultados.has(id), false)
        resultados.set(id, resultado)
      },
    }),
  )

  return {
    ejecutar: () => new WorkerRuntime(registry, fuente).run(control.signal),
    resultados,
    confirmados,
    generarBloque,
    llamadas: () => generarBloque.mock.calls.map(({ arguments: [bloque] }) => bloque.id),
  }
}

test('ensambla los cinco juegos válidos en el orden del plan y confirma el trabajo', async () => {
  assert.deepEqual(
    fixture.bloques.map(({ juego }) => juego.tipo),
    ['clasificacion', 'orden', 'emparejar', 'verdadero_falso', 'escenario'],
  )
  const prueba = entorno((id) => JSON.stringify(juegoPara(id)))

  await prueba.ejecutar()

  assert.deepEqual(prueba.llamadas(), orden)
  assert.deepEqual(prueba.resultados.get(mensaje.jobId), resultadoCompleto)
  assert.deepEqual(prueba.confirmados, [mensaje.jobId])
})

const erroresPorTipo: Record<Juego['tipo'], RegExp> = {
  clasificacion: /tarjetas\.0\.columnaId/,
  orden: /pasos\.1\.posicion/,
  emparejar: /pares\.0\.derecha\.url/,
  verdadero_falso: /afirmaciones:/,
  escenario: /ciclo/,
}

for (const { id, juego } of fixture.bloques) {
  test(`reintenta únicamente el bloque ${juego.tipo} con el error de validación`, async () => {
    const prueba = entorno((bloqueId, correcciones) => {
      const contenido = juegoPara(bloqueId)
      return JSON.stringify(bloqueId === id && !correcciones ? invalidar(contenido) : contenido)
    })

    await prueba.ejecutar()

    const llamadas = prueba.generarBloque.mock.calls.filter(
      ({ arguments: [bloque] }) => bloque.id === id,
    )
    assert.equal(llamadas.length, 2)
    assert.equal(llamadas[0].arguments[1], undefined)
    assert.match(llamadas[1].arguments[1] ?? '', erroresPorTipo[juego.tipo])
    assert.deepEqual(
      prueba.llamadas(),
      orden.flatMap((bloqueId) => (bloqueId === id ? [id, id] : [bloqueId])),
    )
    assert.deepEqual(prueba.resultados.get(mensaje.jobId), resultadoCompleto)
    assert.deepEqual(prueba.confirmados, [mensaje.jobId])
  })
}

test('registra el fallo definitivo después de dos respuestas inválidas y no guarda un examen parcial', async () => {
  const [primero, bloqueFallido] = orden
  const prueba = entorno((id) =>
    id === bloqueFallido ? '{"tipo":' : JSON.stringify(juegoPara(id)),
  )

  await prueba.ejecutar()

  assert.deepEqual(prueba.llamadas(), [primero, bloqueFallido, bloqueFallido])
  const resultado = prueba.resultados.get(mensaje.jobId)
  assert.equal(resultado?.estado, 'FALLIDO')
  assert.equal(resultado.bloqueId, bloqueFallido)
  assert.equal(resultado.intentos, 2)
  assert.match(resultado.detalle, /JSON válido/)
  assert.equal('bloques' in resultado, false)
  assert.deepEqual(prueba.confirmados, [mensaje.jobId])
})

test('rechaza un tipo de juego distinto al solicitado aunque el objeto sea válido', async () => {
  const [clasificacion, ordenado] = orden
  const prueba = entorno((id, correcciones) =>
    JSON.stringify(juegoPara(id === clasificacion && !correcciones ? ordenado : id)),
  )

  await prueba.ejecutar()

  assert.match(prueba.generarBloque.mock.calls[1].arguments[1] ?? '', /tipo:.*clasificacion/)
  assert.deepEqual(prueba.resultados.get(mensaje.jobId), resultadoCompleto)
})

test('propaga una falla de proveedor sin guardar resultado ni confirmar el mensaje', async () => {
  const falla = new Error('Proveedor temporalmente no disponible')
  const prueba = entorno(() => {
    throw falla
  })

  await assert.rejects(prueba.ejecutar(), falla)

  assert.equal(prueba.generarBloque.mock.callCount(), 1)
  assert.equal(prueba.resultados.size, 0)
  assert.deepEqual(prueba.confirmados, [])
})

test('reintenta un contrato de plantilla inválido y entrega el mismo JSON que consume el cliente', async () => {
  const { orden } = JSON.parse(
    readFileSync(new URL('../fixtures/plantillas-juego.json', import.meta.url), 'utf8'),
  )
  const trabajo = {
    ...mensaje,
    payload: {
      titulo: fixture.titulo,
      bloques: [{ id: 'orden', templateId: 'drag_drop_blocks', version: '1.0' }],
    },
  }
  const prueba = entorno(
    (_id, correcciones) => JSON.stringify(correcciones ? orden : { ...orden, version: '2.0' }),
    trabajo,
  )
  await prueba.ejecutar()

  assert.equal(prueba.generarBloque.mock.callCount(), 2)
  assert.match(prueba.generarBloque.mock.calls[1].arguments[1] ?? '', /version/)
  assert.deepEqual(prueba.resultados.get(trabajo.jobId), {
    estado: 'COMPLETO',
    titulo: fixture.titulo,
    bloques: [{ id: 'orden', plantilla: orden }],
  })
})

test('exige explicaciones cuando se pide contenido para publicar y corregir', async () => {
  const contenido = {
    templateId: 'drag_drop_blocks',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
    data: {
      steps: [
        { id: 'a', texto: 'Cortar', explanation: 'Evita descargas.' },
        { id: 'b', texto: 'Bloquear', explanation: 'Evita reconexiones.' },
        { id: 'c', texto: 'Verificar', explanation: 'Confirma el corte.' },
      ],
    },
  }
  const trabajo = {
    ...mensaje,
    payload: {
      titulo: fixture.titulo,
      bloques: [
        { id: 'orden', templateId: 'drag_drop_blocks', version: '1.0', revisionContent: true },
      ],
    },
  }
  const prueba = entorno(
    (_id, correcciones) =>
      JSON.stringify(
        correcciones
          ? contenido
          : {
              ...contenido,
              data: { steps: contenido.data.steps.map(({ id, texto }) => ({ id, texto })) },
            },
      ),
    trabajo,
  )
  await prueba.ejecutar()
  assert.equal(prueba.generarBloque.mock.callCount(), 2)
  assert.match(prueba.generarBloque.mock.calls[1].arguments[1] ?? '', /explanation/)
  assert.deepEqual(prueba.resultados.get(trabajo.jobId), {
    estado: 'COMPLETO',
    titulo: fixture.titulo,
    bloques: [{ id: 'orden', plantilla: contenido }],
  })
})

for (const templateId of ['classify_blocks', 'match_pairs', 'true_false', 'decision_scenario']) {
  test(`valida el contrato versionado de ${templateId}`, async () => {
    const opcionesBase =
      templateId === 'true_false'
        ? [
            { id: 'a', texto: 'Verdadero' },
            { id: 'b', texto: 'Falso' },
          ]
        : [
            { id: 'a', texto: 'A' },
            { id: 'b', texto: 'B' },
            ...(templateId === 'match_pairs' ? [{ id: 'c', texto: 'C' }] : []),
          ]
    const opciones =
      templateId === 'decision_scenario'
        ? opcionesBase.map((opcion, indice) => ({
            ...opcion,
            consecuencia: `Consecuencia ${indice + 1}`,
          }))
        : opcionesBase
    const total =
      templateId === 'classify_blocks'
        ? 4
        : templateId === 'match_pairs'
          ? 3
          : templateId === 'true_false'
            ? 5
            : 2
    const contenido = {
      templateId,
      version: templateId === 'decision_scenario' ? '1.1' : '1.0',
      config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
      data: {
        opciones,
        items: Array.from({ length: total }, (_, i) => ({
          id: `item${i}`,
          texto: `Pregunta ${i}`,
          opcionesIds: opciones.map((o) => o.id),
          correctaId: opciones[i % opciones.length].id,
          explanation: `Motivo ${i}`,
        })),
        ...(templateId === 'true_false' ? { segundos: 20 } : {}),
      },
    }
    const trabajo = {
      ...mensaje,
      payload: {
        titulo: fixture.titulo,
        bloques: [{ id: 'juego', templateId, version: contenido.version }],
      },
    }
    const prueba = entorno(
      (_id, correcciones) =>
        JSON.stringify(
          correcciones
            ? contenido
            : {
                ...contenido,
                data: {
                  ...contenido.data,
                  items: [
                    { ...contenido.data.items[0], correctaId: 'ausente' },
                    ...contenido.data.items.slice(1),
                  ],
                },
              },
        ),
      trabajo,
    )
    await prueba.ejecutar()
    assert.equal(prueba.generarBloque.mock.callCount(), 2)
    assert.deepEqual(prueba.resultados.get(trabajo.jobId), {
      estado: 'COMPLETO',
      titulo: fixture.titulo,
      bloques: [{ id: 'juego', plantilla: contenido }],
    })
  })
}
