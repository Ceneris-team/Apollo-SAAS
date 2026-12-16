// QA HT-19 (APO-404) · eventos de aprendizaje inmutables y recálculo de notas, contra la API compilada y PostgreSQL. Datos ficticios.
const L = require('./qa_ht19_lib.cjs'), crypto = require('crypto'), path = require('path'), { execSync } = require('child_process')
const { id, uid, pedir, sql, crearCurso, cap, pesosDe, ponerPesos, publicar, rendir, esperada, eventos, abrir, contestar, preguntasDe, nota, recalcular, comoApi } = L
let n = 1000; const nuevo = async (o, pesos, redondeo) => { const c = await crearCurso(++n, o); if (pesos) { const r = await ponerPesos('admin.a', c, pesos, redondeo); if (r.status >= 300) throw new Error(JSON.stringify(r)) } const p = await publicar(c); if (p.status >= 300) throw new Error(JSON.stringify(p)); return c }
const punto = (m, extra) => ({ version: m.versionRecorrido, ...(m.intento ? { intento: m.intento } : {}), completadas: [], respuestas: {}, posiciones: {}, ...extra })
const guardar = (u, c, cuerpo) => pedir(u, 'PUT', `/mis-capacitaciones/${id(c)}/avance`, cuerpo)
const verVideo = (u, c, i, segundo) => pedir(u, 'POST', `/mis-capacitaciones/${id(c)}/capsulas/${cap(c, i)}/avance`, { segundo })
const contestarVideo = (u, c, i, p, o, clave = crypto.randomUUID()) => pedir(u, 'POST', `/mis-capacitaciones/${id(c)}/capsulas/${cap(c, i)}/preguntas/${p}/respuesta`, { clave, opciones: [o] })
const finalizar = async (u, c, respuestas, secciones) => { const m = await abrir(u, c); return pedir(u, 'POST', `/mis-capacitaciones/${id(c)}/finalizar`, { version: m.versionRecorrido, ...(m.intento ? { intento: m.intento } : {}), secciones: secciones ?? m.capsulas.filter((x) => x.tipo !== 'JUEGO').map((x) => x.id), respuestas }) }
const jugar = async (u, c, i, buenas, clave = crypto.randomUUID()) => { const [r] = await sql(`select id,contenido from juegos_revisiones where capsula_id=$1 and estado='PUBLISHED'`, [cap(c, i)]), m = await abrir(u, c); return pedir(u, 'POST', `/mis-capacitaciones/${id(c)}/capsulas/${cap(c, i)}/juego/intentos`, { clave, revisionId: r.id, ...(m.intento ? { intento: m.intento } : {}), answer: L.responder(r.contenido, buenas) }) }
const reciente = (e) => { const ms = Date.now() - new Date(e.ocurrido_en); expect(ms).toBeGreaterThan(-5000); expect(ms).toBeLessThan(60000) }
// Los cursos con eventos no se pueden borrar: cada corrida usa números nuevos.
beforeAll(async () => { n = (await sql(`select greatest(1000, max(right(id::text, 12))::bigint)::int n from (select id from capacitaciones where id::text like '40400000-%' offset 0) x where right(id::text, 12) < '000000003000'`))[0].n })
afterAll(() => L.cerrar())

