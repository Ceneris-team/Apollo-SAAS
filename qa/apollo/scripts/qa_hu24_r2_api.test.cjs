// QA HU-24 (APO-116) · Ronda 2 · re-testing de DEF-111 a DEF-115 y riesgos del arreglo, por HTTP contra la API compilada (dev 3bc98ea) y PostgreSQL real.
// Desde R2 los cortes editados deben caer en el borde de una frase (arreglo de DEF-114): los datos usan cortes en bordes de frase (frases de 20 s).
// node apps/api/node_modules/jest/bin/jest.js --config qa/apollo/scripts/qa_hu24_r2.jest.json --runInBand
const { sql, cerrar, sesion, pide, guion, curso, generar, capsulas, preguntas, tramos, capsula, id } = require('./qa_hu24_lib.cjs')
let a
beforeAll(async () => { await sql('update empresas set limite_creditos_ia=10000000'); a = await sesion('admin.a') })
afterAll(cerrar)
const cortes = (...t) => t.slice(1).map((f, i) => capsula(i + 1, t[i], f))
const aceptada = async (dur, caps, segs) => { const x = await curso({ dur, segs }); await guion({ capsulas: caps }); const r = await generar(a, x); expect([r.s, r.msg]).toEqual([201, '']); return { ...x, r } }
const edita = (x, n, b, k = a) => pide(k, 'PATCH', `${x.c}/capsulas/${x.r.j.capsulas[n].id}`, { version: x.r.j.version, ...b })
/** Segmentos seguidos con esos bordes. */
const bordes = (...b) => b.slice(1).map((f, i) => ({ inicioSeg: b[i], finSeg: f, texto: `Frase ${i + 1}.` }))
const saltos = t => t.slice(1).map((y, i) => +(y[0] - t[i][1]).toFixed(3)).filter(y => y)

describe('Re-testing DEF-114 · CP-625 · Los cortes caen en pausas de la transcripción', () => {
  const segs = [{ inicioSeg: 0, finSeg: 200, texto: 'Primero se revisa el arnés.' }, { inicioSeg: 205, finSeg: 290, texto: 'La línea de vida se ancla a un punto fijo.' }, { inicioSeg: 292, finSeg: 480, texto: 'Al final se guarda el equipo.' }]
  test('generar: la IA propone un corte en mitad de una frase (250 s) y se rechaza o se corrige', async () => {
    const x = await curso({ dur: 480, segs }); await guion({ capsulas: cortes(0, 250, 480) }, { capsulas: cortes(0, 250, 480) }); const r = await generar(a, x), t = await tramos(x.c)
    expect({ estado: r.s, cortesEnMitadDeFrase: t.slice(1).map(y => y[0]).filter(y => segs.some(s => y > s.inicioSeg && y < s.finSeg)) }).toEqual({ estado: expect.any(Number), cortesEnMitadDeFrase: [] }) })
  test('editar: un corte en mitad de una frase se rechaza con 400 y no cambia nada', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 0, { finSeg: 290 }); expect([r.s, r.msg]).toEqual([400, expect.stringMatching(/frase de la transcripción/)]); expect(await tramos(x.c)).toEqual([[0, 280], [280, 540]]) })
  test('editar: un corte en el borde de una frase se guarda', async () => { const x = await aceptada(540, cortes(0, 280, 540)); expect((await edita(x, 0, { finSeg: 300 })).s).toBe(200) })
  test('una cápsula generada con un corte en mitad de frase se puede editar en su otro borde', async () => { const x = await aceptada(540, cortes(0, 270, 540)); const r = await edita(x, 1, { finSeg: 520 }); expect({ estado: r.s, msg: r.msg }).toEqual({ estado: 200, msg: '' }) })
})

