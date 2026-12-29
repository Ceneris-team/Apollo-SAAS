import assert from 'node:assert/strict'
import test from 'node:test'
import {
  CapsulaTeoriaSchema,
  ClasificacionSchema,
  ElementoSchema,
  EmparejarSchema,
  ErrorGeneracionInvalida,
  EscenarioSchema,
  JuegoSchema,
  OrdenSchema,
  PaqueteCapacitacionIaSchema,
  PreguntaSchema,
  PuntajeSchema,
  VerdaderoFalsoSchema,
  fichaCapacitacionIaSchema,
  espaciosImagenJuegoSchema,
  generarValidado,
  getEvaluationSchema,
  getGameContractSchema,
  idsEvaluacionRegistrada,
  normalizeEvaluationContent,
  propuestaCursoIaSchema,
  validarJuegoAutor,
  validarEspaciosImagenPendientes,
  gameContractSchema,
  publicEvaluationContent,
  evaluateGame,
  seleccionSchema,
  seleccionPublicaSchema,
  type Juego,
} from './index.js'

const elemento = (indice: number) => ({ id: `item-${indice}`, texto: `Elemento ${indice}` })
const elementos = (total: number) => Array.from({ length: total }, (_, i) => elemento(i + 1))

test('HU-30: valida identificadores únicos y descripciones de las fotos pendientes', () => {
  const espacio = { id: 'foto-1', descripcion: 'Foto de un puesto ordenado.' }
  assert.deepEqual(espaciosImagenJuegoSchema.parse([espacio]), [espacio])
  assert.equal(espaciosImagenJuegoSchema.safeParse([espacio, espacio]).success, false)
  assert.equal(
    espaciosImagenJuegoSchema.safeParse([{ ...espacio, descripcion: '  ' }]).success,
    false,
  )
  const contratoIa = gameContractSchema.superRefine(validarEspaciosImagenPendientes)
  const contenido = {
    templateId: 'drag_drop_blocks',
    version: '1.0',
    espaciosImagen: [espacio],
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {},
  }
  assert.equal(contratoIa.safeParse(contenido).success, true)
  const conFoto = { ...contenido, assets: { 'foto-1': '/fotos/puesto.png' } }
  assert.equal(contratoIa.safeParse(conFoto).success, false)
  assert.equal(gameContractSchema.safeParse(conFoto).success, true)
})

test('DEF-5016: conserva las imágenes a ambos lados al mezclar y publicar las parejas', () => {
  const opciones = [
    { id: 'a', texto: 'Casco', imagenUrl: '/favicon.svg' },
    { id: 'b', texto: 'Guantes' },
    { id: 'c', texto: 'Gafas' },
  ]
  const juego = validarJuegoAutor({
    templateId: 'match_pairs',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones,
      items: opciones.map(({ id }, i) => ({
        id: 'pieza-' + id,
        texto: ['Cabeza', 'Manos', 'Ojos'][i],
        ...(i === 0 && { imagenUrl: '/apollo-logo.webp' }),
        opcionesIds: opciones.map((o) => o.id),
        correctaId: id,
        explanation: 'Protección adecuada',
      })),
    },
  })
  const publico = seleccionPublicaSchema.parse(publicEvaluationContent(juego)).data
  assert.equal(publico.items.find((p) => p.id === 'pieza-a')?.imagenUrl, '/apollo-logo.webp')
  for (const opcion of opciones)
    assert.deepEqual(
      publico.opciones.find((p) => p.id === opcion.id),
      opcion,
    )
  assert.ok(publico.items.every((p) => !('correctaId' in p) && !('explanation' in p)))
})

function juegoSeleccion(templateId: string, n: number, m: number, segundos?: number) {
  const base = {
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
  }
  const opciones = Array.from({ length: m }, (_, i) => ({
    id: `o${i}`,
    texto: templateId === 'true_false' ? ['Verdadero', 'Falso'][i] : `Opción ${i}`,
  }))
  return {
    ...base,
    templateId,
    data: {
      opciones,
      items: Array.from({ length: n }, (_, i) => ({
        id: `i${i}`,
        texto: `Elemento ${i}`,
        correctaId: opciones[i % m].id,
        opcionesIds: opciones.map((o) => o.id),
        explanation: 'Motivo',
      })),
      ...(segundos ? { segundos } : {}),
    },
  }
}

