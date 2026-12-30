import test from 'node:test'
import assert from 'node:assert/strict'
import { calcularInforme, verificarReferencias, verificarConjuntoReal } from './evaluacion-ia.mjs'
import { calificar, rechazo, resumen, situaciones } from './evaluacion-ia/reglas.mjs'
import { calibrar, cargarReferencias, conjunto, crearJuez, flujos } from './evaluacion-ia/real.mjs'

const p = {
  questionText: '¿Qué se revisa?',
  explanation: 'El material menciona el casco.',
  options: [
    { id: 'a', text: 'Casco' },
    { id: 'b', text: 'Calzado' },
  ],
  correctOptionIds: ['a'],
}
const ok = async () => null
test('los archivos reales alimentan los dos modos y la verificación nunca publica', async () => {
  const refs = await cargarReferencias()
  assert.equal(conjunto.safeParse(refs.slice(1)).success, false)
  assert.equal(refs.flatMap(flujos).length, 71)
  assert.equal(refs.flatMap((r) => r.preguntasEsperadas).length, 20)
  const resultados = await verificarReferencias()
  assert.deepEqual(
    resultados.map((f) => f.id),
    refs.map((r) => r.id),
  )
  const informe = calcularInforme({ real: false, referencias: resultados })
  assert.equal(informe.estado, 'referencias_verificadas')
  assert.equal(informe.preguntas, undefined)
  assert.equal(informe.permitePublicar, false)
})
test('rechaza preguntas incompletas, repetidas y claves ajenas', () => {
  for (const cambio of [
    { questionText: ' ' },
    { options: [p.options[0]] },
    { options: [p.options[0], { id: 'b', text: ' casco ' }] },
    { options: [p.options[0], { id: 'a', text: 'otro' }] },
    { correctOptionIds: ['z'] },
    { correctOptionIds: ['a', 'b'] },
  ]) {
    assert.ok(rechazo({ ...p, ...cambio }))
  }
  const vistos = new Set()
  assert.equal(rechazo(p, vistos), null)
  assert.equal(rechazo({ ...p, questionText: 'qué se revisa' }, vistos), 'duplicada')
})
test('1 válida y 9 inventadas no permiten publicar, incluso si solo se pidió una', async () => {
  const items = Array.from({ length: 10 }, (_, i) => ({ ...p, questionText: 'Pregunta ' + i }))
  for (const cantidad of [1, 10]) {
    const fila = await calificar(items, cantidad, (q) =>
      q.questionText === 'Pregunta 0' ? null : 'fidelidad',
    )
    assert.equal(fila.motivos.fidelidad, 9)
    assert.equal(resumen([fila]).porcentajeGeneradas, 10)
    assert.equal(resumen([fila]).cumple, false)
  }
})
test('80% exacto pasa, cero y valores redondeados hacia arriba no', async () => {
  const fila = await calificar(
    Array.from({ length: 8 }, (_, i) => ({ ...p, questionText: 'Pregunta ' + i })),
    10,
    ok,
  )
  assert.equal(fila.motivos.faltante, 2)
  assert.equal(resumen([fila]).cumple, true)
  assert.equal(resumen([]).cumple, false)
  assert.equal(resumen([{ ...fila, aceptadas: 7999, solicitadas: 10000 }]).cumple, false)
})
test('error técnico del juez bloquea aun con 90%', async () => {
  const fila = await calificar(
    Array.from({ length: 10 }, (_, i) => ({ ...p, questionText: 'Pregunta ' + i })),
    10,
    (q) => {
      if (q.questionText === 'Pregunta 9') throw new DOMException('', 'TimeoutError')
      return null
    },
  )
  assert.equal(fila.motivos.timeout_juez, 1)
  assert.equal(calcularInforme({ resultados: [fila] }).estado, 'incompleto')
})
test('el escenario exige consecuencias y clave local', () => {
  const data = {
    opciones: [
      { id: 'a', texto: 'Uno', consecuencia: 'A' },
      { id: 'b', texto: 'Dos', consecuencia: 'B' },
    ],
    items: [{ texto: 'Decide', opcionesIds: ['a', 'b'], correctaId: 'c', explanation: 'Por qué' }],
  }
  assert.equal(rechazo(situaciones({ data })[0]), 'clave_invalida')
  delete data.opciones[0].consecuencia
  assert.equal(situaciones({ data })[0].error, 'escenario_incompleto')
})
test('el juez admite paráfrasis y detiene la evaluación si discrepa de etiquetas humanas', async () => {
  const c = { material: 'Inspeccione el casco.', pregunta: p, aceptada: true }
  const juez = crearJuez(
    {
      complete: async (req) => {
        assert.equal(req.timeoutMs, 30000)
        assert.ok(!req.messages[1].content.includes('aceptada'))
        return {
          content: JSON.stringify({ fidelidad: true, correcta: true, unica: true, claridad: true }),
        }
      },
    },
    'prueba',
  )
  assert.equal(await juez(c, p), null)
  assert.equal((await calibrar([c, { ...c, aceptada: false }], juez)).aprobada, false)
  await assert.rejects(calibrar([c], juez))
})
test('los seis flujos usan las operaciones de la app y limitan cada llamada', async () => {
  const r = {
    titulo: 'Prueba',
    material: 'Texto',
    preguntasEsperadas: [p],
    cantidad: 1,
    video: { duracionSegundos: 240, segmentos: [{ inicioSeg: 0, finSeg: 240, texto: 'Texto' }] },
  }
  const operaciones = []
  for (const [, , generar] of flujos(r)) {
    await assert.rejects(
      generar(async (req) => {
        assert.ok(req.timeoutMs > 0)
        assert.equal(req.messages[0].role, 'system')
        operaciones.push(req.operacion)
        throw Error('sin red')
      }),
      /sin red/,
    )
  }
  assert.deepEqual(operaciones, [
    'GENERAR_CAPACITACION',
    'GENERAR_CAPACITACION',
    'GENERAR_PAQUETE_CAPACITACION',
    'REGENERAR_PREGUNTA',
    'REGENERAR_PREGUNTA',
    'REGENERAR_PREGUNTA',
    'GENERAR_ESCENARIO',
    'GENERAR_CAPSULAS',
  ])
})