describe('Re-testing DEF-111 · CP-631 · Mover un corte compartido ajusta la cápsula vecina', () => {
  test('acortar el fin de la primera (4:40 → 4:00): la segunda empieza en 4:00', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 0, { finSeg: 240 }); expect(r.s).toBe(200); expect(await tramos(x.c)).toEqual([[0, 240], [240, 540]]) })
  test('alargar el fin de la primera (4:40 → 5:00): la segunda empieza en 5:00, sin solape', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 0, { finSeg: 300 }); expect(r.s).toBe(200); expect(await tramos(x.c)).toEqual([[0, 300], [300, 540]]) })
  test('mover el inicio de la segunda (4:40 → 4:00): la primera termina en 4:00', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 1, { inicioSeg: 240 }); expect(r.s).toBe(200); expect(await tramos(x.c)).toEqual([[0, 240], [240, 540]]) })
  test('mover un corte del medio en 3 cápsulas ajusta solo la vecina', async () => { const x = await aceptada(720, cortes(0, 240, 480, 720)); const r = await edita(x, 1, { finSeg: 460 }); expect(r.s).toBe(200); expect(await tramos(x.c)).toEqual([[0, 240], [240, 460], [460, 720]]) })
  test('si la vecina quedaría con más de 5 min: 409 claro y no cambia nada', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 0, { finSeg: 220 }); expect([r.s, r.msg]).toEqual([409, expect.stringMatching(/cápsula siguiente/)]); expect(await tramos(x.c)).toEqual([[0, 280], [280, 540]]) })
  test('si la vecina quedaría con menos de 3 min: 409 y no cambia nada', async () => { const x = await aceptada(600, cortes(0, 300, 600)); const r = await edita(x, 1, { inicioSeg: 420, finSeg: 600 }); expect(r.s).toBe(409); expect(await tramos(x.c)).toEqual([[0, 300], [300, 600]]) })
  test('con una cápsula de juego intercalada en el recorrido, la vecina de video igual se ajusta', async () => {
    const x = await aceptada(540, cortes(0, 280, 540)); const j = await pide(a, 'POST', x.c + '/capsulas', { tipo: 'JUEGO', titulo: 'Juego', version: x.r.j.version }); expect(j.s).toBe(201)
    const r = await pide(a, 'PATCH', `${x.c}/capsulas/${x.r.j.capsulas[0].id}`, { version: j.j.version, finSeg: 240 }); expect(r.s).toBe(200); const v = (await capsulas(x.c)).filter(c => c.ia).map(c => [c.contenido.inicioSeg, c.contenido.finSeg]); expect(saltos(v)).toEqual([]) })
  test('CP-941 · la pregunta de la vecina sigue dentro de su fragmento después del ajuste', async () => {
    const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 1, { inicioSeg: 220 }); const c = await capsulas(x.c), p = await preguntas(x.c), q = p.find(y => y.capsula_id === c[0].id)
    expect({ estado: r.s, tramoPrimera: [c[0].contenido.inicioSeg, c[0].contenido.finSeg], preguntaDentro: !!q && q.segundo >= c[0].contenido.inicioSeg && q.segundo < c[0].contenido.finSeg }).toMatchObject({ preguntaDentro: true }) })
})

describe('Re-testing DEF-112 y DEF-113 · CP-632 · La cápsula generada conserva su pregunta y su resumen', () => {
  test('un corte que deja fuera su propia pregunta avisa con 409 PREGUNTAS_ANCLADAS y no cambia nada', async () => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, { finSeg: 180 }); expect([r.s, r.j.codigo]).toEqual([409, 'PREGUNTAS_ANCLADAS']); expect(await tramos(x.c)).toEqual([[0, 240], [240, 480]]) })
  test('«Desanclar y guardar» se rechaza: la cápsula conserva su pregunta', async () => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, { finSeg: 180, desanclarPreguntas: true }); expect(r.s).toBe(400); expect(r.msg).toMatch(/conservar su pregunta/); const c = await capsulas(x.c), p = await preguntas(x.c); expect(c.map(y => p.filter(q => q.capsula_id === y.id).length)).toEqual([1, 1]) })
  test('no se puede eliminar una cápsula generada (se perdería su pregunta)', async () => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await pide(a, 'DELETE', `${x.c}/capsulas/${x.r.j.capsulas[0].id}?version=${x.r.j.version}&desanclarPreguntas=true`); expect(r.s).toBe(409); expect(await capsulas(x.c)).toHaveLength(2) })
  test.each([['vacío', ''], ['solo espacios', '   ']])('resumen %s: 400 y el resumen no cambia', async (_, d) => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, { descripcion: d }); expect([r.s, r.msg]).toEqual([400, expect.stringMatching(/resumen/)]); expect((await capsulas(x.c))[0].descripcion).toMatch(/Resumen/) })
  test('título vacío: 400', async () => { const x = await aceptada(480, cortes(0, 240, 480)); expect((await edita(x, 0, { titulo: ' ' })).s).toBe(400) })
  test('borrar la única pregunta desde el módulo de preguntas: el curso no se puede enviar ni publicar', async () => {
    const x = await aceptada(480, cortes(0, 240, 480)), p = (await preguntas(x.c))[0], [{ v }] = await sql('select version_preguntas v from capacitaciones where id=$1', [x.c]); const d = await pide(a, 'DELETE', `${x.c}/preguntas/${p.id}?version=${v}`)
    await sql('insert into asignaciones_capacitacion(id,capacitacion_id,puesto_id,asignado_por_id) values(gen_random_uuid(),$1,$2,$3)', [x.c, id(12, 1), id(2, 1)]); const e = await pide(a, 'POST', x.c + '/revision/enviar', {}), pub = await pide(a, 'POST', x.c + '/revision/publicar', {}), [{ estado }] = await sql('select estado from capacitaciones where id=$1', [x.c])
    expect({ borrar: d.s, enviar: e.s, publicar: pub.s, estado }).toMatchObject({ estado: 'DRAFT' }); expect(e.msg).toMatch(/pregunta de control/) })
})