test('DEF-5020: la propuesta IA valida los cinco juegos con las reglas de autoría', () => {
  const propuesta = (contenidos: unknown[]) =>
    propuestaCursoIaSchema.safeParse({
      ficha: {
        titulo: 'Seguridad',
        descripcion: 'Prevención',
        categoria: 'SST',
        duracionMinutos: 10,
        intentos: 1,
      },
      capsulas: [
        {
          title: 'Inicio',
          sourceReference: {},
          summaryText: 'Repaso',
          questions: [],
          scenarios: [],
        },
      ],
      juegos: contenidos.map((contenido) => ({ titulo: 'Práctica', contenido })),
    })
  const decision = juegoSeleccion('decision_scenario', 1, 2)
  const valido = propuesta([
    juegoSeleccion('match_pairs', 3, 3),
    juegoSeleccion('classify_blocks', 4, 2),
    juegoSeleccion('true_false', 5, 2, 20),
    {
      templateId: 'drag_drop_blocks',
      version: '1.0',
      config: decision.config,
      data: { steps: elementos(3).map((paso) => ({ ...paso, explanation: 'Motivo' })) },
    },
    {
      ...decision,
      data: {
        ...decision.data,
        opciones: decision.data.opciones.map((o) => ({ ...o, consecuencia: 'Resultado' })),
      },
    },
  ])
  assert.ok(valido.success, valido.error?.message)
  assert.equal(valido.data.juegos[4].contenido.version, '1.1')

  const siNo = juegoSeleccion('true_false', 5, 2, 20)
  siNo.data.opciones[0].texto = 'Sí'
  siNo.data.opciones[1].texto = 'No'
  for (const contenido of [
    juegoSeleccion('match_pairs', 2, 2),
    juegoSeleccion('match_pairs', 9, 9),
    juegoSeleccion('classify_blocks', 3, 2),
    juegoSeleccion('classify_blocks', 13, 4),
    juegoSeleccion('classify_blocks', 5, 5),
    juegoSeleccion('true_false', 4, 2, 20),
    juegoSeleccion('true_false', 16, 2, 20),
    juegoSeleccion('true_false', 5, 2),
    siNo,
  ]) {
    assert.throws(() => validarJuegoAutor(contenido))
    const resultado = propuesta([contenido])
    assert.ok(!resultado.success, JSON.stringify(contenido))
    assert.deepEqual(resultado.error.issues[0].path.slice(0, 4), ['juegos', 0, 'contenido', 'data'])
  }
})

test('HU-36, HU-38 y HU-39: la autoría exige las cantidades y el reloj definidos en Jira', () => {
  for (const [tipo, n, m, segundos] of [
    ['match_pairs', 3, 3],
    ['match_pairs', 8, 8],
    ['classify_blocks', 4, 2],
    ['classify_blocks', 12, 4],
    ['true_false', 5, 2, 20],
    ['true_false', 15, 2, 120],
  ] as const)
    assert.doesNotThrow(() => validarJuegoAutor(juegoSeleccion(tipo, n, m, segundos)))
  const imagenes = juegoSeleccion('match_pairs', 3, 3)
  const repetidas = {
    ...imagenes,
    data: {
      ...imagenes.data,
      items: imagenes.data.items.map((item) => ({ ...item, imagenUrl: '/misma.png' })),
    },
  }
  assert.throws(() => validarJuegoAutor(repetidas), /pieza ya existe/)
})

