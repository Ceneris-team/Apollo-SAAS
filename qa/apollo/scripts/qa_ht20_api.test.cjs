// QA HT-20 (APO-408) · el servidor valida el avance del video, las respuestas y deja auditoría. API compilada + PostgreSQL. Datos ficticios.
const L = require('./qa_ht20_lib.cjs'), crypto = require('crypto')
const { id, uid, pedir, sql, crearCurso, cap, publicar, preguntasDe, abrir } = L
let n
/** Curso publicado con un video de `dur` segundos y una pregunta en cada segundo de `marcas`. */
async function curso({ dur = 600, marcas = [], evaluacion = 1, intentos = 3 } = {}) {
  const c = await crearCurso(++n, { caps: [['video', marcas.length]], evaluacion, intentos })
  await sql(`update capsulas set contenido=$1 where id=$2`, [JSON.stringify({ inicioSeg: 0, finSeg: dur }), cap(c, 1)])
  await sql(`update materiales_capacitacion set metadatos=$1 where capacitacion_id=$2`, [JSON.stringify({ duracionSegundos: dur }), id(c)])
  const qs = await sql('select id from preguntas where capsula_id=$1 order by orden', [cap(c, 1)])
  for (const [i, m] of marcas.entries()) await sql('update preguntas set segundo=$1 where id=$2', [m, qs[i].id])
  const p = await publicar(c); if (p.status >= 300) throw new Error(JSON.stringify(p))
  return { c, q: qs.map((x) => x.id) }
}
const avance = (u, c, segundo, raw) => pedir(u, 'POST', `/mis-capacitaciones/${id(c)}/capsulas/${cap(c, 1)}/avance`, raw ?? { segundo })
const responder = (u, c, p, o = 'v') => pedir(u, 'POST', `/mis-capacitaciones/${id(c)}/capsulas/${cap(c, 1)}/preguntas/${p}/respuesta`, { clave: crypto.randomUUID(), opciones: [o] })
const fila = async (u, c) => (await sql('select segundo_maximo::float m, completada_en is not null done from avances_capsula where usuario_id=$1 and capacitacion_id=$2', [uid(u), id(c)]))[0] ?? null
const respuestas = (u, c) => sql(`select segundo_video::float s, correcta from eventos_aprendizaje where usuario_id=$1 and capacitacion_id=$2 and tipo='RESPUESTA_PREGUNTA_VIDEO' order by ocurrido_en`, [uid(u), id(c)])
/** Reproducción legítima: simula que pasaron 30 s entre reportes. */
async function ver(u, c, hasta) {
  let m = (await fila(u, c))?.m ?? 0
  while (m < hasta) {
    await sql(`update avances_capsula set ultimo_reporte_en = now() - interval '31 seconds' where usuario_id=$1 and capacitacion_id=$2`, [uid(u), id(c)])
    const r = await avance(u, c, Math.min(hasta, m + 30)); if (r.status !== 200) throw new Error('ver ' + JSON.stringify(r))
    m = r.cuerpo.segundoMaximo
  }
}
/** Filas por tabla: cualquier registro de auditoría tiene que sumar al menos una. */
async function filas() {
  const t = await sql(`select table_name t from information_schema.tables where table_schema='public' and table_type='BASE TABLE' and table_name not in ('_prisma_migrations','sesiones','intentos_login') order by 1`)
  const r = {}; for (const { t: x } of t) r[x] = (await sql(`select count(*)::int n from "${x}"`))[0].n; return r
}
const dif = (a, b) => Object.fromEntries(Object.keys(b).filter((k) => a[k] !== b[k]).map((k) => [k, b[k] - a[k]]))
const log = (...x) => console.log(x.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))).join(' '))
beforeAll(async () => { n = (await sql(`select greatest(5000, coalesce(max(right(id::text,12))::bigint,0))::int n from capacitaciones where id::text like '40800000-%'`))[0].n })

