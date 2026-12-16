// QA HU-53 (APO-243) · evaluación final: habilitación, sorteo, intentos, nota y permisos. API compilada + PostgreSQL. Datos ficticios.
const L = require('./qa_hu53_lib.cjs'), { id, uid, pedir, sql, crearCurso, publicar, preguntasDe, examen, reintentar, completar, terminar, intento, cantidad } = L
let n
const curso = async (o = {}, k = null) => { const c = await crearCurso(++n, { min: 20, intentos: 4, ...o }); if (k) await cantidad(c, k); const p = await publicar(c); if (p.status >= 300) throw new Error('publicar ' + JSON.stringify(p)); return c }
const num = (t) => t.map((x) => x.replace(/\D+/g, '')).join(',')
const log = (...x) => console.log(x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' '))
const comunes = (a, b) => a.filter((x) => b.includes(x)).length
beforeAll(async () => { n = (await sql(`select greatest(5000, coalesce(max(right(id::text,12))::bigint,0))::int n from capacitaciones where id::text like '24300000-%'`))[0].n })
afterAll(() => L.cerrar())

describe('HU-53 · CA-01 evaluación con preguntas al azar al completar las cápsulas', () => {
  test('CP-801 · con todas las cápsulas completas se abre con la cantidad configurada', async () => {
    const c = await curso({ caps: [['video', 1], ['orden', 3], ['pantalla', 1]], evaluacion: 10 }, 4); await completar('t1', c)
    const e = await examen('t1', c); log('CP-801 banco 10, cantidad 4:', e.status, 'preguntas', num(e.cuerpo.preguntas.map((x) => x.enunciado)))
    expect(e.status).toBe(200); expect(new Set(e.cuerpo.preguntas.map((x) => x.id)).size).toBe(4)
  })
  test('CP-802 · salen solo del banco de ese curso y varían entre trabajadores', async () => {
    await curso({ caps: [['pantalla']], evaluacion: 5 }); const c = await curso({ caps: [['pantalla', 2]], evaluacion: 20 }, 5)
    const banco = (await preguntasDe(c)).filter((p) => !p.capsula_id).map((p) => p.id), sorteos = [], veces = {}
    for (let i = 1; i <= 20; i++) { await completar('t' + i, c); const e = await examen('t' + i, c); const ids = e.cuerpo.preguntas.map((x) => x.id); sorteos.push(ids.join()); ids.forEach((x) => (veces[x] = (veces[x] ?? 0) + 1)); expect(ids.every((x) => banco.includes(x))).toBe(true) }
    log('CP-802 20 trabajadores, 5 de 20:', new Set(sorteos).size, 'sorteos distintos;', Object.keys(veces).length, 'de 20 preguntas usadas')
    expect(new Set(sorteos).size).toBeGreaterThanOrEqual(19); expect(Object.keys(veces).length).toBeGreaterThanOrEqual(17)
  })
  test('CP-803 · no se abre si falta un video, su pregunta o un juego', async () => {
    const c = await curso({ caps: [['video', 1], ['orden', 3]], evaluacion: 3 })
    const a = await examen('t1', c); await completar('t1', c, [2]); const b = await examen('t1', c); await completar('t2', c, [1]); const d = await examen('t2', c)
    const v = await curso({ caps: [['video', 1]], evaluacion: 3 }); await pedir('t1', 'POST', `/mis-capacitaciones/${id(v)}/capsulas/${L.cap(v, 1)}/avance`, { segundo: 20 }); const q = await examen('t1', v)
    log('CP-803 sin nada:', a.status, a.cuerpo.message, '| falta juego:', b.status, b.cuerpo.message, '| falta video:', d.status, d.cuerpo.message, '| falta pregunta del video:', q.status, q.cuerpo.message)
    expect([a.status, b.status, d.status, q.status]).toEqual([409, 409, 409, 409]); expect((await sql('select count(*)::int n from avances_capacitacion where capacitacion_id=any($1::uuid[]) and examen is not null', [[id(c), id(v)]]))[0].n).toBe(0)
  })
  test('CP-804 · no se abre si faltan las diapositivas o una pantalla con preguntas', async () => {
    const a = await curso({ caps: [['slides', 5]], evaluacion: 3 }), b = await curso({ caps: [['video', 0], ['pantalla', 2]], evaluacion: 3 })
    const m = await L.abrir('t1', a), x = await examen('t1', a); await completar('t1', b, [2]); const y = await examen('t1', b)
    const g = (await sql('select capsulas_completadas n from avances_capacitacion where capacitacion_id=$1', [id(a)]))[0]
    log('CP-804 solo diapositivas, ninguna vista:', x.status, x.cuerpo.message ?? `${x.cuerpo.preguntas.length} preguntas entregadas`, '| cápsulas completadas en base:', g?.n ?? 0, 'de', m.capsulas.length, '| video visto, pantalla con preguntas sin abrir:', y.status, y.cuerpo.message ?? `${y.cuerpo.preguntas.length} preguntas entregadas`)
    expect([x.status, y.status]).toEqual([409, 409])
  })
  test('CP-805 · curso sin publicar, no asignado o sin preguntas se rechaza con mensaje claro', async () => {
    const bor = await crearCurso(++n, { caps: [['pantalla']], evaluacion: 2 }), na = await curso({ caps: [['pantalla']], evaluacion: 2 }), sin = await curso({ caps: [['pantalla', 1]], evaluacion: 0 })
    await sql('delete from asignaciones_trabajador where capacitacion_id=$1 and usuario_id=$2', [id(na), uid('t1')])
    const r = [await examen('t1', bor), await examen('t1', na), await examen('t1', sin)]; log('CP-805 borrador / no asignado / sin preguntas:', r.map((x) => [x.status, x.cuerpo.message]))
    expect(r.map((x) => x.status)).toEqual([404, 404, 404])
  })
  test('CP-810 · volver a abrir en el mismo intento conserva preguntas y orden', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 20 }, 6); await completar('t1', c); const a = await examen('t1', c)
    for (let i = 0; i < 4; i++) expect((await examen('t1', c)).cuerpo).toEqual(a.cuerpo)
  })
  test('CP-811 · la respuesta no incluye cuáles son correctas ni la explicación', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 3 }); await completar('t1', c); const e = await examen('t1', c), p = e.cuerpo.preguntas[0]
    const pr = await pedir('t1', 'POST', `/capacitaciones/${id(c)}/practica/preguntas/${p.id}`, { ids: ['v'] }), pg = await pedir('t1', 'GET', `/capacitaciones/${id(c)}/practica`), rec = JSON.stringify(await L.abrir('t1', c))
    log('CP-811 campos:', Object.keys(p), Object.keys(p.opciones[0]), '| /practica como trabajador:', pr.status, pg.status)
    expect(JSON.stringify(e.cuerpo)).not.toMatch(/correcta|explicacion|Porque/i); expect(rec).not.toMatch(/"correcta"|Porque sí/); expect([pr.status, pg.status]).toEqual([403, 403])
  })
  test('CP-812 · finalizar sin abrir, incompleto, con opciones ajenas o dos veces', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 10 }, 3), p = await completar('t1', c)
    const sinAbrir = await terminar('t1', c, p, { preguntas: [] }); const e = (await examen('t1', c)).cuerpo
    const inc = await terminar('t1', c, p, { preguntas: e.preguntas.slice(1) }), aj = await terminar('t1', c, p, e, 3, { [e.preguntas[0].id]: ['zz'] }), dos = await terminar('t1', c, p, e, 3, { [e.preguntas[0].id]: ['v', 'f'] })
    const par = await Promise.all([terminar('t1', c, p, e, 1), terminar('t1', c, p, e, 1)]), f = (await sql('select intentos_usados u from avances_capacitacion where capacitacion_id=$1', [id(c)]))[0], re = await examen('t1', c)
    log('CP-812 sin abrir:', sinAbrir.status, sinAbrir.cuerpo.message, '| incompleto:', inc.status, '| opción ajena:', aj.status, '| dos en única:', dos.status, '| doble envío:', par.map((x) => x.status), 'intentos usados', f.u, '| abrir tras terminar:', re.status, re.cuerpo.message)
    expect([sinAbrir.status, inc.status, aj.status, dos.status, re.status]).toEqual([409, 409, 409, 409, 409]); expect(f.u).toBe(1)
  })
  test('CP-813 · la nota usa solo lo sorteado y respeta los pesos de HU-52', async () => {
    const c = await crearCurso(++n, { min: 20, caps: [['orden', 4]], evaluacion: 12 }); await cantidad(c, 5); const r0 = await L.ponerPesos('admin.a', c, { 1: 40, EV: 60 }); expect(r0.status).toBeLessThan(300)
    await publicar(c); const r = await intento('t1', c, 3), esp = L.esperada([[40, 1, 1], [60, 3, 5]])
    log('CP-813 pesos juego 40, evaluación 60; acierta 3 de 5 sorteadas (banco 12): nota', r.fin.cuerpo.nota, 'esperada', esp); expect(r.fin.cuerpo.nota).toBe(esp)
  })
  test('CP-814 · el evento de calificación guarda lo sorteado y recalcula la misma nota', async () => {
    const c = await curso({ caps: [['orden', 3]], evaluacion: 12 }, 4), r = await intento('t1', c, 2), ev = await L.eventos('t1', c, 'CURSO_CALIFICADO')
    const ids = ev[0].datos.aportes.filter((a) => a.preguntaId).map((a) => a.preguntaId), rec = await L.recalcular('t1', c, ev[0].id)
    log('CP-814 eventos:', ev.length, '| preguntas en el evento:', ids.length, '| nota', r.fin.cuerpo.nota, 'recalculada', rec)
    expect(ev).toHaveLength(1); expect([...ids].sort()).toEqual([...r.ids].sort()); expect(rec).toBe(r.fin.cuerpo.nota)
  })
  test('CP-816 · aperturas simultáneas devuelven el mismo sorteo', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 30 }, 8); await completar('t1', c); const r = await Promise.all(Array.from({ length: 10 }, () => examen('t1', c)))
    log('CP-816', r.map((x) => x.status).join(), 'sorteos distintos:', new Set(r.map((x) => JSON.stringify(x.cuerpo))).size); expect(r.every((x) => x.status === 200)).toBe(true); expect(new Set(r.map((x) => JSON.stringify(x.cuerpo))).size).toBe(1)
  })
})