const clasificacion = {
  tipo: 'clasificacion',
  columnas: elementos(2),
  tarjetas: elementos(4).map((tarjeta, i) => ({
    ...tarjeta,
    columnaId: i % 2 === 0 ? 'item-1' : 'item-2',
  })),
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

const nodo = (id: string, ...destinos: string[]) => ({
  id,
  texto: `Nodo ${id}`,
  opciones: destinos.map((siguienteNodoId) => ({ texto: 'Continuar', siguienteNodoId })),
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
    const tarjetas = elementos(total).map((tarjeta, i) => ({
      ...tarjeta,
      columnaId: i % 2 === 0 ? 'item-1' : 'item-2',
    }))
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
    const pares = elementos(total).map(({ id, texto }) => ({
      ...emparejar.pares[0],
      id,
      izquierda: { tipo: 'texto', texto },
      derecha: { tipo: 'imagen', url: `https://example.org/${id}.png` },
    }))
    assert.equal(EmparejarSchema.safeParse({ ...emparejar, pares }).success, total === 8)
  }
  const pares = [
    { ...emparejar.pares[0], derecha: { tipo: 'imagen', texto: 'No es una URL' } },
    ...emparejar.pares.slice(1),
  ]
  assert.equal(EmparejarSchema.safeParse({ ...emparejar, pares }).success, false)
})

test('rechaza una columna vacía, pares repetidos y escenarios sin decisiones', () => {
  const tarjetas = clasificacion.tarjetas.map((tarjeta) => ({ ...tarjeta, columnaId: 'item-1' }))
  const pares = [...emparejar.pares.slice(0, 2), { ...emparejar.pares[0], id: 'otro' }]
  for (const [schema, juego, ruta] of [
    [ClasificacionSchema, { ...clasificacion, tarjetas }, ['columnas', 1]],
    [EmparejarSchema, { ...emparejar, pares }, ['pares', 2, 'izquierda']],
    [EscenarioSchema, { ...escenario, nodos: [nodo('inicio')] }, ['nodos', 0, 'opciones']],
  ] as const) {
    for (const esquema of [schema, JuegoSchema]) {
      const resultado = esquema.safeParse(juego)
      assert.equal(resultado.success, false)
      assert.ok(
        resultado.error.issues.some(({ path }) => JSON.stringify(path) === JSON.stringify(ruta)),
      )
    }
  }
})

test('emparejar rechaza piezas repetidas de forma independiente aunque sus IDs sean distintos', () => {
  const [primero, segundo, tercero] = emparejar.pares
  for (const [lado, par] of [
    ['izquierda', { ...segundo, izquierda: { tipo: 'texto', texto: '  ELEMENTO   1  ' } }],
    [
      'derecha',
      {
        ...segundo,
        derecha: {
          ...primero.derecha,
          url: 'https://EXAMPLE.org/item-1.png',
          textoAlternativo: 'Otro texto',
        },
      },
    ],
  ] as const) {
    const resultado = JuegoSchema.safeParse({ ...emparejar, pares: [primero, par, tercero] })
    assert.equal(resultado.success, false)
    assert.deepEqual(resultado.error.issues[0].path, ['pares', 1, lado])
  }
  assert.equal(
    EmparejarSchema.safeParse({
      ...emparejar,
      pares: [primero, { ...segundo, derecha: { tipo: 'imagen', url: 'inválida' } }, tercero],
    }).success,
    false,
  )
})

test('escenario exige dos opciones desde el propio inicio aunque un nodo posterior tenga dos', () => {
  const nodos = [nodo('inicio', 'medio'), nodo('medio', 'fin1', 'fin2'), nodo('fin1'), nodo('fin2')]
  const resultado = JuegoSchema.safeParse({ ...escenario, nodos })
  assert.equal(resultado.success, false)
  assert.deepEqual(resultado.error.issues[0].path, ['nodos', 0, 'opciones'])
})

