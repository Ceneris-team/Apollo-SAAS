// QA HU-24 (APO-116) · CP-620 a CP-634 por HTTP contra la API compilada y PostgreSQL real. Solo se simulan la transcripción (datos) y la respuesta de la IA.
// node apps/api/node_modules/jest/bin/jest.js --config qa/apollo/scripts/qa_hu24.jest.json --runInBand
const { sql, cerrar, sesion, pide, guion, llamadas, frases, curso, generar, capsulas, preguntas, creditos, tramos, capsula, pregunta, id } = require('./qa_hu24_lib.cjs')
let a
// Cada propuesta cuesta 100 créditos: el límite alto evita que la propia suite agote el plan.
beforeAll(async () => { await sql('update empresas set limite_creditos_ia=10000000'); a = await sesion('admin.a') })
afterAll(cerrar)
const cortes = (...t) => t.slice(1).map((f, i) => capsula(i + 1, t[i], f))
/** La IA insiste con la misma propuesta en el reintento. */
const insiste = async caps => guion({ capsulas: caps }, { capsulas: caps })
/** Rechazo esperado: 502 en español, sin cápsulas ni preguntas y con el crédito devuelto. */
const rechazada = async (dur, caps, segs) => {
  const x = await curso({ dur, segs }); await insiste(caps); const r = await generar(a, x), k = await creditos(x.m)
  expect({ estado: r.s, capsulas: (await capsulas(x.c)).length, preguntas: (await preguntas(x.c)).length, creditosNetos: k.n, intentosIA: (await llamadas()).length }).toEqual({ estado: 502, capsulas: 0, preguntas: 0, creditosNetos: 0, intentosIA: 2 }) }
const aceptada = async (dur, caps, segs) => { const x = await curso({ dur, segs }); await guion({ capsulas: caps }); const r = await generar(a, x); expect([r.s, r.msg, (await llamadas()).length]).toEqual([201, '', 1]); return { ...x, r } }
const edita = (x, n, b, k = a) => pide(k, 'PATCH', `${x.c}/capsulas/${x.r.j.capsulas[n].id}`, { version: x.r.j.version, ...b })