describe('HT-20 · CA-01 avance del video', () => {
  test('CP-786 · un salto directo al final se rechaza y no cambia el avance', async () => {
    const { c } = await curso()
    const a = await avance('t1', c, 600), b = await avance('t1', c, 10), d = await avance('t1', c, 300)
    log('CP-786 salto a 600 sin reproducir:', a.status, a.cuerpo.message, '| avance 10:', b.status, '| salto a 300:', d.status, '| base:', await fila('t1', c))
    expect([a.status, d.status]).toEqual([422, 422]); expect(await fila('t1', c)).toEqual({ m: 10, done: false })
  })
  test('CP-787 · el primer reporte no puede dar por visto un video sin reproducirlo', async () => {
    const { c } = await curso({ dur: 20 }), r = await avance('t1', c, 20)
    log('CP-787 video de 20 s, un solo POST {segundo:20}:', r.status, r.cuerpo, '| base:', await fila('t1', c))
    expect(r.status).toBe(422)
  })
  test('CP-788 · muchos reportes seguidos no completan un video de 10 min', async () => {
    const { c } = await curso(), t0 = Date.now(); let m = 0, ok = 0, i = 0
    for (; i < 320; i++) { const r = await avance('t1', c, Math.min(600, m + 2)); if (r.status !== 200) break; ok++; m = r.cuerpo.segundoMaximo; if (r.cuerpo.completada) break }
    const s = (Date.now() - t0) / 1000, f = await fila('t1', c)
    log(`CP-788 ${ok} reportes aceptados en ${s.toFixed(1)} s -> segundo ${f.m} de 600, completada=${f.done}`)
    expect(f.done).toBe(false); expect(f.m).toBeLessThanOrEqual(35 + s * 1.1)
  })
  test('CP-789 · reportes simultáneos no suman avance de más', async () => {
    const { c } = await curso(); await avance('t1', c, 10)
    const r = await Promise.all(Array.from({ length: 10 }, () => avance('t1', c, 12)))
    const e = await sql(`select count(*)::int n from eventos_aprendizaje where capacitacion_id=$1 and tipo='VIDEO_VISTO'`, [id(c)])
    log('CP-789 10 reportes iguales a la vez:', r.map((x) => x.status).join(','), '| base:', await fila('t1', c), '| eventos:', e[0].n)
    expect((await fila('t1', c)).m).toBe(12); expect(e[0].n).toBe(2)
  })
  test('CP-790 · declarar el video como visto en guardar, evaluación o finalizar no funciona', async () => {
    const { c } = await curso(), m = await abrir('t1', c), ev = (await preguntasDe(c))[0].id
    const v = { version: m.versionRecorrido, ...(m.intento ? { intento: m.intento } : {}) }
    const g = await pedir('t1', 'PUT', `/mis-capacitaciones/${id(c)}/avance`, { ...v, completadas: [cap(c, 1)], respuestas: {}, posiciones: {} })
    const a = (await sql('select capsulas_completadas n from avances_capacitacion where capacitacion_id=$1', [id(c)]))[0]
    const x = await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/examen`)
    const f = await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/finalizar`, { ...v, secciones: [cap(c, 1)], respuestas: { [ev]: ['v'] } })
    log('CP-790 guardar:', g.status, 'cápsulas completadas =', a?.n, '| examen:', x.status, x.cuerpo.message, '| finalizar:', f.status, f.cuerpo.message)
    expect(a?.n).toBe(0); expect([x.status, f.status]).toEqual([409, 409])
  })
  test('CP-791 · valores no válidos se rechazan sin cambiar el avance', async () => {
    const { c } = await curso(); await avance('t1', c, 10)
    const malos = [{ segundo: -1 }, { segundo: '20' }, { segundo: null }, {}, { segundo: 86401 }, { segundo: 700 }, { segundo: 12, completada: true }]
    const r = []; for (const b of malos) r.push([JSON.stringify(b), (await avance('t1', c, 0, b)).status])
    log('CP-791', r, '| base:', await fila('t1', c))
    r.slice(0, 6).forEach((x) => expect(x[1]).toBe(400)); expect((await fila('t1', c)).done).toBe(false)
  })
  test('CP-792 · la reproducción normal, retroceder y repetir se aceptan', async () => {
    const { c } = await curso(); await ver('t1', c, 120)
    const a = await avance('t1', c, 60), b = await avance('t1', c, 120)
    log('CP-792 retroceder a 60:', a.status, a.cuerpo, '| repetir 120:', b.status)
    expect([a.status, b.status]).toEqual([200, 200]); expect((await fila('t1', c)).m).toBe(120)
  })
})