test('contratos versionados rechazan piezas duplicadas y clasificación sin asignar todas las columnas', () => {
  const datos = {
    templateId: 'match_pairs',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones: [
        { id: 'a', texto: 'Casco' },
        { id: 'b', texto: 'Guantes' },
      ],
      items: [
        {
          id: 'i1',
          texto: 'Cabeza',
          opcionesIds: ['a', 'b'],
          correctaId: 'a',
          explanation: 'Motivo',
        },
        {
          id: 'i2',
          texto: 'Manos',
          opcionesIds: ['a', 'b'],
          correctaId: 'b',
          explanation: 'Motivo',
        },
      ],
    },
  }
  const publicar = (juego: typeof datos) => ({
    ...juego,
    data: {
      ...juego.data,
      items: juego.data.items.map(({ correctaId: _id, explanation: _exp, ...item }) => item),
    },
  })
  assert.equal(seleccionSchema.safeParse(datos).success, true)
  for (const juego of [
    {
      ...datos,
      data: { ...datos.data, opciones: [datos.data.opciones[0], { id: 'b', texto: ' CASCO ' }] },
    },
    {
      ...datos,
      data: {
        ...datos.data,
        items: [datos.data.items[0], { ...datos.data.items[1], texto: ' cabeza ' }],
      },
    },
  ]) {
    assert.equal(seleccionSchema.safeParse(juego).success, false)
    assert.equal(seleccionPublicaSchema.safeParse(publicar(juego)).success, false)
  }
  const clasificar = { ...datos, templateId: 'classify_blocks' }
  assert.equal(seleccionSchema.safeParse(clasificar).success, true)
  const clasificacionSinCobertura = {
    ...clasificar,
    data: {
      ...clasificar.data,
      items: clasificar.data.items.map((item) => ({ ...item, correctaId: 'a' })),
    },
  }
  assert.equal(seleccionSchema.safeParse(clasificacionSinCobertura).success, false)
  assert.deepEqual(idsEvaluacionRegistrada(clasificacionSinCobertura), ['i1', 'i2'])
  const publico = publicar(clasificar)
  assert.equal(
    seleccionPublicaSchema.safeParse({
      ...publico,
      data: { ...publico.data, items: publico.data.items.slice(0, 1) },
    }).success,
    false,
  )
})