test('los seis flujos procesan respuestas con sus contratos reales sin AWS', async () => {
  const { createRequire } = await import('node:module')
  const { salidaEjemplo } = createRequire(import.meta.url)(
    '../src/capacitaciones/propuesta-ia.ejemplos.ts',
  )
  const ficha = {
    titulo: 'Inducción en seguridad',
    descripcion: 'Identificación de peligros',
    categoria: 'SST',
    duracionMinutos: 15,
  }
  const propuesta = JSON.parse(
    salidaEjemplo({ ...ficha, notaMinima: 11, intentos: 1 }, 'valido', false, {
      todosLosMinijuegos: true,
    }),
  )
  const decision = propuesta.juegos.find(
    (x) => x.contenido.templateId === 'decision_scenario',
  ).contenido

  const pregunta = propuesta.capsulas[0].questions[0]
  const sourceReference = { videoTimestampStart: 0, videoTimestampEnd: 240 }
  const capsulas = {
    capsulas: [
      {
        ...propuesta.capsulas[0],
        sourceReference,
        questions: [{ ...pregunta, videoSecond: 120, sourceReference }],
      },
    ],
  }
  const paquete = {
    resumen: 'Resumen del tema',
    capsulas: [
      {
        materialId: '00000000-0000-4000-8000-000000000001',
        titulo: ficha.titulo,
        resumen: ficha.descripcion,
        diapositivas: { desde: 1, hasta: 1 },
        preguntas: [{ ...pregunta, sourceReference: { slideNumber: 1 } }],
      },
    ],
    juegos: [],
    escenarios: [],
  }
  const multiple = {
    ...pregunta,
    type: 'OPCION_MULTIPLE',
    options: [...pregunta.options, { id: 'otra', text: 'Otra correcta' }],
    correctOptionIds: [...pregunta.correctOptionIds, 'otra'],
  }
  const verdadero_falso = {
    ...pregunta,
    type: 'VERDADERO_FALSO',
    options: [
      { id: 'v', text: 'Verdadero' },
      { id: 'f', text: 'Falso' },
    ],
    correctOptionIds: ['v'],
  }
  const respuestas = {
    ficha,
    propuesta,
    paquete,
    pregunta,
    multiple,
    verdadero_falso,
    decision,
    capsulas,
  }
  const r = {
    titulo: ficha.titulo,
    material: 'Texto',
    paginas: 1,
    preguntasEsperadas: [p],
    cantidad: 1,
    video: { duracionSegundos: 240, segmentos: [{ inicioSeg: 0, finSeg: 240, texto: 'Texto' }] },
  }
  for (const [nombre, , generar] of flujos(r)) {
    let juegos = []
    const items = await generar(
      async () => JSON.stringify(respuestas[nombre]),
      (lista) => {
        juegos = lista
      },
    )
    if (nombre === 'propuesta') {
      assert.equal(juegos.length, 5)
      for (const juego of juegos) assert.equal(rechazo(juego), null, juego.templateId)
    }
    assert.ok(items.length, nombre)
    if (nombre !== 'ficha')
      assert.ok(
        items.every((item) => !item.error && !rechazo(item)),
        nombre,
      )
  }
})