describe('HT-20 · CA-02 respuesta solo en el minuto alcanzado', () => {
  test('CP-793 · responder sin haber visto el video se rechaza', async () => {
    const { c, q } = await curso({ marcas: [300] }), r = await responder('t1', c, q[0])
    log('CP-793 pregunta del minuto 5:00, avance =', (await fila('t1', c))?.m ?? 0, '-> respuesta:', r.status, r.cuerpo, '| eventos:', await respuestas('t1', c))
    expect(r.status).toBeGreaterThanOrEqual(400); expect(await respuestas('t1', c)).toHaveLength(0)
  })
  test('CP-794 · justo antes se rechaza y en el minuto exacto se acepta', async () => {
    const { c, q } = await curso({ marcas: [90] }); await ver('t1', c, 89)
    const antes = await responder('t1', c, q[0], 'f'); log('CP-794 avance 89 de 90 ->', antes.status)
    await ver('t2', c, 90); const exacto = await responder('t2', c, q[0]); log('CP-794 avance', (await fila('t2', c)).m, 'de 90 ->', exacto.status)
    expect(exacto.status).toBe(200); expect(antes.status).toBeGreaterThanOrEqual(400)
  })
  test('CP-795 · no se puede responder una pregunta posterior a la alcanzada', async () => {
    const { c, q } = await curso({ marcas: [60, 500] }); await ver('t1', c, 60)
    expect((await responder('t1', c, q[0])).status).toBe(200)
    const r = await responder('t1', c, q[1]); log('CP-795 avance', (await fila('t1', c)).m, '-> pregunta de 500 s:', r.status, r.cuerpo)
    expect(r.status).toBeGreaterThanOrEqual(400)
  })
  test('CP-796 · tras reiniciar el intento hay que volver a llegar al minuto', async () => {
    const { c, q } = await curso({ dur: 100, marcas: [60], evaluacion: 2 }); await ver('t1', c, 60); await responder('t1', c, q[0]); await ver('t1', c, 100)
    const m = await abrir('t1', c), v = { version: m.versionRecorrido, ...(m.intento ? { intento: m.intento } : {}) }
    const ex = await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/examen`)
    const ids = (ex.cuerpo.preguntas ?? []).map((p) => p.id), resp = Object.fromEntries((ids.length ? ids : (await preguntasDe(c)).filter((p) => !p.capsula_id).map((p) => p.id)).map((i) => [i, ['f']]))
    const f = await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/finalizar`, { ...v, secciones: [cap(c, 1)], respuestas: resp })
    const re = await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/reintentar`)
    const r = await responder('t1', c, q[0])
    log('CP-796 examen:', ex.status, '| finalizar:', f.status, f.cuerpo.nota, f.cuerpo.aprobada, '| reintentar:', re.status, '| avance nuevo:', (await fila('t1', c))?.m ?? 0, '-> respuesta:', r.status)
    expect(re.status).toBeLessThan(300); expect(r.status).toBeGreaterThanOrEqual(400)
  })
})

describe('HT-20 · Detalle 1 · auditoría', () => {
  test('CP-797 · el avance manipulado queda registrado', async () => {
    const { c } = await curso(); await avance('t1', c, 10); const a = await filas(), r = await avance('t1', c, 600), d = dif(a, await filas())
    log('CP-797 salto rechazado:', r.status, '| filas nuevas en la base:', d)
    expect(r.status).toBe(422); expect(Object.keys(d).length).toBeGreaterThan(0)
  })
  test('CP-798 · la respuesta adelantada queda registrada como intento de manipulación', async () => {
    const { c, q } = await curso({ marcas: [300] }), a = await filas(), r = await responder('t1', c, q[0]), d = dif(a, await filas())
    log('CP-798 respuesta adelantada:', r.status, '| filas nuevas en la base:', d)
    expect(Object.keys(d).filter((t) => /audit|manipul|intento|seguridad/i.test(t)).length).toBeGreaterThan(0)
  })
})

describe('HT-20 · seguridad', () => {
  test('CP-799 · sin sesión, otro rol u otra empresa no pueden registrar', async () => {
    const { c, q } = await curso({ marcas: [30] }), r = []
    for (const [quien, u] of [['sin sesión', null], ['administrador', 'admin.a'], ['supervisor', 'sup.a'], ['trabajador de otra empresa', 'b001']])
      r.push([quien, (await avance(u, c, 5)).status, (await responder(u, c, q[0])).status])
    log('CP-799 [quién, avance, respuesta]', r, '| base:', await sql('select count(*)::int n from avances_capsula where capacitacion_id=$1', [id(c)]), await sql(`select count(*)::int n from eventos_aprendizaje where capacitacion_id=$1`, [id(c)]))
    expect(r.map((x) => x.slice(1))).toEqual([[401, 401], [403, 403], [403, 403], [404, 404]])
  })
})