test('CP-374: cada defecto activa el reintento y bloquea la persistencia tras dos salidas inválidas', async () => {
  const casos = [
    {
      ...emparejar,
      pares: [emparejar.pares[0], { ...emparejar.pares[0], id: 'repetido' }, emparejar.pares[2]],
    },
    { ...escenario, nodos: [nodo('inicio')] },
    {
      ...clasificacion,
      tarjetas: clasificacion.tarjetas.map((tarjeta) => ({ ...tarjeta, columnaId: 'item-1' })),
    },
  ]
  for (const juego of casos) {
    const generar = test.mock.fn<(correcciones?: string) => Promise<string>>(async () =>
      JSON.stringify(juego),
    )
    const guardar = test.mock.fn()
    await assert.rejects(generarValidado(generar).then(guardar), ErrorGeneracionInvalida)
    assert.equal(generar.mock.callCount(), 2)
    assert.ok(generar.mock.calls[1].arguments[0])
    assert.equal(guardar.mock.callCount(), 0)
  }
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

test('APO-394: las 6 plantillas comparten el mismo contrato entre worker, API y motor', () => {
  assert.equal(getGameContractSchema, getEvaluationSchema)
  const seleccionBase = (
    templateId: 'classify_blocks' | 'match_pairs' | 'true_false' | 'decision_scenario',
  ) => ({
    templateId,
    version: '1.0' as const,
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones: [
        {
          id: 'op-1',
          texto: templateId === 'true_false' ? 'Verdadero' : 'Opción 1',
          ...(templateId === 'decision_scenario' ? { consecuencia: 'Consecuencia 1.' } : {}),
        },
        {
          id: 'op-2',
          texto: templateId === 'true_false' ? 'Falso' : 'Opción 2',
          ...(templateId === 'decision_scenario' ? { consecuencia: 'Consecuencia 2.' } : {}),
        },
      ],
      items: [
        {
          id: 'item-1',
          texto: 'Primera consigna',
          opcionesIds: ['op-1', 'op-2'],
          correctaId: 'op-1',
          explanation: 'Explicación de la consigna.',
        },
        ...(templateId === 'classify_blocks' || templateId === 'match_pairs'
          ? [
              {
                id: 'item-2',
                texto: 'Segunda consigna',
                opcionesIds: ['op-1', 'op-2'],
                correctaId: 'op-2',
                explanation: 'Segunda explicación.',
              },
            ]
          : []),
      ],
    },
  })

  const casos = [
    {
      contenido: {
        templateId: 'drag_drop_blocks' as const,
        version: '1.0' as const,
        config: { pointsPerHit: 1, passingScore: 3, requireCompletion: true },
        data: {
          steps: [
            { id: 'p1', texto: 'Paso 1', explanation: 'Explicación 1.' },
            { id: 'p2', texto: 'Paso 2', explanation: 'Explicación 2.' },
            { id: 'p3', texto: 'Paso 3', explanation: 'Explicación 3.' },
          ],
        },
      },
      respuesta: ['p1', 'p2', 'p3'],
    },
    {
      contenido: {
        templateId: 'document_viewer' as const,
        version: '1.0' as const,
        assets: { guia: '/guia.pdf' },
        config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
        data: { title: 'Guía', documentAsset: 'guia', pages: 2 },
      },
      respuesta: { lastPage: 2 },
    },
    {
      contenido: seleccionBase('classify_blocks'),
      respuesta: [
        { itemId: 'item-1', opcionId: 'op-1' },
        { itemId: 'item-2', opcionId: 'op-2' },
      ],
    },
    {
      contenido: seleccionBase('match_pairs'),
      respuesta: [
        { itemId: 'item-1', opcionId: 'op-1' },
        { itemId: 'item-2', opcionId: 'op-2' },
      ],
    },
    {
      contenido: seleccionBase('true_false'),
      respuesta: [{ itemId: 'item-1', opcionId: 'op-1' }],
    },
    {
      contenido: seleccionBase('decision_scenario'),
      respuesta: [{ itemId: 'item-1', opcionId: 'op-1' }],
    },
  ]

  for (const { contenido, respuesta } of casos) {
    const ref = { templateId: contenido.templateId, version: contenido.version }
    const contrato = getGameContractSchema(ref)
    assert.ok(contrato, `Falta contrato para ${ref.templateId}:${ref.version}`)
    const valido = contrato.parse(contenido)
    const normalizado = normalizeEvaluationContent(valido)
    assert.ok(publicEvaluationContent(normalizado))
    const espaciosImagen = [{ id: 'foto-1', descripcion: 'Foto de apoyo para el juego.' }]
    const borrador = normalizeEvaluationContent({ ...valido, espaciosImagen })
    assert.deepEqual(borrador.espaciosImagen, espaciosImagen)
    assert.equal(publicEvaluationContent(borrador).espaciosImagen, undefined)
    const evaluado = evaluateGame(normalizado, respuesta)
    assert.equal(evaluado.passed, true)
    const imposible = contrato.safeParse({
      ...contenido,
      config: { ...contenido.config, passingScore: evaluado.maxScore + 1 },
    })
    assert.equal(imposible.success, false)
    if (!imposible.success) {
      assert.ok(
        imposible.error.issues.some(
          ({ path, message }) =>
            path.join('.') === 'config.passingScore' && message.includes(String(evaluado.maxScore)),
        ),
      )
    }
  }

  const parcial = seleccionBase('true_false')
  parcial.data.items.push({
    id: 'item-2',
    texto: 'Segunda afirmación',
    opcionesIds: ['op-1', 'op-2'],
    correctaId: 'op-2',
    explanation: 'Explicación de la segunda afirmación.',
  })
  const respuestaParcial = [
    { itemId: 'item-1', opcionId: 'op-1' },
    { itemId: 'item-2', opcionId: null },
  ]
  const evaluacion = evaluateGame(normalizeEvaluationContent(parcial), respuestaParcial)
  assert.equal(evaluacion.score, 1)
  assert.equal(evaluacion.maxScore, 2)
  assert.equal(evaluacion.passed, false)
  assert.equal(
    evaluateGame(
      normalizeEvaluationContent({
        ...parcial,
        config: { ...parcial.config, requireCompletion: false },
      }),
      respuestaParcial,
    ).passed,
    true,
  )

  assert.throws(
    () => normalizeEvaluationContent({ ...casos[0].contenido, templateId: 'plantilla_nueva' }),
    (error: unknown) =>
      error instanceof Error &&
      error.message.includes('plantilla_nueva') &&
      casos.every(({ contenido }) => error.message.includes(`${contenido.templateId}:1.0`)),
  )
})