test('la revisión humana corresponde al curso y pregunta vigentes', async () => {
  const { casosRevision, vincularCalibracion } = await import('./evaluacion-ia/real.mjs')
  const refs = await cargarReferencias()
  const pendientes = await casosRevision(refs)
  assert.ok(pendientes.every((p) => p.aceptada === null))
  await assert.rejects(vincularCalibracion(refs, pendientes))
  const muestra = pendientes.map(({ id, sha256 }, i) => ({ id, sha256, aceptada: i % 2 === 0 }))
  const vinculadas = await vincularCalibracion(refs, muestra)
  assert.equal(vinculadas.length, 10)
  assert.equal(vinculadas[5].material, refs[5].material)
  muestra[3].sha256 = 'version_anterior'
  await assert.rejects(vincularCalibracion(refs, muestra))
})

test('selección múltiple exige claves únicas y al menos una opción incorrecta', () => {
  const m = {
    ...p,
    type: 'OPCION_MULTIPLE',
    options: [...p.options, { id: 'c', text: 'Otra' }, { id: 'd', text: 'Ninguna' }],
    correctOptionIds: ['a', 'b'],
  }
  assert.equal(rechazo(m), null)
  for (const ids of [['a'], ['a', 'a'], ['a', 'b', 'c', 'd'], ['a', 'x']])
    assert.ok(rechazo({ ...m, correctOptionIds: ids }))
  assert.ok(rechazo({ ...p, type: 'VERDADERO_FALSO' }))
  assert.equal(
    rechazo({
      ...p,
      type: 'VERDADERO_FALSO',
      options: [
        { id: 'a', text: 'Falso' },
        { id: 'b', text: 'Verdadero' },
      ],
    }),
    null,
  )
})