describe('HU-24 · Cápsulas de video con transcripción e IA simuladas', () => {
  describe('CP-620 · La IA genera cápsulas con título, resumen, pregunta y orden', () => {
    test('video de 12 min: 3 cápsulas en orden, de 3 a 5 min, con título, resumen y una pregunta cada una', async () => {
      const x = await curso({ dur: 720 }); await guion(); const r = await generar(a, x); expect(r.s).toBe(201)
      const c = await capsulas(x.c), p = await preguntas(x.c); expect(c.map(y => y.orden)).toEqual([1, 2, 3]); expect(c[0].contenido.inicioSeg).toBe(0); expect(c.at(-1).contenido.finSeg).toBe(720)
      c.forEach((y, i) => { const d = y.contenido.finSeg - y.contenido.inicioSeg; expect(d).toBeGreaterThanOrEqual(180); expect(d).toBeLessThanOrEqual(300); if (i) expect(y.contenido.inicioSeg).toBe(c[i - 1].contenido.finSeg); expect(y.titulo).toBeTruthy(); expect(y.descripcion).toBeTruthy(); expect(y.ia).toBe(true)
        const q = p.filter(z => z.capsula_id === y.id); expect(q).toHaveLength(1); expect(q[0].origen).toBe('IA'); expect(q[0].opciones.filter(o => o.correcta)).toHaveLength(1); expect(q[0].segundo).toBeGreaterThanOrEqual(y.contenido.inicioSeg); expect(q[0].segundo).toBeLessThanOrEqual(y.contenido.finSeg - 1) }) })
    test('la IA recibe la transcripción con sus tiempos y la orden de cortar en pausas o cambios de tema', async () => {
      const x = await curso({ dur: 400 }); await guion(); await generar(a, x); const [l] = await llamadas(), e = JSON.parse(l.textos[0]); expect(e.segmentos).toEqual(frases(400)); expect(e.duracionVideoSeg).toBe(400); expect(l.sistema).toMatch(/pausas o cambios de tema/) })
    test('se agregan después de las cápsulas que ya había', async () => {
      const x = await curso({ dur: 480 }); let r = await pide(a, 'POST', x.c + '/capsulas', { tipo: 'VIDEO', titulo: 'Bienvenida', materialId: x.m, inicioSeg: 0, finSeg: 30, version: 0 }); await guion(); r = await generar(a, x, { version: r.j.version }); expect(r.s).toBe(201); expect(r.j.capsulas.map(c => [c.orden, c.generadaPorIa])).toEqual([[1, false], [2, true], [3, true]]) })
    test('funciona con MOV y descuenta un solo consumo de créditos', async () => { const x = await curso({ dur: 300, ext: 'mov' }); await guion(); expect((await generar(a, x)).s).toBe(201); const k = await creditos(x.m); expect(k.k).toBe(1); expect(k.n).toBeGreaterThan(0) })
  })
  describe('CP-621 · Duración de 3 a 5 minutos por cápsula', () => {
    test('acepta 180 s y 300 s', async () => { await aceptada(480, cortes(0, 180, 480)) })
    test('rechaza 179 s', async () => { await rechazada(479, cortes(0, 179, 479)) })
    test('rechaza 301 s', async () => { await rechazada(481, cortes(0, 301, 481)) })
    test('rechaza una sola cápsula con todo el video de 8 min', async () => { await rechazada(480, cortes(0, 480)) })
  })
  describe('CP-622 · Orden y cobertura del video', () => {
    test('rechaza un hueco entre cápsulas', async () => { await rechazada(500, [capsula(1, 0, 200), capsula(2, 210, 500)]) })
    test('rechaza cápsulas solapadas', async () => { await rechazada(500, [capsula(1, 0, 250), capsula(2, 240, 500)]) })
    test('rechaza si no empieza en 0', async () => { await rechazada(500, [capsula(1, 10, 250), capsula(2, 250, 500)]) })
    test('rechaza si no llega al final', async () => { await rechazada(500, [capsula(1, 0, 250), capsula(2, 250, 490)]) })
    test('rechaza si pasa del final', async () => { await rechazada(500, [capsula(1, 0, 250), capsula(2, 250, 501)]) })
    test('rechaza cápsulas en desorden', async () => { await rechazada(500, [capsula(2, 250, 500), capsula(1, 0, 250)]) })
    test('rechaza inicio y fin invertidos', async () => { await rechazada(500, [capsula(1, 250, 0), capsula(2, 250, 500)]) })
    test('rechaza una propuesta sin cápsulas', async () => { await rechazada(500, []) })
  })
  describe('CP-623 · Título, resumen y pregunta obligatorios', () => {
    const con = f => { const c = cortes(0, 240, 480); f(c[0]); return c }
    test.each([
      ['sin título', c => delete c.title], ['título en blanco', c => (c.title = '   ')], ['título de 121 caracteres', c => (c.title = 'x'.repeat(121))], ['sin resumen', c => delete c.summaryText], ['resumen en blanco', c => (c.summaryText = '  ')], ['resumen de 1001 caracteres', c => (c.summaryText = 'x'.repeat(1001))],
      ['sin pregunta', c => (c.questions = [])], ['con dos preguntas', c => c.questions.push(pregunta(9, 100))], ['pregunta fuera de su tramo', c => (c.questions[0].videoSecond = 300)], ['pregunta en el último segundo', c => (c.questions[0].videoSecond = 240)], ['pregunta sin respuesta correcta', c => (c.questions[0].correctOptionIds = [])], ['pregunta con opciones repetidas', c => (c.questions[0].options[1].text = c.questions[0].options[0].text)], ['pregunta en blanco', c => (c.questions[0].questionText = ' ')],
    ])('rechaza %s', async (_, f) => { await rechazada(480, con(f)) })
    test('sin segundo de la pregunta: la coloca dentro del tramo', async () => { const x = await aceptada(480, con(c => delete c.questions[0].videoSecond)); expect((await preguntas(x.c))[0].segundo).toBeCloseTo(192) })
  })
  describe('CP-624 · Videos que no se pueden dividir', () => {
    test.each([[179], [301], [359]])('%i s: avisa, sin llamar a la IA ni gastar créditos', async dur => { const x = await curso({ dur }); await guion(); const r = await generar(a, x); expect(r.s).toBe(400); expect(r.msg).toMatch(/3 a 5 minutos/); expect(await llamadas()).toHaveLength(0); expect((await creditos(x.m)).k).toBe(0) })
    test.each([[180, 1], [300, 1], [360, 2], [3600, 12]])('%i s: se divide en %i', async (dur, n) => { const x = await curso({ dur }); await guion(); const r = await generar(a, x); expect(r.s).toBe(201); expect(r.j.capsulas).toHaveLength(n) })
  })
  describe('CP-625 · Los cortes caen en pausas de la transcripción', () => {
    const segs = [{ inicioSeg: 0, finSeg: 200, texto: 'Primero se revisa el arnés.' }, { inicioSeg: 205, finSeg: 290, texto: 'La línea de vida se ancla a un punto fijo.' }, { inicioSeg: 292, finSeg: 480, texto: 'Al final se guarda el equipo.' }]
    test('acepta un corte en la pausa (203 s)', async () => { await aceptada(480, cortes(0, 203, 480), segs) })
    test('rechaza o corrige un corte en mitad de una frase (250 s)', async () => { const x = await curso({ dur: 480, segs }); await insiste(cortes(0, 250, 480)); const r = await generar(a, x), t = await tramos(x.c); expect({ estado: r.s, cortesEnMitadDeFrase: t.slice(1).map(y => y[0]).filter(y => segs.some(s => y > s.inicioSeg && y < s.finSeg)) }).toEqual({ estado: expect.any(Number), cortesEnMitadDeFrase: [] }) })
  })
  describe('CP-626 · Requisitos antes de generar', () => {
    test.each([
      ['sin transcripción', { segs: null }, 409, /transcripción/], ['video sin terminar de procesar', { estadoMat: 'PROCESANDO' }, 409, /video listo/], ['un PDF', { ext: 'pdf' }, 409, /video listo/], ['duración desconocida', { meta: {} }, 409, /duración/], ['transcripción vacía', { segs: [] }, 409, /formato válido/],
      ['frase fuera del video', { segs: [{ inicioSeg: 0, finSeg: 999, texto: 'x' }] }, 409, /fuera de la duración/], ['curso en revisión', { estado: 'IN_REVIEW' }, 409, /borrador/], ['curso publicado', { estado: 'PUBLISHED' }, 409, /borrador/],
    ])('%s: avisa y no gasta créditos', async (_, o, s, m) => { const x = await curso(o); await guion(); const r = await generar(a, x); expect(r.s).toBe(s); expect(r.msg).toMatch(m); expect(await llamadas()).toHaveLength(0); expect((await creditos(x.m)).k).toBe(0) })
    test('curso observado: sí deja generar', async () => { const x = await curso({ estado: 'OBSERVED' }); await guion(); expect((await generar(a, x)).s).toBe(201) })
    test('versión vieja del recorrido: 409', async () => { const x = await curso(); const r = await generar(a, x, { version: 7 }); expect(r.s).toBe(409) })
    test('video de otro curso: 404', async () => { const x = await curso(), y = await curso(); expect((await generar(a, { c: x.c, m: y.m })).s).toBe(404) })
    test.each([['sin video', { materialId: undefined }], ['identificador mal formado', { materialId: 'abc' }], ['versión negativa', { version: -1 }], ['versión nula', { version: null }]])('%s: 400 con mensaje en español', async (_, b) => { const x = await curso(), r = await generar(a, x, b); expect(r.s).toBe(400); expect(r.msg).not.toMatch(/must|should/) })
  })
  describe('CP-627 · Fallos de la IA', () => {
    test('primera respuesta inválida y segunda válida: se guarda la segunda y la IA recibe el motivo', async () => { const x = await curso(); await guion({ capsulas: cortes(0, 100, 480) }, { capsulas: cortes(0, 240, 480) }); const r = await generar(a, x); expect(r.s).toBe(201); expect(await tramos(x.c)).toEqual([[0, 240], [240, 480]]); const l = await llamadas(); expect(l).toHaveLength(2); expect(l[1].textos[1]).toMatch(/180 y 300 segundos/); expect((await creditos(x.m)).k).toBe(1) })
    test.each([['texto que no es JSON', { texto: 'No puedo ayudarte.' }], ['límite de uso del proveedor', { error: 'ThrottlingException', codigo: 429 }], ['error interno del proveedor', { error: 'InternalServerException', codigo: 500 }]])('%s: error claro, crédito devuelto y nada guardado', async (_, g) => { const x = await curso(); await guion(g, g); const r = await generar(a, x); expect(r.s).toBe(502); expect(r.msg).toMatch(/Vuelve a intentarlo/); expect(await capsulas(x.c)).toHaveLength(0); expect((await creditos(x.m)).n).toBe(0) })
    test('sin créditos: avisa de los créditos, sin llamar a la IA', async () => { const x = await curso(); await guion(); await sql('update empresas set limite_creditos_ia=0 where id=$1', [id(1, 1)]); try { const r = await generar(a, x); expect(r.s).toBe(409); expect(r.msg).toMatch(/créditos de IA suficientes/); expect(await llamadas()).toHaveLength(0) } finally { await sql('update empresas set limite_creditos_ia=10000000 where id=$1', [id(1, 1)]) } })
    test('después de un fallo se puede volver a generar', async () => { const x = await curso(); await guion({ texto: 'x' }, { texto: 'x' }); await generar(a, x); await guion(); expect((await generar(a, x)).s).toBe(201) })
    test('si el recorrido cambia durante la generación: 409, crédito devuelto y sin cápsulas a medias', async () => { const x = await curso(); await guion({ esperaMs: 1500 }); const g = generar(a, x); await new Promise(s => setTimeout(s, 500)); const otra = await pide(a, 'POST', x.c + '/capsulas', { tipo: 'JUEGO', titulo: 'Juego', version: 0 }); expect(otra.s).toBe(201); const r = await g; expect(r.s).toBe(409); expect(await capsulas(x.c)).toHaveLength(1); expect((await creditos(x.m)).n).toBe(0) })
  })
  describe('CP-628 · Doble clic y segunda propuesta', () => {
    test('dos solicitudes a la vez: una sola propuesta y un solo consumo neto', async () => { const x = await curso(); await guion({ esperaMs: 600 }, { esperaMs: 600 }); const r = await Promise.all([generar(a, x), generar(a, x)]); expect(r.map(y => y.s).sort()).toEqual([201, 409]); expect(await capsulas(x.c)).toHaveLength(2); const y = await curso(); await guion(); await generar(a, y); expect((await creditos(x.m)).n).toBe((await creditos(y.m)).n) })
    test('segunda propuesta del mismo video: 409 con qué hacer', async () => { const x = await curso(); await guion(); const r1 = await generar(a, x), r = await generar(a, x, { version: r1.j.version }); expect(r.s).toBe(409); expect(r.msg).toMatch(/Elimínalas/) })
  })
  describe('CP-629 · Mover inicio o fin ajusta la cápsula', () => {
    test('mover el fin de la última cápsula se guarda', async () => { const x = await aceptada(540, cortes(0, 270, 540)); const r = await edita(x, 1, { finSeg: 500 }); expect(r.s).toBe(200); expect((await tramos(x.c))[1]).toEqual([270, 500]) })
    test('mover el inicio se guarda y conserva título, resumen, video y orden', async () => { const x = await aceptada(540, cortes(0, 270, 540)); const r = await edita(x, 1, { inicioSeg: 280 }); expect(r.s).toBe(200); const c = (await capsulas(x.c))[1]; expect(c).toMatchObject({ titulo: 'Parte 2: trabajo en altura', orden: 2, ia: true, contenido: { inicioSeg: 280, finSeg: 540 } }); expect(c.descripcion).toMatch(/Resumen/) })
    test('no deja cambiar el video de origen', async () => { const x = await aceptada(540, cortes(0, 270, 540)); const r = await edita(x, 0, { materialId: (await curso()).m }); expect([400, 404]).toContain(r.s) })
  })
  describe('CP-630 · Rechazo de cortes inválidos al editar', () => {
    test.each([
      ['2:59', { finSeg: 179 }, /entre 3 y 5 minutos/], ['5:01', { finSeg: 301 }, /entre 3 y 5 minutos/], ['inicio mayor que el fin', { inicioSeg: 250, finSeg: 200 }, /inicio debe ser menor/], ['inicio igual al fin', { inicioSeg: 240 }, /inicio debe ser menor/], ['fin pasado el video', { inicioSeg: 400, finSeg: 600 }, /debe estar entre/], ['inicio negativo', { inicioSeg: -1 }, /./], ['texto en vez de número', { finSeg: 'abc' }, /./], ['nulo', { finSeg: null }, /./],
    ])('%s: 400 y el corte no cambia', async (_, b, m) => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, b); expect(r.s).toBe(400); expect(r.msg).toMatch(m); expect(await tramos(x.c)).toEqual([[0, 240], [240, 480]]) })
    test('los mensajes de formato están en español', async () => { const x = await aceptada(480, cortes(0, 240, 480)); const m = []; for (const b of [{ inicioSeg: -1 }, { finSeg: 'abc' }, { finSeg: null }]) m.push((await edita(x, 0, b)).msg); expect(m.filter(y => /\bmust\b|\bshould\b/.test(y))).toEqual([]) })
    test('versión vieja: 409 y el corte no cambia', async () => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, { finSeg: 235, version: 0 }); expect(r.s).toBe(409); expect((await tramos(x.c))[0]).toEqual([0, 240]) })
  })
  describe('CP-631 · Mover un corte compartido no deja huecos ni solapes sin aviso', () => {
    // Vale cualquiera de las tres: ajustar la vecina, rechazar el corte o avisar en la respuesta.
    const revisa = async (x, r) => { const t = await tramos(x.c), saltos = t.slice(1).map((y, i) => y[0] - t[i][1]).filter(y => y); expect({ estado: r.s, aviso: r.j.aviso ?? r.j.advertencia ?? null, tramos: t, saltosSeg: saltos }).toMatchObject({ saltosSeg: [] }) }
    test('acortar el fin de la primera', async () => { const x = await aceptada(540, cortes(0, 270, 540)); await revisa(x, await edita(x, 0, { finSeg: 230 })) })
    test('alargar el fin de la primera', async () => { const x = await aceptada(540, cortes(0, 270, 540)); await revisa(x, await edita(x, 0, { finSeg: 295 })) })
  })
  describe('CP-632 · La cápsula generada conserva su pregunta y su resumen', () => {
    const suelta = async () => { const x = await aceptada(540, cortes(0, 270, 540)); return x }
    test('un corte que deja fuera la pregunta avisa con 409 y no cambia nada', async () => { const x = await suelta(); const r = await edita(x, 0, { finSeg: 200 }); expect(r.s).toBe(409); expect(r.j.codigo).toBe('PREGUNTAS_ANCLADAS'); expect((await tramos(x.c))[0]).toEqual([0, 270]) })
    test('después de «Desanclar y guardar» la cápsula sigue con una pregunta o el curso no se puede publicar', async () => {
      const x = await suelta(); await edita(x, 0, { finSeg: 200, desanclarPreguntas: true }); const c = await capsulas(x.c), sin = c.filter(() => true), p = await preguntas(x.c), vacias = sin.filter(y => !p.some(q => q.capsula_id === y.id)).length
      await sql('insert into asignaciones_capacitacion(id,capacitacion_id,puesto_id,asignado_por_id) values(gen_random_uuid(),$1,$2,$3)', [x.c, id(12, 1), id(2, 1)]); const e = await pide(a, 'POST', x.c + '/revision/enviar', {}), pub = await pide(a, 'POST', x.c + '/revision/publicar', {}), [{ estado }] = await sql('select estado from capacitaciones where id=$1', [x.c])
      expect({ capsulasSinPregunta: vacias, enviar: e.s, publicar: pub.s, estado }).not.toMatchObject({ capsulasSinPregunta: 1, estado: 'PUBLISHED' }) })
    test('no se puede guardar una cápsula generada sin resumen', async () => { const x = await suelta(), r = await edita(x, 0, { descripcion: '' }); expect({ estado: r.s, resumen: (await capsulas(x.c))[0].descripcion }).toEqual({ estado: 400, resumen: expect.any(String) }) })
    test('borrar la única pregunta de una cápsula generada se impide o bloquea la publicación', async () => {
      const x = await suelta(), p = (await preguntas(x.c))[0], [{ v }] = await sql('select version_preguntas v from capacitaciones where id=$1', [x.c]); const d = await pide(a, 'DELETE', `${x.c}/preguntas/${p.id}?version=${v}`)
      await sql('insert into asignaciones_capacitacion(id,capacitacion_id,puesto_id,asignado_por_id) values(gen_random_uuid(),$1,$2,$3)', [x.c, id(12, 1), id(2, 1)]); await pide(a, 'POST', x.c + '/revision/enviar', {}); const pub = await pide(a, 'POST', x.c + '/revision/publicar', {}), [{ estado }] = await sql('select estado from capacitaciones where id=$1', [x.c])
      expect({ borrar: d.s, publicar: pub.s, estado }).not.toMatchObject({ estado: 'PUBLISHED' }) })
  })
  describe('CP-633 · Duración exacta de 3 y 5 min con cortes decimales', () => {
    // Todos duran exactamente 180.000 o 300.000 s escritos con hasta 3 decimales.
    test.each([[200.1, 380.1], [0.7, 180.7], [66.6, 246.6], [130.3, 310.3], [33.3, 333.3], [64.1, 364.1], [100.9, 400.9], [255.7, 555.7]])('editar a %d–%d se acepta', async (i, f) => { const x = await aceptada(600, cortes(0, 300, 600)); const r = await edita(x, 0, { inicioSeg: i, finSeg: f, desanclarPreguntas: true }); expect([r.s, r.msg]).toEqual([200, '']) })
    test.each([[[0, 200.1, 380.1, 600]], [[0, 255.7, 555.7, 800]], [[0, 180.7, 360.7, 600]]])('la propuesta de la IA con cortes en %j se acepta', async t => { await aceptada(t.at(-1), cortes(...t)) })
  })
  describe('CP-634 · Roles y aislamiento entre empresas', () => {
    test.each([['sin sesión', null, null, [401]], ['trabajador', 'trab.a', 'a', [403]], ['administrador de otra empresa', 'admin.b', 'b', [403, 404]], ['supervisor que no creó el curso', 'super.b', 'a', [403, 404]]])('%s: no genera, no edita y no ve', async (_, u, e, s) => {
      const k = u && (await sesion(u, e)), x = await curso(); await guion(); const r = await generar(k, x); expect(s).toContain(r.s); expect(await capsulas(x.c)).toHaveLength(0); expect((await creditos(x.m)).k).toBe(0)
      const y = await aceptada(480, cortes(0, 240, 480)); expect(s).toContain((await edita(y, 0, { finSeg: 235 }, k)).s); expect(s).toContain((await pide(k, 'GET', y.c + '/capsulas')).s); expect((await tramos(y.c))[0]).toEqual([0, 240]) })
    test('supervisor: genera y edita en su propio curso', async () => { const k = await sesion('super.a'), x = await curso({ dueno: 4, dur: 540 }); await guion({ capsulas: cortes(0, 270, 540) }); const r = await generar(k, x); expect(r.s).toBe(201); expect((await edita({ ...x, r }, 1, { finSeg: 500 }, k)).s).toBe(200) })
    test('video de otra empresa en un curso propio: 404', async () => { const x = await curso({ empresa: 2, dueno: 2 }), y = await curso(); expect((await generar(a, { c: y.c, m: x.m })).s).toBe(404) })
  })
})
