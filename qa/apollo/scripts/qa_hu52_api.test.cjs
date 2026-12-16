// QA HU-52 (APO-238) · API real con PostgreSQL. Requiere qa_hu52_preparar.cjs (base recién creada) y qa_hu52_api.cjs (:3152).
const { id, pedir, sql, juegos, crearCurso, cap, pesosDe, verPesos, ponerPesos, publicar, rendir, esperada } = require('./qa_hu52_lib.cjs')
const A = 'admin.a', guardado = async (n) => (await sql('select pesos_nota p, redondeo_nota r from capacitaciones where id=$1', [id(n)]))[0]
const listo = async (n, pesos, redondeo) => { if (pesos !== undefined) { const r = await ponerPesos(A, n, pesos, redondeo); expect([r.status, r.cuerpo.message]).toEqual([200, undefined]) } const p = await publicar(n); expect([p.status, p.cuerpo.message]).toEqual([201, undefined]) }
const nota = async (u, n, ac) => { const r = await rendir(u, n, ac); expect([r.status, r.cuerpo.message]).toEqual([201, undefined]); return r.cuerpo }

describe('CP-746 · CA-01: si la suma no es 100 %, no guarda e indica la diferencia', () => {
  beforeAll(() => crearCurso(410, { caps: [['video', 2], ['orden', 4]], evaluacion: 5 }))
  test.each([[{ 1: 33.33, 2: 33.33, EV: 33.33 }, 'Faltan 0,01 %'], [{ 1: 33.34, 2: 33.33, EV: 33.34 }, 'Sobran 0,01 %'], [{ 1: 20, 2: 30, EV: 40 }, 'Faltan 10 %'], [{ 1: 50, 2: 50, EV: 5.5 }, 'Sobran 5,5 %'], [{ 1: 0, 2: 0, EV: 0 }, 'Faltan 100 %'], [{ 1: 100, 2: 100, EV: 100 }, 'Sobran 200 %']])('%j → 400 «%s» y la base no cambia', async (p, dif) => {
    const r = await ponerPesos(A, 410, p); expect(r.status).toBe(400); expect(r.cuerpo.message).toContain(dif); expect((await guardado(410)).p).toBeNull() })
  test('un intento fallido no borra los pesos que ya estaban guardados', async () => { expect((await ponerPesos(A, 410, { 1: 20, 2: 30, EV: 50 })).status).toBe(200); expect((await ponerPesos(A, 410, { 1: 20, 2: 30, EV: 49 }, 'ENTERO_TRUNCADO')).status).toBe(400); expect(await guardado(410)).toEqual({ p: pesosDe(410, { 1: 20, 2: 30, EV: 50 }), r: 'DOS_DECIMALES' }) })
})
describe('CP-747 · CA-01: datos inválidos', () => {
  beforeAll(() => crearCurso(411, { caps: [['video', 1]], evaluacion: 2 }))
  const P = (v, e) => pesosDe(411, { 1: v, EV: e })
  test.each([['negativo', { pesos: P(-10, 110) }], ['más de 100', { pesos: P(101, -1) }], ['tres decimales', { pesos: P(33.333, 66.667) }], ['texto', { pesos: P('50', '50') }], ['nulo dentro', { pesos: P(null, 100) }], ['lista', { pesos: [100] }], ['sin pesos', {}], ['vacío', { pesos: {} }], ['falta una actividad', { pesos: { EVALUACION: 100 } }], ['actividad ajena con peso 0', { pesos: { ...P(50, 50), [id(999)]: 0 } }], ['redondeo desconocido', { pesos: P(50, 50), redondeo: 'OTRO' }], ['campo de más', { pesos: P(50, 50), notaMinima: 0 }]])('%s → 400 sin guardar', async (_, c) => {
    const r = await pedir(A, 'PUT', `/capacitaciones/${id(411)}/pesos-nota`, { redondeo: 'DOS_DECIMALES', ...c }); expect(r.status).toBe(400); expect(JSON.stringify(r.cuerpo)).not.toMatch(/prisma|select |stack/i); expect((await guardado(411)).p).toBeNull() })
  test('sin redondeo → 400; id mal formado → 400; curso inexistente → 404', async () => { expect((await pedir(A, 'PUT', `/capacitaciones/${id(411)}/pesos-nota`, { pesos: P(50, 50) })).status).toBe(400); expect((await pedir(A, 'GET', '/capacitaciones/abc/pesos-nota')).status).toBe(400); expect((await verPesos(A, 998)).status).toBe(404) })
  test('un curso sin actividades con nota no acepta pesos', async () => { await crearCurso(412, { caps: [['pantalla', 0]] }); expect((await ponerPesos(A, 412, {})).status).toBe(400) })
})
describe('CP-748 · CA-01: con 100 % guarda', () => {
  test('33,33 + 33,33 + 33,34 se guarda y se lee igual; repetir el envío no cambia nada', async () => { await crearCurso(413, { caps: [['video', 1], ['vf', 5]], evaluacion: 2 }); const p = { 1: 33.33, 2: 33.33, EV: 33.34 }; for (let i = 0; i < 2; i++) { const r = await ponerPesos(A, 413, p, 'ENTERO_MEDIO_ARRIBA'); expect(r.status).toBe(200) } const g = await verPesos(A, 413); expect([g.cuerpo.pesos, g.cuerpo.redondeo, g.cuerpo.error]).toEqual([pesosDe(413, p), 'ENTERO_MEDIO_ARRIBA', null]) })
})
describe('CP-749 · CA-01: cada actividad del curso tiene su propio peso', () => {
  test('dos videos, los cinco juegos, la pantalla con pregunta y la evaluación final salen por separado; el visor no califica', async () => {
    await crearCurso(414, { caps: [['video', 2], ['video', 1], ['orden', 4], ['vf', 5], ['clasificar', 3], ['pares', 3], ['escenario', 2], ['pantalla', 1], ['visor', 1], ['pantalla', 0], ['video', 0]], evaluacion: 5 })
    const a = (await verPesos(A, 414)).cuerpo.actividades; expect(a.map((x) => [x.id, x.tipo, x.elementos])).toEqual([[cap(414, 1), 'VIDEO', 2], [cap(414, 2), 'VIDEO', 1], [cap(414, 3), 'JUEGO', 4], [cap(414, 4), 'JUEGO', 5], [cap(414, 5), 'JUEGO', 3], [cap(414, 6), 'JUEGO', 3], [cap(414, 7), 'JUEGO', 2], [cap(414, 8), 'PANTALLA', 1], ['EVALUACION', 'EVALUACION', 5]]) })
})
describe('CP-751 · CA-02: cada tipo de actividad aporta según su peso y sus aciertos', () => {
  test('curso con video, cinco juegos, pantalla y evaluación: la nota es la calculada a mano', async () => {
    await crearCurso(415, { caps: [['video', 2], ['orden', 4], ['vf', 5], ['clasificar', 3], ['pares', 4], ['escenario', 2], ['pantalla', 1], ['visor', 1]], evaluacion: 5 })
    const p = { 1: 10, 2: 15, 3: 12.5, 4: 7.5, 5: 5, 6: 10, 7: 5, EV: 35 }, el = { 1: 2, 2: 4, 3: 5, 4: 3, 5: 4, 6: 2, 7: 1, EV: 5 }; await listo(415, p)
    for (const [u, ac] of [['t1', { 1: 1, 2: 2, 3: 3, 4: 1, 5: 2, 6: 1, 7: 0, EV: 4 }], ['t2', { 1: 2, 2: 0, 3: 5, 4: 3, 5: 0, 6: 2, 7: 1, EV: 2 }], ['t3', { 1: 0, 2: 1, 3: 0, 4: 2, 5: 1, 6: 0, 7: 1, EV: 5 }]]) { const e = esperada(Object.keys(p).map((k) => [p[k], ac[k], el[k]])), r = await nota(u, 415, ac); console.log(u, 'esperada', e, 'obtenida', r.nota); expect(r.nota).toBe(e) } })
  test('un juego que el administrador cambia con el curso publicado no regala su peso', async () => {
    await crearCurso(416, { caps: [['vf', 5]], evaluacion: 5 }); await listo(416, { 1: 80, EV: 20 }); const ruta = `/capacitaciones/${id(416)}/capsulas/${cap(416, 1)}/juego`
    const b = await pedir(A, 'PUT', ruta + '/borrador', juegos.visor()); const e = await pedir(A, 'POST', `${ruta}/${b.cuerpo.id}/enviar`); const p = await pedir(A, 'POST', `${ruta}/${b.cuerpo.id}/publicar`); const v = (await verPesos(A, 416)).cuerpo
    console.log('cambio a visor de documento con el curso publicado:', b.status, e.status, p.status, '· aviso de la pantalla Nota:', v.error, '· editable:', v.capacitacion.editable)
    const r = await nota('t1', 416, { EV: 0 }); console.log('trabajador con 0 de 5 en la evaluación: nota', r.nota, 'aprobada', r.aprobada); expect([r.nota, r.aprobada]).toEqual([0, false]) })
})
describe('CP-752 · CA-02: extremos', () => {
  beforeAll(async () => { await crearCurso(417, { caps: [['orden', 3], ['vf', 5]], evaluacion: 4 }); await listo(417, { 1: 0, 2: 33.33, EV: 66.67 }) })
  test('todo correcto = 20 y aprueba', async () => expect(await nota('t1', 417, {})).toMatchObject({ nota: 20, aprobada: true }))
  test('todo incorrecto = 0 y no aprueba', async () => expect(await nota('t2', 417, { 1: 0, 2: 0, EV: 0 })).toMatchObject({ nota: 0, aprobada: false }))
  test('la actividad con peso 0 no suma ni resta', async () => { expect((await nota('t3', 417, { 1: 0 })).nota).toBe(20); expect((await nota('t4', 417, { 1: 3, 2: 0, EV: 0 })).nota).toBe(0) })
})
describe('CP-753 · CA-02: sin pesos guardados, se aplica el reparto que la pantalla llama «reparto actual»', () => {
  // La pantalla reparte 100 % según «elementos»: 5 del juego y 5 de la evaluación = 50 % y 50 %.
  test('evaluación perfecta y juego en 0: la nota debe ser la del reparto 50/50 que se muestra (10)', async () => { await crearCurso(418, { caps: [['orden', 5]], evaluacion: 5 }); expect((await verPesos(A, 418)).cuerpo.actividades.map((a) => a.elementos)).toEqual([5, 5]); await listo(418); const r = await nota('t1', 418, { 1: 0 }); console.log('nota sin pesos guardados:', r.nota, '(la pantalla muestra 50 % y 50 % → 10)'); expect(r.nota).toBe(10) })
  test('guardar sin tocar el reparto propuesto no debe cambiar la nota', async () => { await crearCurso(419, { caps: [['orden', 5]], evaluacion: 5 }); await listo(419, { 1: 50, EV: 50 }); const r = await nota('t1', 419, { 1: 0 }); const sin = await sql('select mejor_nota n from avances_capacitacion where capacitacion_id=$1', [id(418)]); console.log('mismas respuestas · sin guardar:', sin[0].n, '· guardando la propuesta tal cual:', r.nota); expect(r.nota).toBe(sin[0].n) })
  test('curso solo con preguntas: con y sin pesos da lo mismo', async () => { await crearCurso(420, { caps: [['pantalla', 0]], evaluacion: 5 }); await listo(420); expect((await nota('t1', 420, { EV: 3 })).nota).toBe(12) })
})
describe('CP-755 · CA-02: redondeo configurable', () => {
  // 10,55 y 10,45 exactos con pesos 52,75 y 52,25
  const casos = [['DOS_DECIMALES', 52.75, 10.55], ['ENTERO_MEDIO_ARRIBA', 52.75, 11], ['ENTERO_TRUNCADO', 52.75, 10], ['ENTERO_MEDIO_ARRIBA', 52.25, 10], ['ENTERO_MEDIO_ARRIBA', 52.5, 11], ['ENTERO_TRUNCADO', 99.99, 19]]
  test.each(casos.map((c, i) => [...c, 421 + i]))('%s con %d %% logrado → %d', async (modo, p, e, n) => { await crearCurso(n, { caps: [['vf', 2]], evaluacion: 1 }); await listo(n, { 1: p, EV: +(100 - p).toFixed(2) }, modo); const r = await nota('t1', n, { EV: 0 }); expect(r.nota).toBe(e); expect(esperada([[p, 1, 1]], modo)).toBe(e); expect(r.aprobada).toBe(e >= 11) })
})
describe('CP-756 y CP-757 · CA-03: aprueba si la nota es igual o mayor a la mínima', () => {
  test('mínima por defecto 11: con 11 aprueba y con 10,99 no', async () => { await crearCurso(430, { caps: [['vf', 1]], evaluacion: 1 }); await listo(430, { 1: 55, EV: 45 }); expect((await verPesos(A, 430)).cuerpo.notaMinima).toBe(11); expect(await nota('t1', 430, { EV: 0 })).toMatchObject({ nota: 11, aprobada: true }); await crearCurso(431, { caps: [['vf', 1]], evaluacion: 1 }); await listo(431, { 1: 54.95, EV: 45.05 }); expect(await nota('t1', 431, { EV: 0 })).toMatchObject({ nota: 10.99, aprobada: false }) })
  test('curso creado por la API sin indicar mínima: 11', async () => { const r = await pedir(A, 'POST', '/capacitaciones', { titulo: 'Sin mínima', descripcion: 'x', categoria: 'Seguridad', duracionMinutos: 5, intentos: 1 }); console.log('crear sin notaMinima:', r.status, JSON.stringify(r.cuerpo).slice(0, 200)); expect(r.status).toBe(201); expect((await sql('select nota_minima n from capacitaciones where id=$1', [r.cuerpo.id]))[0].n).toBe(11) })
  test('mínima cambiada a 14,5 por el administrador', async () => { await crearCurso(432, { caps: [['vf', 1]], evaluacion: 1 }); expect((await pedir(A, 'PATCH', `/capacitaciones/${id(432)}/evaluacion`, { notaMinima: 14.5 })).status).toBe(200); await listo(432, { 1: 72.5, EV: 27.5 }); expect(await nota('t1', 432, { EV: 0 })).toMatchObject({ nota: 14.5, aprobada: true }); expect(await nota('t2', 432, { 1: 0 })).toMatchObject({ nota: 5.5, aprobada: false }) })
})
describe('CP-758 · CA-03: la misma nota en todas partes', () => {
  test('cierre, base, mis capacitaciones, resultados, certificado y evento coinciden', async () => {
    await crearCurso(433, { caps: [['video', 3], ['clasificar', 3]], evaluacion: 3 }); await listo(433, { 1: 25, 2: 25, EV: 50 }); const r = await nota('t1', 433, { 1: 2, 2: 2, EV: 2 }); expect(r.nota).toBe(13.33); expect(r.aprobada).toBe(true)
    const mia = (await pedir('t1', 'GET', '/mis-capacitaciones')).cuerpo; expect(JSON.stringify(mia)).toContain('"mejor":13.33'); const res = (await pedir(A, 'GET', `/capacitaciones/${id(433)}/intentos/resultados`)).cuerpo; expect(res.trabajadores[0]).toMatchObject({ mejorNota: 13.33, aprobado: true })
    expect((await pedir('t1', 'GET', `/certificados/${r.codigo}/documento`)).cuerpo.nota).toBe(13.33); const [e] = await sql(`select datos from eventos_aprendizaje where capacitacion_id=$1 and tipo='CURSO_CALIFICADO'`, [id(433)]); expect([e.datos.pesos, e.datos.redondeo]).toEqual([pesosDe(433, { 1: 25, 2: 25, EV: 50 }), 'DOS_DECIMALES']) })
})
describe('CP-759 · CA-02: reintento', () => {
  test('el segundo intento usa los mismos pesos; si baja, se conserva la mejor nota', async () => { await crearCurso(434, { caps: [['vf', 2]], evaluacion: 2 }); await listo(434, { 1: 30, EV: 70 }); expect((await nota('t1', 434, { EV: 1, 1: 0 })).nota).toBe(7); expect((await pedir('t1', 'POST', `/mis-capacitaciones/${id(434)}/reintentar`)).status).toBe(201); expect((await nota('t1', 434, { EV: 0, 1: 2 })).nota).toBe(7); expect((await pedir('t1', 'POST', `/mis-capacitaciones/${id(434)}/reintentar`)).status).toBe(201); expect(await nota('t1', 434, { 1: 1 })).toMatchObject({ nota: 17, aprobada: true }) })
})
describe('CP-760 · CA-01: si cambian las actividades, los pesos viejos no se usan', () => {
  test('agregar una actividad deja un aviso y no permite publicar hasta corregir', async () => { await crearCurso(435, { caps: [['vf', 2]], evaluacion: 2 }); await ponerPesos(A, 435, { 1: 30, EV: 70 }); await sql(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO','Nuevo',2,'{}',now())`, [cap(435, 2), id(1), id(435), id(100)]); await sql('insert into juegos_revisiones(empresa_id,id,capsula_id,contenido) values($1,$2,$3,$4)', [id(1), id(43599), cap(435, 2), JSON.stringify(juegos.vf(2))]); expect((await verPesos(A, 435)).cuerpo.error).toMatch(/cambiaron/); const p = await publicar(435); expect(p.status).toBe(400); expect(JSON.stringify(p.cuerpo.message)).toMatch(/Pesos de la nota/); expect((await pedir(A, 'POST', `/capacitaciones/${id(435)}/revision/devolver`, { observaciones: 'Corregir pesos' })).status).toBe(201); await listo(435, { 1: 20, 2: 10, EV: 70 }) })
})
describe('CP-761 · Permisos y aislamiento entre empresas', () => {
  beforeAll(async () => { await crearCurso(436, { caps: [['vf', 2]], evaluacion: 2, autor: 102 }); await ponerPesos(A, 436, { 1: 30, EV: 70 }) })
  test.each([['administrador de otra empresa', 'admin.b', 404], ['supervisor que no lo creó', 'sup.otro', 404], ['trabajador', 't1', 403], ['sin sesión', null, 401]])('%s: no ve ni cambia los pesos', async (_, u, s) => { expect((await verPesos(u, 436)).status).toBe(s); expect((await ponerPesos(u, 436, { 1: 100, EV: 0 })).status).toBe(s); expect((await guardado(436)).p).toEqual(pesosDe(436, { 1: 30, EV: 70 })) })
  test('el supervisor creador sí puede', async () => { expect((await ponerPesos('sup.a', 436, { 1: 40, EV: 60 })).status).toBe(200); expect((await guardado(436)).p).toEqual(pesosDe(436, { 1: 40, EV: 60 })) })
})
describe('CP-762 · Solo se edita en borrador u observada', () => {
  test('en revisión y publicada → 409; observada → se puede', async () => { await crearCurso(437, { caps: [['vf', 2]], evaluacion: 2, autor: 102 }); await ponerPesos('sup.a', 437, { 1: 30, EV: 70 }); await pedir('sup.a', 'POST', `/capacitaciones/${id(437)}/revision/enviar`); expect((await ponerPesos('sup.a', 437, { 1: 40, EV: 60 })).status).toBe(409); await pedir(A, 'POST', `/capacitaciones/${id(437)}/revision/devolver`, { observaciones: 'x' }); expect((await ponerPesos('sup.a', 437, { 1: 40, EV: 60 })).status).toBe(200); await publicar(437); expect((await ponerPesos(A, 437, { 1: 10, EV: 90 })).status).toBe(409); expect((await ponerPesos(A, 437, null)).status).toBe(409); expect((await guardado(437)).p).toEqual(pesosDe(437, { 1: 40, EV: 60 })) })
})
describe('CP-764 · Guardados simultáneos', () => {
  test('diez guardados a la vez: ninguno falla y queda uno completo', async () => { await crearCurso(438, { caps: [['vf', 2]], evaluacion: 2 }); const r = await Promise.all(Array.from({ length: 10 }, (_, i) => ponerPesos(A, 438, { 1: i * 10, EV: 100 - i * 10 }))); expect(r.map((x) => x.status)).toEqual(Array(10).fill(200)); expect(Object.values((await guardado(438)).p).reduce((a, b) => a + b)).toBe(100) })
})