test('las cinco plantillas tienen controles propios y los faltantes no se compensan', async () => {
  const { casosRevision, evaluarJuegos } = await import('./evaluacion-ia/real.mjs')
  const ejemplos = await casosRevision(await cargarReferencias())
  const juegos = ejemplos.map((c) => c.pregunta).filter((p) => p.templateId)
  assert.equal(juegos.length, 5)
  const cambios = {
    drag_drop_blocks: (d) => d.steps.pop(),
    true_false: (d) => {
      d.opciones[0].texto = 'Quizá'
    },
    classify_blocks: (d) => {
      for (const i of d.items) i.correctaId = '1'
    },
    match_pairs: (d) => {
      d.items[0].correctaId = d.items[1].correctaId
    },
    decision_scenario: (d) => {
      delete d.opciones[0].consecuencia
    },
  }
  for (const j of juegos) {
    const copia = structuredClone(j)
    cambios[j.templateId](copia.data)
    assert.ok(rechazo(copia), j.templateId)
  }
  const filas = await evaluarJuegos({ servicio: 'propuesta' }, [juegos[0]], 'drag_drop_blocks', ok)
  assert.equal(filas.find((f) => f.servicio === 'juego_drag_drop_blocks').motivos.faltante, 1)
  assert.equal(filas[0].origen, 'propuesta')
})

test('las propuestas solicitan el ejemplo real de cada juego y las metas no se mezclan', async () => {
  const refs = await cargarReferencias()
  let total = 0,
    llamadas = 0
  for (const r of refs) {
    for (const [servicio, n, generar] of flujos(r)) {
      if (!['ficha', 'capsulas'].includes(servicio)) total += n
      if (servicio === 'propuesta') {
        await assert.rejects(
          generar(async (req) => {
            const sistema = req.messages[0].content
            assert.ok(sistema.includes(JSON.stringify(r.juegoEsperado)))
            const { iconosJuego } = await import('@apollo/schemas')
            assert.ok(sistema.includes(iconosJuego.join(', ')))
            assert.equal(req.messages[1].content, r.temaPropuesta)
            llamadas++
            throw Error('sin red')
          }),
          /sin red/,
        )
      }
    }
  }
  assert.equal(llamadas, 10)
  assert.equal(total, 100)
})

test('un fallo de generación no borra la otra pregunta del mismo tipo', async () => {
  const r = (await cargarReferencias())[0]
  const [, , generar] = flujos(r).find(([s]) => s === 'verdadero_falso')
  let llamadas = 0
  const errores = []
  const datos = await generar(
    async () => {
      if (++llamadas === 1) throw new DOMException('', 'TimeoutError')
      return JSON.stringify({
        id: 'p',
        type: 'VERDADERO_FALSO',
        questionText: 'La cubierta protege el hueco.',
        options: [
          { id: 'v', text: 'Verdadero' },
          { id: 'f', text: 'Falso' },
        ],
        correctOptionIds: ['v'],
        explanation: 'La cubierta protege la abertura.',
      })
    },
    null,
    (e) => errores.push(e),
  )
  assert.equal(errores[0].name, 'TimeoutError')
  assert.equal(datos.length, 1)
})

test('las plantillas se informan aparte y una regresión bloquea aunque las preguntas pasen', async () => {
  const { plantillas } = await import('./evaluacion-ia/reglas.mjs')
  const servicios = [
    'ficha',
    'propuesta',
    'paquete',
    'pregunta',
    'multiple',
    'verdadero_falso',
    'decision',
    'capsulas',
    ...plantillas.map((t) => 'juego_' + t),
  ]
  const informe = {
    real: true,
    calibracion: { aprobada: true },
    resultados: servicios.map((servicio) => ({
      id: servicio.startsWith('juego_') && servicio !== 'juego_match_pairs' ? servicio : 'sst-01',
      origen: servicio.startsWith('juego_') ? 'propuesta' : undefined,
      servicio,
      solicitadas: 2,
      generadas: 2,
      aceptadas: 2,
      errores: 0,
    })),
  }
  assert.ok(calcularInforme(informe).permitePublicar)
  informe.resultados.at(-1).aceptadas = 1
  const salida = calcularInforme(informe)
  assert.equal(salida.preguntas.porcentaje, 100)
  assert.equal(salida.juegos.porcentaje, 90)
  assert.equal(salida.permitePublicar, false)
})