describe('Re-testing DEF-115 · CP-633 · Duración exacta de 3 y 5 min con cortes decimales', () => {
  // Cápsula 1 de 0 a 300 (pregunta en 240); la frase tiene bordes en los cortes decimales.
  test.each([[200.1, 380.1], [130.3, 310.3], [33.3, 333.3], [64.1, 364.1], [100.9, 400.9]])('editar a %d–%d (3:00 o 5:00 exactos) se acepta y la vecina se ajusta', async (i, f) => {
    const x = await aceptada(600, cortes(0, 300, 600), bordes(...[0, i, f, 300, 600].sort((p, q) => p - q))); const r = await edita(x, 0, { inicioSeg: i, finSeg: f }); expect([r.s, r.msg]).toEqual([200, '']); expect((await tramos(x.c))[1][0]).toBeCloseTo(f, 3) })
  test.each([[64.1, 364.2], [130.3, 310.2]])('editar a %d–%d (5:00.1 o 2:59.9) se rechaza', async (i, f) => { const x = await aceptada(600, cortes(0, 300, 600), bordes(...[0, i, f, 300, 600].sort((p, q) => p - q))); expect((await edita(x, 0, { inicioSeg: i, finSeg: f })).s).toBe(400) })
})

describe('Regresión de casos aprobados en R1 (datos con cortes en borde de frase)', () => {
  test('CP-629 · mover el fin de la última cápsula se guarda', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 1, { finSeg: 500 }); expect(r.s).toBe(200); expect((await tramos(x.c))[1]).toEqual([280, 500]) })
  test('CP-629 · mover el inicio conserva título, resumen, video y orden', async () => { const x = await aceptada(540, cortes(0, 280, 540)); const r = await edita(x, 1, { inicioSeg: 300 }); expect(r.s).toBe(200); expect((await capsulas(x.c))[1]).toMatchObject({ titulo: 'Parte 2: trabajo en altura', orden: 2, ia: true, contenido: { inicioSeg: 300, finSeg: 540 } }) })
  test.each([['2:59', { finSeg: 179 }, /entre 3:00 y 5:00/], ['5:01', { finSeg: 301 }, /entre 3:00 y 5:00/], ['inicio mayor que el fin', { inicioSeg: 250, finSeg: 200 }, /inicio debe ser menor/], ['fin pasado el video', { inicioSeg: 400, finSeg: 600 }, /debe estar entre/]])('CP-630 · %s: 400 y no cambia', async (_, b, m) => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, b); expect(r.s).toBe(400); expect(r.msg).toMatch(m); expect(await tramos(x.c)).toEqual([[0, 240], [240, 480]]) })
  test('CP-630 · versión vieja: 409 y el corte no cambia', async () => { const x = await aceptada(480, cortes(0, 240, 480)); const r = await edita(x, 0, { finSeg: 220, version: 0 }); expect(r.s).toBe(409); expect((await tramos(x.c))[0]).toEqual([0, 240]) })
  test('CP-634 · supervisor: genera y edita en su propio curso', async () => { const k = await sesion('super.a'), x = await curso({ dueno: 4, dur: 540 }); await guion({ capsulas: cortes(0, 280, 540) }); const r = await generar(k, x); expect(r.s).toBe(201); expect((await edita({ ...x, r }, 1, { finSeg: 500 }, k)).s).toBe(200) })
  test('CP-634 · administrador de otra empresa no edita: 403/404 y no cambia', async () => { const k = await sesion('admin.b', 'b'), x = await aceptada(540, cortes(0, 280, 540)); expect([403, 404]).toContain((await edita(x, 0, { finSeg: 240 }, k)).s); expect(await tramos(x.c)).toEqual([[0, 280], [280, 540]]) })
})
