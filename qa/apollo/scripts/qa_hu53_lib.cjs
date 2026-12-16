// QA HU-53 · utilidades: sesión, cursos ficticios, recorrido real del trabajador por la API y nota esperada (cálculo propio, con fracciones exactas).
const path = require('path'), crypto = require('crypto'), req = require('module').createRequire(path.resolve(__dirname, '../../../apps/api/package.json'))
const { Client } = req('pg'), sec = require('../_local/hu53/secretos.json'), API = process.env.API ?? 'http://localhost:3153/api'
const id = (n) => '24300000-0000-4000-8000-' + String(n).padStart(12, '0')
const real = (u) => (/^t\d+$/.test(u) ? 't' + u.slice(1).padStart(3, '0') : u)
const cookies = {}
const ses = (u) => (cookies[u] ??= (async () => { const r = await fetch(API + '/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subdominio: /^b\d|\.b$/.test(u) ? 'qa-hu53-b' : 'qa-hu53-a', usuario: real(u), password: sec.usuario }) }); if (!r.ok) throw new Error(`login ${u}: ${r.status} ${await r.text()}`); return r.headers.getSetCookie().find((c) => c.startsWith('apollo_access=')).split(';')[0] })())
async function pedir(u, metodo, ruta, json) { const r = await fetch(API + ruta, { method: metodo, headers: { ...(u && { cookie: await ses(u) }), ...(json !== undefined && { 'content-type': 'application/json' }) }, body: json !== undefined ? JSON.stringify(json) : undefined }); const t = await r.text(); let cuerpo; try { cuerpo = JSON.parse(t) } catch { cuerpo = t } return { status: r.status, cuerpo } }
async function sql(q, v) { const c = new Client({ connectionString: sec.admin }); await c.connect(); try { return (await c.query(q, v)).rows } finally { await c.end() } }

// --- Juegos ficticios: k elementos cada uno
const config = (k) => ({ pointsPerHit: 1, passingScore: k, requireCompletion: true })
const n = (k) => Array.from({ length: k }, (_, i) => i + 1)
const juegos = {
  orden: (k) => ({ templateId: 'drag_drop_blocks', version: '1.0', config: config(k), data: { steps: n(k).map((i) => ({ id: 's' + i, texto: 'Paso ' + i, explanation: 'Va en el lugar ' + i })) } }),
  vf: (k) => ({ templateId: 'true_false', version: '1.0', config: config(k), data: { opciones: [{ id: 'v', texto: 'Verdadero' }, { id: 'f', texto: 'Falso' }], items: n(k).map((i) => ({ id: 'i' + i, texto: 'Afirmación ' + i, opcionesIds: ['v', 'f'], correctaId: 'v', explanation: 'Es verdadera' })) } }),
  clasificar: (k) => ({ templateId: 'classify_blocks', version: '1.0', config: config(k), data: { opciones: [{ id: 'a', texto: 'EPP' }, { id: 'b', texto: 'Herramienta' }], items: n(k).map((i) => ({ id: 'i' + i, texto: 'Objeto ' + i, opcionesIds: ['a', 'b'], correctaId: 'a', explanation: 'Es EPP' })) } }),
  pares: (k) => ({ templateId: 'match_pairs', version: '1.0', config: config(k), data: { opciones: n(k).map((i) => ({ id: 'o' + i, texto: 'Destino ' + i })), items: n(k).map((i) => ({ id: 'i' + i, texto: 'Origen ' + i, opcionesIds: n(k).map((j) => 'o' + j), correctaId: 'o' + i, explanation: 'Va con ' + i })) } }),
  escenario: (k) => ({ templateId: 'decision_scenario', version: '1.0', config: config(k), data: { opciones: [{ id: 'a', texto: 'Detener el trabajo' }, { id: 'b', texto: 'Continuar' }], items: n(k).map((i) => ({ id: 'i' + i, texto: 'Situación ' + i, opcionesIds: ['a', 'b'], correctaId: 'a', explanation: 'Primero la seguridad' })) } }),
  visor: () => ({ templateId: 'document_viewer', version: '1.0', assets: { doc: '/qa.pdf' }, config: config(1), data: { title: 'Manual', documentAsset: 'doc', pages: 2 } }),
}
/** Respuesta con exactamente `buenas` aciertos (en orden y pares no existe «todas menos una»). */
function responder(j, buenas) {
  if (j.templateId === 'document_viewer') return { lastPage: j.data.pages }
  const rotar = (a) => (a.length > 1 ? [...a.slice(0, 0), ...a.slice(1), a[0]] : a)
  if (j.templateId === 'drag_drop_blocks') { const ids = j.data.steps.map((s) => s.id); return [...ids.slice(0, buenas), ...rotar(ids.slice(buenas))] }
  const it = j.data.items
  if (j.templateId === 'match_pairs') { const c = it.map((x) => x.correctaId), r = [...c.slice(0, buenas), ...rotar(c.slice(buenas))]; return it.map((x, i) => ({ itemId: x.id, opcionId: r[i] })) }
  return it.map((x, i) => ({ itemId: x.id, opcionId: i < buenas ? x.correctaId : x.opcionesIds.find((o) => o !== x.correctaId) }))
}
const VF = JSON.stringify([{ id: 'v', texto: 'Verdadero', correcta: true }, { id: 'f', texto: 'Falso', correcta: false }])
/** Curso en borrador. caps: ['video',preguntas] · ['pantalla',preguntas] · [juego,k]. `evaluacion` = preguntas sueltas del banco. */
async function crearCurso(num, { titulo = 'Curso ' + num, caps = [], evaluacion = 0, min, intentos = 3, autor = 100, empresa = 1 } = {}) {
  const c = new Client({ connectionString: sec.admin }); await c.connect(); const q = (t, v) => c.query(t, v); let orden = 0
  const pregunta = (capsula, texto, seg) => { orden++; return q(`insert into preguntas(id,empresa_id,capacitacion_id,capsula_id,creado_por_id,tipo,enunciado,opciones,explicacion,segundo,orden,actualizado_en) values($1,$2,$3,$4,$5,'VERDADERO_FALSO',$6,$7,'Porque sí.',$8,$9,now())`, [id(num * 1000 + orden), id(empresa), id(num), capsula, id(autor), texto, VF, seg ?? null, orden]) }
  await q(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos${min === undefined ? '' : ',nota_minima'}) values($1,$2,$3,$4,'Ficticio','Seguridad',10,$5${min === undefined ? '' : ',$6'})`, [id(num), id(empresa), id(autor), titulo, intentos, ...(min === undefined ? [] : [min])])
  let i = 0
  for (const [tipo, k, nombre] of caps) { i++; const cap = id(num * 100 + i), comun = [cap, id(empresa), id(num), id(autor)]
    if (tipo === 'video') { const m = id(num * 100 + 50 + i)
      await q(`insert into materiales_capacitacion(id,empresa_id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,metadatos,actualizado_en) values($1,$2,$3,$4,gen_random_uuid(),'video.mp4','mp4',1000,'["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',$5,'LISTO','{"duracionSegundos":20}',now())`, [m, id(empresa), id(num), id(autor), 'qa-hu53/' + m])
      await q(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,material_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,$5,'VIDEO',$6,$7,'{"inicioSeg":0,"finSeg":20}',now())`, [...comun, m, nombre ?? 'Video ' + i, i]); for (let p = 1; p <= k; p++) await pregunta(cap, `Video ${i} · pregunta ${p}`, p * 3) }
    else if (tipo === 'slides') { const m = id(num * 100 + 50 + i), pre = `empresas/${id(empresa)}/capacitaciones/${id(num)}/render/${m}/r1/`
      const render = { version: 1, prefijo: pre, paginas: k, anchos: [480, 1280, 2560], hojas: Array.from({ length: k }, () => ({ ancho: 1600, alto: 900, lqip: 'data:image/webp;base64,UklGRiIAAABXRUJQVlA4IBYAAAAwAQCdASoBAAEADsD+JaQAA3AAAAAA' })) }
      await q(`insert into materiales_capacitacion(id,empresa_id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,metadatos,render_estado,render,actualizado_en) values($1,$2,$3,$4,gen_random_uuid(),'diapositivas.pdf','pdf',1000,'["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]',$5,'LISTO',$6,'LISTO',$7,now())`, [m, id(empresa), id(num), id(autor), 'qa-hu53/' + m, JSON.stringify({ paginas: k }), JSON.stringify(render)])
      await q(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,material_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,$5,'DIAPOSITIVAS',$6,$7,$8,now())`, [...comun, m, nombre ?? 'Diapositivas ' + i, i, JSON.stringify({ desde: 1, hasta: k })]) }
    else if (tipo === 'pantalla') { await q(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'DIAPOSITIVAS',$5,$6,'{"texto":"Lee y continúa."}',now())`, [...comun, nombre ?? 'Pantalla ' + i, i]); for (let p = 1; p <= (k ?? 0); p++) await pregunta(cap, `Pantalla ${i} · pregunta ${p}`) }
    else { await q(`insert into capsulas(id,empresa_id,capacitacion_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values($1,$2,$3,$4,'JUEGO',$5,$6,'{}',now())`, [...comun, nombre ?? `Juego ${tipo}`, i]); await q(`insert into juegos_revisiones(id,empresa_id,capsula_id,contenido) values($1,$2,$3,$4)`, [id(num * 100 + 70 + i), id(empresa), cap, JSON.stringify(juegos[tipo](k))]) } }
  for (let p = 1; p <= evaluacion; p++) await pregunta(null, `Evaluación · pregunta ${p}`)
  await q(`insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) select $1,$2,id from usuarios where rol='TRABAJADOR' and empresa_id=$1`, [id(empresa), id(num)]); await c.end(); return num
}
const cap = (num, i) => (i === 'EV' ? 'EVALUACION' : id(num * 100 + Number(i)))
const pesosDe = (num, p) => Object.fromEntries(Object.entries(p).map(([i, v]) => [cap(num, i), v]))
const verPesos = (u, num) => pedir(u, 'GET', `/capacitaciones/${id(num)}/pesos-nota`)
/** PUT real de los pesos: p = {1:20, 2:30, EV:50} (posición de la cápsula o EV). */
const ponerPesos = (u, num, p, redondeo = 'DOS_DECIMALES') => pedir(u, 'PUT', `/capacitaciones/${id(num)}/pesos-nota`, { pesos: p && pesosDe(num, p), redondeo })
async function publicar(num, u = 'admin.a') { const a = await pedir(u, 'POST', `/capacitaciones/${id(num)}/revision/enviar`); if (a.status >= 300) return a; return pedir('admin.a', 'POST', `/capacitaciones/${id(num)}/revision/publicar`) }
/** Recorrido completo del trabajador por la API: responde, juega y finaliza. ac = {1:aciertos, EV:aciertos}. */
async function rendir(u, num, ac = {}) {
  const curso = id(num), mio = (await pedir(u, 'GET', `/mis-capacitaciones/${curso}/capsulas`)).cuerpo, intento = mio.intento ? { intento: mio.intento } : {}
  const preguntas = await sql('select id,capsula_id from preguntas where capacitacion_id=$1 order by orden', [curso]), respuestas = {}
  for (const c of mio.capsulas) { const i = Number(c.id.slice(-12)) - num * 100, suyas = preguntas.filter((p) => p.capsula_id === c.id), buenas = ac[i] ?? Infinity
    if (c.tipo === 'VIDEO') { for (const [k, p] of suyas.entries()) for (const o of k < buenas ? ['v'] : ['f', 'v']) { const r = await pedir(u, 'POST', `/mis-capacitaciones/${curso}/capsulas/${c.id}/preguntas/${p.id}/respuesta`, { clave: crypto.randomUUID(), opciones: [o] }); if (r.status !== 200) throw new Error('video ' + JSON.stringify(r)) }
      const r = await pedir(u, 'POST', `/mis-capacitaciones/${curso}/capsulas/${c.id}/avance`, { segundo: 20 }); if (r.status !== 200) throw new Error('avance ' + JSON.stringify(r)) }
    else if (c.tipo === 'JUEGO') { const [rev] = await sql(`select id,contenido from juegos_revisiones where capsula_id=$1 and estado='PUBLISHED' order by publicado_en desc limit 1`, [c.id]); const r = await pedir(u, 'POST', `/mis-capacitaciones/${curso}/capsulas/${c.id}/juego/intentos`, { clave: crypto.randomUUID(), revisionId: rev.id, ...intento, answer: responder(rev.contenido, buenas) }); if (r.status >= 300) throw new Error('juego ' + JSON.stringify(r)) }
    else suyas.forEach((p, k) => (respuestas[p.id] = [k < buenas ? 'v' : 'f'])) }
  preguntas.filter((p) => !p.capsula_id).forEach((p, k) => (respuestas[p.id] = [k < (ac.EV ?? Infinity) ? 'v' : 'f']))
  return pedir(u, 'POST', `/mis-capacitaciones/${curso}/finalizar`, { version: mio.versionRecorrido, ...intento, secciones: mio.capsulas.filter((c) => c.tipo !== 'JUEGO').map((c) => c.id), respuestas })
}
/** Nota esperada según el ticket: Σ peso × aciertos/elementos, sobre 20. Fracciones con BigInt, sin usar el código del producto. partes = [[peso, aciertos, elementos], …] */
function esperada(partes, redondeo = 'DOS_DECIMALES') {
  let num = 0n, den = 1n
  for (const [p, a, e] of partes) { const x = BigInt(Math.round(p * 100)) * BigInt(a), y = BigInt(e); num = num * y + x * den; den *= y }
  num *= 20n; den *= 10000n
  if (redondeo === 'ENTERO_TRUNCADO') return Number(num / den)
  if (redondeo === 'ENTERO_MEDIO_ARRIBA') return Number((2n * num + den) / (2n * den))
  return Number((200n * num + den) / (2n * den)) / 100
}
// --- HU-53
const uid = (u) => (u === 'b001' ? id(301) : id(200 + Number(u.slice(1))))
/** Eventos del trabajador en el curso, en el orden en que se insertaron. */
const eventos = (u, num, tipo) => sql(`select * from eventos_aprendizaje where usuario_id=$1 and capacitacion_id=$2 ${tipo ? `and tipo='${tipo}'` : ''} order by ocurrido_en, ctid`, [uid(u), id(num)])
const abrir = async (u, num) => (await pedir(u, 'GET', `/mis-capacitaciones/${id(num)}/capsulas`)).cuerpo
/** Igual que la pantalla: POST por cada pregunta. capsula = null → evaluación final. */
const contestar = (u, num, capsula, pregunta, ids) => pedir(u, 'POST', `/capacitaciones/${id(num)}/${capsula ? `capsulas/${capsula}/pantalla` : 'practica'}/preguntas/${pregunta}`, { ids })
const preguntasDe = (num) => sql('select id,capsula_id,enunciado,tipo from preguntas where capacitacion_id=$1 order by orden', [id(num)])
const nota = async (u, num) => (await sql('select mejor_nota n from avances_capacitacion where usuario_id=$1 and capacitacion_id=$2', [uid(u), id(num)]))[0]?.n
/** Ejecuta el método real del producto (CierreCursoService.recalcularNota) con el rol de la API y el contexto de la empresa. */
let servicio
async function recalcular(u, num, eventoId, empresa = 1) {
  if (!servicio) { process.env.DATABASE_URL = sec.run; const d = path.resolve(__dirname, '../../../apps/api/dist'); const { PrismaService } = require(d + '/prisma/prisma.service.js'), { CierreCursoService } = require(d + '/mis-capacitaciones/cierre-curso.service.js'); const db = new PrismaService(); servicio = { db, s: new CierreCursoService(db) } }
  return servicio.db.withTenantContext(id(empresa), false, () => servicio.s.recalcularNota(id(empresa), uid(u), id(num), eventoId))
}
const cerrar = () => servicio?.db.$disconnect()
/** Consulta con el rol de la API (sin BYPASSRLS) dentro del contexto de una empresa. */
async function comoApi(empresa, q, v) { const c = new Client({ connectionString: sec.run }); await c.connect(); try { await c.query('begin'); await c.query("select set_config('app.empresa_id',$1,true), set_config('app.is_platform','false',true)", [id(empresa)]); const r = await c.query(q, v); await c.query('commit'); return r } finally { await c.end() } }
module.exports = { uid, eventos, abrir, contestar, preguntasDe, nota, recalcular, cerrar, comoApi, responder, id, real, pedir, sql, juegos, crearCurso, cap, pesosDe, verPesos, ponerPesos, publicar, rendir, esperada, sec, API }
// --- HU-53: evaluación final sorteada
const examen = (u, num) => pedir(u, 'POST', `/mis-capacitaciones/${id(num)}/examen`)
const reintentar = (u, num) => pedir(u, 'POST', `/mis-capacitaciones/${id(num)}/reintentar`)
/** Completa las actividades anteriores a la evaluación, salvo las posiciones de `omitir`. */
async function completar(u, num, omitir = []) {
  const m = await abrir(u, num), v = { version: m.versionRecorrido, ...(m.intento ? { intento: m.intento } : {}) }, respuestas = {}, hechas = []
  const todas = await preguntasDe(num)
  for (const c of m.capsulas) { const i = Number(c.id.slice(-12)) - num * 100; if (omitir.includes(i)) continue
    const suyas = todas.filter((p) => p.capsula_id === c.id)
    if (c.tipo === 'VIDEO') { for (const p of suyas) await pedir(u, 'POST', `/mis-capacitaciones/${id(num)}/capsulas/${c.id}/preguntas/${p.id}/respuesta`, { clave: crypto.randomUUID(), opciones: ['v'] }); const r = await pedir(u, 'POST', `/mis-capacitaciones/${id(num)}/capsulas/${c.id}/avance`, { segundo: 20 }); if (r.status !== 200) throw new Error('video ' + JSON.stringify(r)) }
    else if (c.tipo === 'JUEGO') { const [rev] = await sql(`select id,contenido from juegos_revisiones where capsula_id=$1 and estado='PUBLISHED' order by publicado_en desc limit 1`, [c.id]); const r = await pedir(u, 'POST', `/mis-capacitaciones/${id(num)}/capsulas/${c.id}/juego/intentos`, { clave: crypto.randomUUID(), revisionId: rev.id, ...(m.intento ? { intento: m.intento } : {}), answer: responder(rev.contenido, Infinity) }); if (r.status >= 300) throw new Error('juego ' + JSON.stringify(r)) }
    else suyas.forEach((p) => (respuestas[p.id] = ['v']))
    hechas.push(c.id) }
  const g = await pedir(u, 'PUT', `/mis-capacitaciones/${id(num)}/avance`, { ...v, completadas: hechas, respuestas: {}, posiciones: {} }); if (g.status !== 200) throw new Error('guardar ' + JSON.stringify(g))
  return { v, respuestas, secciones: m.capsulas.filter((c) => c.tipo !== 'JUEGO').map((c) => c.id) }
}
/** Finaliza respondiendo lo sorteado; `buenas` = aciertos en la evaluación. */
const terminar = (u, num, paso, ex, buenas = 0, mas = {}) => pedir(u, 'POST', `/mis-capacitaciones/${id(num)}/finalizar`, { ...paso.v, secciones: paso.secciones, respuestas: { ...paso.respuestas, ...Object.fromEntries(ex.preguntas.map((p, k) => [p.id, [k < buenas ? 'v' : 'f']])), ...mas } })
/** Un intento completo; devuelve los ids sorteados en orden y el resultado. */
async function intento(u, num, buenas = 0) { const p = await completar(u, num), e = await examen(u, num); if (e.status !== 200) throw new Error('examen ' + JSON.stringify(e)); const f = await terminar(u, num, p, e.cuerpo, buenas); if (f.status >= 300) throw new Error('finalizar ' + JSON.stringify(f)); return { ids: e.cuerpo.preguntas.map((x) => x.id), textos: e.cuerpo.preguntas.map((x) => x.enunciado), fin: f, examen: e.cuerpo, paso: p } }
const cantidad = (num, k) => sql('update capacitaciones set preguntas_evaluacion=$1 where id=$2', [k, id(num)])
Object.assign(module.exports, { examen, reintentar, completar, terminar, intento, cantidad })