test('el catálogo compartido rechaza iconos inventados y los conserva para el juez', async () => {
  const { casosRevision } = await import('./evaluacion-ia/real.mjs')
  const muestras = await casosRevision(await cargarReferencias())
  const juegos = muestras.map((c) => c.pregunta).filter((p) => p.templateId)
  assert.equal(juegos.length, 5)
  for (const j of juegos) {
    const elementos = j.data.steps ?? j.data.opciones
    assert.ok(elementos.some((e) => e.icono))
    if (j.templateId === 'decision_scenario')
      assert.equal(situaciones(j)[0].options[0].icono, elementos[0].icono)
    elementos[0].icono = 'truck'
    assert.equal(rechazo(j), 'icono_invalido')
  }
})

test('la propuesta necesita 80 % propio y un juego, sin importar las demás generaciones', async () => {
  const { calidadPropuestas } = await import('./evaluacion-ia.mjs')
  const preguntas = {
    id: 'a',
    servicio: 'propuesta',
    generadas: 4,
    solicitadas: 4,
    aceptadas: 3,
    errores: 0,
  }
  const juego = {
    id: 'a',
    origen: 'propuesta',
    servicio: 'juego_true_false',
    generadas: 1,
    solicitadas: 1,
    aceptadas: 1,
    errores: 0,
  }
  const otra = { ...juego, id: 'b' }
  const [p] = calidadPropuestas([preguntas, juego, otra])
  assert.equal(p.porcentaje, 80)
  assert.equal(p.cumple, true)
  assert.equal(calidadPropuestas([preguntas, { ...juego, aceptadas: 0 }])[0].cumple, false)
  assert.equal(calidadPropuestas([{ ...preguntas, aceptadas: 4 }, otra])[0].cumple, false)
  assert.equal(calidadPropuestas([preguntas, { ...juego, errores: 1 }])[0].porcentaje, null)
})

test('DEF-5027: el modo real rechaza las 10 referencias ficticias', () => {
  const falsas = Array.from({ length: 10 }, (_, i) => ({ id: `ht16-${i + 1}`, real: false }))
  assert.throws(() => verificarConjuntoReal(falsas), /reales|ficticias/)
  assert.throws(() => verificarConjuntoReal([]), /exactamente 10/)
  const reales = Array.from({ length: 10 }, (_, i) => ({ id: `real-${i + 1}`, real: true }))
  assert.equal(verificarConjuntoReal(reales), true)
})

test('DEF-5026: cuenta faltantes, extras y malformadas por curso sin compensarlas', async () => {
  const extra = await calificar(
    [p, { ...p, questionText: '¿Cuándo se usa?', explanation: '' }],
    1,
    ok,
  )
  const falta = await calificar([], 2, ok)
  const total = resumen([extra, falta])
  assert.equal(total.evaluadas, 4)
  assert.equal(total.rechazadas, 3)
  assert.equal(total.malformadas, 1)
  assert.equal(total.excedentes, 1)
  assert.equal(total.faltantes, 2)
  assert.equal(total.porcentajeEvaluadas, 25)
  assert.equal(total.cumple, false)
})
test('DEF-5025: entrega las respuestas alternativas al juez de la aplicación', async () => {
  const refs = await cargarReferencias()
  const alternativas = ['Ajustar la plataforma a la altura de la tarea']
  refs[3].preguntasEsperadas[0].respuestasAceptadas = alternativas
  const curso = conjunto.parse(refs)[3]
  const juez = crearJuez(
    {
      complete: async ({ messages }) => {
        assert.deepEqual(
          JSON.parse(messages[1].content).ejemplos[0].respuestasAceptadas,
          alternativas,
        )
        return {
          content: JSON.stringify({ fidelidad: true, correcta: true, unica: true, claridad: true }),
        }
      },
    },
    'prueba',
  )
  assert.equal(
    await juez(curso, {
      ...p,
      questionText: '¿Cómo reducir el alcance por encima de la cabeza?',
      options: [
        { id: 'a', text: alternativas[0] },
        { id: 'b', text: 'Tirar con más fuerza' },
      ],
    }),
    null,
  )
})