describe('HU-53 · CA-02 preguntas y orden distintos en cada intento', () => {
  test('CP-806 · con banco suficiente ninguna pregunta se repite en el intento siguiente', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 10 }, 5), res = []
    for (let i = 1; i <= 8; i++) { const a = await intento('t' + i, c); expect((await reintentar('t' + i, c)).status).toBeLessThan(300); const b = await intento('t' + i, c); res.push(comunes(a.ids, b.ids)) }
    log('CP-806 banco 10, cantidad 5, 8 trabajadores; repetidas:', res); expect(res.every((x) => x === 0)).toBe(true)
  })
  test('CP-807 · con la cantidad por defecto (vacía) el intento nuevo trae preguntas distintas', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 10 }), a = await intento('t1', c); await reintentar('t1', c); const b = await intento('t1', c)
    const [q] = await sql('select preguntas_evaluacion q from capacitaciones where id=$1', [id(c)])
    log('CP-807 preguntas_evaluacion =', String(q.q), '| intento 1:', num(a.textos), '| intento 2:', num(b.textos), '| repetidas:', comunes(a.ids, b.ids), 'de', a.ids.length)
    expect(b.ids).not.toEqual(a.ids); expect(comunes(a.ids, b.ids)).toBe(0)
  })
  test('CP-808 · con un banco corto (6 preguntas, 5 por intento) el intento nuevo trae preguntas distintas', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 6 }, 5), a = await intento('t1', c); await reintentar('t1', c); const b = await intento('t1', c)
    log('CP-808 banco 6, cantidad 5 | intento 1:', num(a.textos), '| intento 2:', num(b.textos), '| repetidas:', comunes(a.ids, b.ids), 'de 5'); expect(comunes(a.ids, b.ids)).toBe(0)
  })
  test('CP-808 · con una sola pregunta el intento nuevo no es igual al anterior', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 1 }), a = await intento('t1', c); await reintentar('t1', c); const b = await intento('t1', c)
    log('CP-808 banco 1 | intento 1:', num(a.textos), '| intento 2:', num(b.textos)); expect(b.ids).not.toEqual(a.ids)
  })
  test('CP-809 · tercer intento y reactivación por el administrador', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 12, intentos: 3 }, 4), t = []
    for (let i = 0; i < 3; i++) { t.push((await intento('t1', c)).ids); if (i < 2) await reintentar('t1', c) }
    const agot = await reintentar('t1', c), ex = await examen('t1', c), rea = await pedir('admin.a', 'POST', `/capacitaciones/${id(c)}/intentos/${uid('t1')}/reactivar`)
    log('CP-809 repetidas 1-2:', comunes(t[0], t[1]), '2-3:', comunes(t[1], t[2]), '| sin intentos:', agot.status, ex.status, '| reactivar:', rea.status)
    expect([comunes(t[0], t[1]), comunes(t[1], t[2])]).toEqual([0, 0]); expect([agot.status, ex.status]).toEqual([409, 409]); expect(rea.status).toBeLessThan(300)
    const d = await intento('t1', c); log('CP-809 repetidas tras reactivar:', comunes(t[2], d.ids)); expect(comunes(t[2], d.ids)).toBe(0)
  })
  test('CP-817 · «Preguntas por intento» valida sus límites y solo cambia en borrador', async () => {
    const c = await crearCurso(++n, { caps: [['pantalla']], evaluacion: 3 }), ruta = `/capacitaciones/${id(c)}/evaluacion`, p = (v, u = 'admin.a') => pedir(u, 'PATCH', ruta, { notaMinima: 12, preguntasEvaluacion: v }), r = {}
    for (const v of [0, -1, 1, 100, 101, 2.5, 'abc', null]) r[JSON.stringify(v)] = (await p(v)).status
    const mas = await p(50), sup = (await p(3, 'sup.a')).status, aj = (await p(3, 'admin.b')).status, tr = (await p(3, 't1')).status; await publicar(c); const pub = await p(2)
    log('CP-817', r, '| 50 con banco de 3:', mas.status, mas.cuerpo, '| supervisor/otra empresa/trabajador:', sup, aj, tr, '| publicado:', pub.status)
    for (const v of ['0', '-1', '101', '2.5', '"abc"']) expect(r[v]).toBe(400); for (const v of ['1', '100', 'null']) expect(r[v]).toBe(200); expect([sup, aj, tr, pub.status]).toEqual([403, 404, 403, 409])
  })
})

describe('HU-53 · seguridad', () => {
  test('CP-815 · sin sesión, otro rol u otra empresa no abren la evaluación', async () => {
    const c = await curso({ caps: [['pantalla']], evaluacion: 3 }), r = {}
    for (const u of [null, 'admin.a', 'sup.a', 'b001']) r[u ?? 'sin sesión'] = (await examen(u, c)).status
    r.malId = (await pedir('t1', 'POST', '/mis-capacitaciones/x/examen')).status; log('CP-815', r)
    expect(r).toEqual({ 'sin sesión': 401, 'admin.a': 403, 'sup.a': 403, b001: 404, malId: 400 })
  })
})