describe('HT-19 · eventos de aprendizaje', () => {
  describe('CP-767 · ver un video', () => {
    test('cada avance deja su tramo, seguido y sin huecos, y el último dice completada', async () => {
      const c = await nuevo({ caps: [['video', 0]], evaluacion: 1 })
      for (const s of [2, 4, 20]) { await sql(`update avances_capsula set ultimo_reporte_en = ultimo_reporte_en - interval '30 seconds' where capacitacion_id=$1`, [id(c)]) /* simula el tiempo real de reproducción */; const r = await verVideo('t1', c, 1, s); expect([s, r.status]).toEqual([s, 200]) }
      const e = await eventos('t1', c); console.log('CP-767', JSON.stringify(e.map((x) => [x.tipo, x.datos])))
      expect(e.map((x) => x.tipo)).toEqual(Array(e.length).fill('VIDEO_VISTO')); expect(e[0].datos.desde).toBe(0); e.slice(1).forEach((x, i) => expect(x.datos.desde).toBe(e[i].datos.hasta)); expect(e.at(-1).datos).toMatchObject({ hasta: 20, completada: true }); e.forEach(reciente)
      await verVideo('t1', c, 1, 20); expect(await eventos('t1', c)).toHaveLength(e.length)
    })
  })
  describe('CP-768 · ver diapositivas', () => {
    test('un guardado por diapositiva deja un evento por diapositiva', async () => {
      const c = await nuevo({ caps: [['slides', 5]], evaluacion: 1 }), m = await abrir('t1', c)
      for (const d of [1, 2, 3]) expect((await guardar('t1', c, punto(m, { posiciones: { [cap(c, 1)]: { diapositiva: d } } }))).cuerpo.guardado).toBe(true)
      const e = await eventos('t1', c, 'DIAPOSITIVA_VISTA'); expect(e.map((x) => x.datos.diapositiva)).toEqual([1, 2, 3]); e.forEach(reciente)
    })
  })
  describe('CP-769 · ver una pantalla de texto', () => {
    test('abrir y completar una pantalla de texto deja un evento', async () => {
      const c = await nuevo({ caps: [['pantalla', 0, 'Normas de seguridad']], evaluacion: 1 }), m = await abrir('t1', c)
      expect((await pedir('t1', 'GET', `/capacitaciones/${id(c)}/capsulas/${cap(c, 1)}/pantalla`)).status).toBe(200)
      expect((await guardar('t1', c, punto(m, { seccionId: cap(c, 1), completadas: [cap(c, 1)] }))).cuerpo.guardado).toBe(true)
      const e = await eventos('t1', c); console.log('CP-769 eventos tras ver y completar la pantalla:', e.length); expect(e.length).toBeGreaterThan(0)
    })
  })
  describe('CP-770 · responder', () => {
    test('en el video, en una pantalla y en la evaluación final: un evento por envío', async () => {
      const c = await nuevo({ caps: [['video', 1], ['pantalla', 1]], evaluacion: 1 }), [v, p, f] = await preguntasDe(c)
      for (const o of ['f', 'v']) expect((await contestarVideo('t1', c, 1, v.id, o)).status).toBe(200)
      expect((await contestar('t1', c, cap(c, 2), p.id, ['f'])).cuerpo.correcta).toBe(false); expect((await contestar('t1', c, null, f.id, ['v'])).cuerpo.correcta).toBe(true)
      const e = await eventos('t1', c); expect(e.map((x) => [x.tipo, x.pregunta_id, x.capsula_id, x.opciones_elegidas, x.correcta, x.enunciado])).toEqual([
        ['RESPUESTA_PREGUNTA_VIDEO', v.id, cap(c, 1), ['f'], false, v.enunciado], ['RESPUESTA_PREGUNTA_VIDEO', v.id, cap(c, 1), ['v'], true, v.enunciado], ['RESPUESTA_PREGUNTA', p.id, cap(c, 2), ['f'], false, p.enunciado], ['RESPUESTA_PREGUNTA', f.id, null, ['v'], true, f.enunciado]]); e.forEach(reciente)
    })
  })
  describe('CP-771 · jugar', () => {
    test.each(['orden', 'vf', 'clasificar', 'pares', 'escenario', 'visor'])('%s: al terminar deja un evento con el resultado', async (j) => {
      const c = await nuevo({ caps: [[j, 4]], evaluacion: 1 }), r = await jugar('t1', c, 1, 2); expect(r.status).toBeLessThan(300)
      const e = await eventos('t1', c); expect(e).toHaveLength(1); expect(e[0]).toMatchObject({ tipo: 'JUEGO_TERMINADO', capsula_id: cap(c, 1), empresa_id: id(1) }); expect(e[0].datos.intentoJuegoId).toBe(r.cuerpo.intentoId); expect(e[0].datos.resultado.score).toEqual(r.cuerpo.resultado.score); reciente(e[0])
    })
  })
  describe('CP-772 · fecha, tipo y datos de la acción', () => {
    test('el evento de respuesta en pantalla dice el número de intento y la versión real de las preguntas', async () => {
      const c = await nuevo({ caps: [['pantalla', 1]], evaluacion: 1, intentos: 3 }), [p] = await preguntasDe(c), v = (await sql('select version_preguntas v from capacitaciones where id=$1', [id(c)]))[0].v
      await sql('update capacitaciones set version_preguntas=3 where id=$1', [id(c)])
      for (const o of ['f', 'v']) await contestar('t1', c, cap(c, 1), p.id, [o])
      const e = await eventos('t1', c, 'RESPUESTA_PREGUNTA'); console.log('CP-772', JSON.stringify(e.map((x) => ({ opciones: x.opciones_elegidas, correcta: x.correcta, numero_intento: x.numero_intento, version_preguntas: x.version_preguntas, datos: x.datos }))), 'versión real del curso: 3')
      expect(e.map((x) => [x.numero_intento, x.version_preguntas])).toEqual([[1, 3], [2, 3]])
    })
  })
  describe('CP-773 · inmutabilidad', () => {
    const intenta = async (f) => f().then((r) => `ACEPTADO (${r.rowCount ?? r.length} filas)`, (e) => `${e.code} ${e.message}`)
    test('ni la API ni el dueño de la tabla pueden modificar, borrar ni vaciar', async () => {
      const c = await nuevo({ evaluacion: 1, caps: [['pantalla', 0]] }), [p] = await preguntasDe(c); await contestar('t2', c, null, p.id, ['f']); const [a] = await eventos('t2', c), h = async () => (await sql('select count(*)::int n, md5(string_agg(e::text,$1 order by id)) h from eventos_aprendizaje e', ['|']))[0], antes = await h()
      const ops = { UPDATE: [`update eventos_aprendizaje set correcta=true where id='${a.id}'`], DELETE: [`delete from eventos_aprendizaje where id='${a.id}'`], TRUNCATE: ['truncate eventos_aprendizaje'], 'TRUNCATE CASCADE desde capacitaciones': ['truncate capacitaciones cascade'], 'INSERT … ON CONFLICT DO UPDATE': [`insert into eventos_aprendizaje select * from eventos_aprendizaje where id='${a.id}' on conflict (id) do update set correcta=true`], 'DISABLE TRIGGER (API)': [`alter table eventos_aprendizaje disable trigger eventos_aprendizaje_inmutables`, 'api'], 'DROP TRIGGER (API)': ['drop trigger eventos_aprendizaje_inmutables on eventos_aprendizaje', 'api'] }
      const r = []; for (const [k, [q, solo]] of Object.entries(ops)) { r.push([k, 'rol de la API', await intenta(() => comoApi(1, q))]); if (!solo) r.push([k, 'dueño', await intenta(() => sql(q))]) }
      console.log('CP-773\n' + r.map((x) => x.join(' · ')).join('\n')); r.forEach((x) => expect(x[2]).not.toMatch(/^ACEPTADO/)); expect(await h()).toEqual(antes)
    })
  })
  describe('CP-774 · el historial sobrevive a los cambios del curso', () => {
    test('editar o borrar la pregunta y la cápsula no altera ni borra el evento', async () => {
      const c = await nuevo({ caps: [['pantalla', 1]], evaluacion: 1 }), [p] = await preguntasDe(c); await contestar('t1', c, cap(c, 1), p.id, ['v']); const antes = await eventos('t1', c)
      await sql(`update preguntas set enunciado='Otro texto' where id=$1`, [p.id]); await sql('delete from preguntas where id=$1', [p.id]); await sql('delete from capsulas where id=$1', [cap(c, 1)]); expect(await eventos('t1', c)).toEqual(antes)
    })
    test('no se puede borrar al trabajador ni al curso que tienen eventos', async () => {
      const c = await nuevo({ caps: [['pantalla', 1]], evaluacion: 1 }), [p] = await preguntasDe(c); await contestar('t3', c, cap(c, 1), p.id, ['v'])
      await expect(sql('delete from usuarios where id=$1', [uid('t3')])).rejects.toThrow(/foreign key|llave/); expect(await eventos('t3', c)).toHaveLength(1)
    })
  })
  describe('CP-775 · repeticiones', () => {
    test('el mismo juego reenviado (reintento de red y a la vez) deja un solo evento', async () => { const c = await nuevo({ caps: [['vf', 2]], evaluacion: 1 }), k = crypto.randomUUID(); await Promise.all([jugar('t1', c, 1, 1, k), jugar('t1', c, 1, 1, k), jugar('t1', c, 1, 1, k)]); await jugar('t1', c, 1, 1, k); expect(await eventos('t1', c)).toHaveLength(1) })
    test('la misma respuesta del video reenviada deja un solo evento', async () => { const c = await nuevo({ caps: [['video', 1]], evaluacion: 1 }), [p] = await preguntasDe(c), k = crypto.randomUUID(); await Promise.all([1, 2, 3].map(() => contestarVideo('t1', c, 1, p.id, 'v', k))); expect(await eventos('t1', c)).toHaveLength(1) })
    test('finalizar tres veces a la vez deja una sola calificación', async () => { const c = await nuevo({ caps: [['pantalla', 0]], evaluacion: 1 }), [p] = await preguntasDe(c); await Promise.all([1, 2, 3].map(() => finalizar('t1', c, { [p.id]: ['f'] }))); expect(await eventos('t1', c, 'CURSO_CALIFICADO')).toHaveLength(1) })
  })
  describe('CP-776 · acciones rechazadas', () => {
    test('opción inválida, adelanto del video, cierre incompleto y curso no asignado no dejan evento', async () => {
      const c = await nuevo({ caps: [['video', 0], ['pantalla', 1]], evaluacion: 1 }), [p] = await preguntasDe(c), larga = await nuevo({ caps: [['video', 0]], evaluacion: 1 }), m = await abrir('t1', c)
      await sql(`update materiales_capacitacion set metadatos='{"duracionSegundos":600}' where capacitacion_id=$1`, [id(larga)]); await sql(`update capsulas set contenido='{"inicioSeg":0,"finSeg":600}' where capacitacion_id=$1`, [id(larga)])
      const r = { 'opción inexistente': (await contestar('t1', c, cap(c, 2), p.id, ['zz'])).status, 'sin opción': (await contestar('t1', c, cap(c, 2), p.id, [])).status, 'adelantar el video': (await verVideo('t1', larga, 1, 590)).status, 'finalizar sin ver el video': (await finalizar('t1', c, {})).status, 'versión vieja del recorrido': (await guardar('t1', c, punto(m, { version: '9:9' }))).status, 'trabajador de otra empresa': (await contestar('b001', c, cap(c, 2), p.id, ['v'])).status, 'sin sesión': (await pedir(null, 'POST', `/capacitaciones/${id(c)}/capsulas/${cap(c, 2)}/pantalla/preguntas/${p.id}`, { ids: ['v'] })).status }
      console.log('CP-776', JSON.stringify(r)); Object.values(r).forEach((s) => { expect(s).toBeGreaterThanOrEqual(400); expect(s).toBeLessThan(500) }); expect((await sql('select count(*)::int n from eventos_aprendizaje where capacitacion_id = any($1::uuid[])', [[id(c), id(larga)]]))[0].n).toBe(0)
    })
  })
  describe('CP-777 · aislamiento y vista previa', () => {
    test('otra empresa no ve, no crea y no recalcula eventos ajenos', async () => {
      const c = await nuevo({ caps: [['pantalla', 0]], evaluacion: 1 }), [p] = await preguntasDe(c); await finalizar('t1', c, { [p.id]: ['v'] }); const [e] = await eventos('t1', c, 'CURSO_CALIFICADO')
      expect((await comoApi(1, 'select count(*)::int n from eventos_aprendizaje where capacitacion_id=$1', [id(c)])).rows[0].n).toBe(1); expect((await comoApi(2, 'select count(*)::int n from eventos_aprendizaje where empresa_id=$1', [id(1)])).rows[0].n).toBe(0)
      await expect(comoApi(2, `insert into eventos_aprendizaje(id,empresa_id,usuario_id,capacitacion_id,tipo,clave,datos) values(gen_random_uuid(),$1,$2,$3,'VIDEO_VISTO',gen_random_uuid(),'{}')`, [id(1), uid('t1'), id(c)])).rejects.toThrow(/row-level security/); await expect(recalcular('t1', c, e.id, 2)).rejects.toThrow('Evento de calificación no encontrado.')
    })
    test('la vista previa del administrador no deja eventos', async () => { const c = await nuevo({ caps: [['pantalla', 1]], evaluacion: 1 }), [p, f] = await preguntasDe(c); expect((await contestar('admin.a', c, cap(c, 1), p.id, ['v'])).status).toBeLessThan(300); expect((await contestar('admin.a', c, null, f.id, ['v'])).status).toBeLessThan(300); expect((await sql('select count(*)::int n from eventos_aprendizaje where capacitacion_id=$1', [id(c)]))[0].n).toBe(0) })
  })

  describe('CP-778 · la nota recalculada es igual a la registrada', () => {
    const caps = [['video', 2], ['orden', 4], ['vf', 3], ['pantalla', 1]], casos = [[{ 1: 1, 2: 2, 3: 1, 4: 0, EV: 2 }], [{ 1: 0, 2: 0, 3: 0, 4: 0, EV: 0 }], [{}], [{ 1: 2, 2: 1, 3: 2, 4: 1, EV: 1 }]]
    const P = { 1: 12.5, 2: 33.33, 3: 17.17, 4: 7, EV: 30 }, el = { 1: 2, 2: 4, 3: 3, 4: 1, EV: 3 }
    test.each(['DOS_DECIMALES', 'ENTERO_MEDIO_ARRIBA', 'ENTERO_TRUNCADO'])('con pesos · %s', async (red) => {
      const c = await nuevo({ caps, evaluacion: 3 }, P, red), filas = []
      for (const [i, [ac]] of casos.entries()) { const u = 't' + (10 + i), r = await rendir(u, c, ac), [e] = await eventos(u, c, 'CURSO_CALIFICADO'), x = esperada(Object.entries(P).map(([k, p]) => [p, ac[k] ?? el[k], el[k]]), red); filas.push([await nota(u, c), await recalcular(u, c, e.id), x]); expect(filas.at(-1)).toEqual([x, x, x]); expect(r.cuerpo.nota).toBe(x) }
      console.log('CP-778', red, '[registrada, recalculada, esperada]', JSON.stringify(filas))
    })
    test('sin pesos', async () => { const c = await nuevo({ caps, evaluacion: 3 }), f = []; for (const [i, [ac]] of casos.entries()) { const u = 't' + (10 + i); await rendir(u, c, ac); const [e] = await eventos(u, c, 'CURSO_CALIFICADO'), a = await nota(u, c), b = await recalcular(u, c, e.id); f.push([a, b]); expect(b).toBe(a) } console.log('CP-778 sin pesos [registrada, recalculada]', JSON.stringify(f)) })
  })
  describe('CP-779 · varios intentos y reactivación', () => {
    test('cada calificación se recalcula igual a la nota de ese momento', async () => {
      const c = await nuevo({ caps: [['vf', 4]], evaluacion: 4, intentos: 3, min: 19 }), reg = []
      const rinde = async (ac) => { const r = await rendir('t1', c, ac), e = (await eventos('t1', c, 'CURSO_CALIFICADO')).at(-1); reg.push([e.id, r.cuerpo.nota, await nota('t1', c)]) }
      await rinde({ 1: 2, EV: 2 }); expect((await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/reintentar`)).status).toBeLessThan(300); await rinde({ 1: 0, EV: 1 }); expect((await pedir('t1', 'POST', `/mis-capacitaciones/${id(c)}/reintentar`)).status).toBeLessThan(300); await rinde({ 1: 3, EV: 3 })
      expect((await pedir('admin.a', 'POST', `/capacitaciones/${id(c)}/intentos/${uid('t1')}/reactivar`)).status).toBeLessThan(300); await rinde({ 1: 1, EV: 0 })
      const rec = []; for (const [e, resp, guardada] of reg) { const x = await recalcular('t1', c, e); rec.push([resp, guardada, x]); expect([guardada, x]).toEqual([resp, resp]) } console.log('CP-779 [respuesta, registrada, recalculada]', JSON.stringify(rec)); expect(rec[1][0]).toBe(rec[0][0]); expect(rec[3][0]).toBeLessThan(rec[2][0])
    })
    test('OBS · una nota anterior a HT-19 no tiene evento de calificación', async () => { expect(await nota('t40', 4 * 100)).toBe(15); expect(await eventos('t40', 400, 'CURSO_CALIFICADO')).toHaveLength(0) })
  })
  describe('CP-780 · cambios posteriores al cierre', () => {
    test('cambiar pesos, redondeo, respuestas correctas o el juego no cambia el recálculo', async () => {
      const c = await nuevo({ caps: [['vf', 3]], evaluacion: 3 }, { 1: 40, EV: 60 }); await rendir('t1', c, { 1: 1, EV: 2 }); const a = await nota('t1', c), [e] = await eventos('t1', c, 'CURSO_CALIFICADO')
      await sql(`update capacitaciones set pesos_nota=$2, redondeo_nota='ENTERO_TRUNCADO' where id=$1`, [id(c), JSON.stringify(pesosDe(c, { 1: 99, EV: 1 }))]); await sql(`update preguntas set opciones='[{"id":"v","texto":"V","correcta":false},{"id":"f","texto":"F","correcta":true}]' where capacitacion_id=$1`, [id(c)]); await sql(`update juegos_revisiones set contenido='{}' where capsula_id=$1`, [cap(c, 1)]).catch(() => {}); expect(await recalcular('t1', c, e.id)).toBe(a)
    })
  })
  describe('CP-781 · la nota sale de los eventos de cada acción', () => {
    /** Reconstrucción de QA: solo con los eventos de respuesta. `cual` = primera o última respuesta de cada pregunta. */
    const reconstruir = async (u, c, cual) => { const p = await preguntasDe(c), e = await eventos(u, c, 'RESPUESTA_PREGUNTA'); return (20 * p.filter((x) => { const s = e.filter((y) => y.pregunta_id === x.id); return (cual === 'primera' ? s[0] : s.at(-1))?.correcta }).length) / p.length }
    test('si lo enviado al finalizar es lo respondido, coincide', async () => { const c = await nuevo({ caps: [['pantalla', 2]], evaluacion: 2 }), p = await preguntasDe(c), r = {}; for (const [i, x] of p.entries()) { r[x.id] = [i < 3 ? 'v' : 'f']; await contestar('t1', c, x.capsula_id, x.id, r[x.id]) } expect((await finalizar('t1', c, r)).cuerpo.nota).toBe(15); expect(await reconstruir('t1', c, 'última')).toBe(15) })
    test('si respondió mal y al finalizar llega otra respuesta, la nota sigue a los eventos', async () => {
      const c = await nuevo({ caps: [['pantalla', 2]], evaluacion: 2 }), p = await preguntasDe(c); for (const x of p) expect((await contestar('t1', c, x.capsula_id, x.id, ['f'])).cuerpo.correcta).toBe(false)
      const r = await finalizar('t1', c, Object.fromEntries(p.map((x) => [x.id, ['v']]))), q = await reconstruir('t1', c, 'última'); const p2 = await finalizar('t2', c, Object.fromEntries(p.map((x) => [x.id, ['v']]))); console.log('CP-781 otro trabajador finaliza sin ninguna respuesta registrada: nota', p2.cuerpo.nota, '· eventos de respuesta', (await eventos('t2', c, 'RESPUESTA_PREGUNTA')).length, '(aceptar respuestas sin validar es de HT-20)'); console.log('CP-781 nota registrada', r.cuerpo.nota, 'aprobada', r.cuerpo.aprobada, '· nota según los eventos de respuesta', q); expect(await nota('t1', c)).toBe(q)
    })
  })
  describe('CP-782 · el recálculo se puede ejecutar', () => {
    test('alguna ruta, tarea o script llama a recalcularNota', () => { const s = execSync('git grep -nE "recalcularNota\\b" -- apps packages', { cwd: path.resolve(__dirname, '../../..'), encoding: 'utf8' }).trim().split('\n'); console.log('CP-782 usos de recalcularNota:\n' + s.join('\n')); expect(s.filter((x) => !/async recalcularNota\(/.test(x)).length).toBeGreaterThan(0) })
  })
})
