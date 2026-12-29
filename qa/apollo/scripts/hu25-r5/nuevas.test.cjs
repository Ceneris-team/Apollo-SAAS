// QA HU-25 (APO-120) R5 · dev f882c5f · casos nuevos alrededor del arreglo 976e373b: ruta de video por material y origen al mover. API 3325, copia k0.
const test = require('node:test'), assert = require('node:assert'), fs = require('fs'), cp = require('child_process')
const R = 'C:/Proyectos/APOLO/Apollo-SAAS', B = require('../base/hu25_r5.json'), API = 'http://127.0.0.1:3325/api', Bucket = 'apollo-qa-hu25-r5'
const id = (n) => `25250000-0000-4000-8000-${String(n).padStart(12, '0')}`, DB = B.db + '_k0'
const psql = (s) => cp.execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', DB, '-v', 'ON_ERROR_STOP=1', '-At'], { input: s, encoding: 'utf8' }).trim()
const ck = {}
async function sesion(u, sub = 'qa-hu25-a') {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'http://localhost:5525' }, body: JSON.stringify({ usuario: `hu25.${u}`, password: B.clave, subdominio: sub }) })
  assert.strictEqual(r.status, 200); ck[u] = r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ')
}
const pide = async (u, ruta, m = 'GET', d) => { const r = await fetch(API + ruta, { method: m, headers: { origin: 'http://localhost:5525', 'content-type': 'application/json', ...(u ? { cookie: ck[u] } : {}) }, body: d && JSON.stringify(d) }); const t = await r.text(); let j; try { j = JSON.parse(t) } catch {} return { s: r.status, j, t } }
const video = (u, curso, mat) => pide(u, `/capacitaciones/${id(curso)}/materiales/${id(mat)}/video`)
const limpio = (t) => String(t).replace(/\?X-Amz[^"]*/g, '?<firma>').slice(0, 260)
const req = require('module').createRequire(R + '/apps/api/package.json')
test.before(async () => {
  psql(`begin; delete from preguntas; insert into preguntas select * from qa_snap_preguntas; delete from capsulas where capacitacion_id='${id(207)}'; delete from materiales_capacitacion where capacitacion_id='${id(207)}'; delete from asignaciones_trabajador where capacitacion_id='${id(207)}'; delete from capacitaciones where id='${id(207)}';
  insert into capacitaciones (id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado) values ('${id(207)}','${id(1)}','${id(102)}','QA HU25 Orden','x','Seguridad',30,3,'PUBLISHED');
  insert into asignaciones_trabajador(empresa_id,capacitacion_id,usuario_id) values('${id(1)}','${id(207)}','${id(104)}'); commit;`)
  const mat = (n, base, ext, render) => psql(`insert into materiales_capacitacion(empresa_id,id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,metadatos,render_estado,render,transcripcion,actualizado_en) select empresa_id,'${id(n)}','${id(207)}',creado_por_id,gen_random_uuid(),'Mat ${n}.${ext}',extension,bytes,hashes,'empresas/${id(1)}/capacitaciones/${id(207)}/${id(n)}.${ext}','LISTO',metadatos,render_estado,${render ? `jsonb_set(render,'{prefijo}','"empresas/${id(1)}/capacitaciones/${id(207)}/render/${id(n)}/qa/"')` : 'null'},transcripcion,now() from materiales_capacitacion where id='${id(base)}'`)
  mat(371, 303, 'pdf', true); mat(372, 301, 'mp4'); mat(373, 301, 'mp4')
  const cap = (n, m, tipo, o, c) => psql(`insert into capsulas(empresa_id,id,capacitacion_id,material_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) values('${id(1)}','${id(n)}','${id(207)}','${id(m)}','${id(102)}','${tipo}','Cap ${n}',${o},'${JSON.stringify(c)}',now())`)
  cap(571, 371, 'DIAPOSITIVAS', 1, { desde: 1, hasta: 2 }); cap(572, 371, 'DIAPOSITIVAS', 2, { desde: 3, hasta: 5 }); cap(573, 372, 'VIDEO', 3, { inicioSeg: 0, finSeg: 120 })
  const c = JSON.parse(fs.readFileSync(__dirname + '/../hu20-s3/s3.json')).identities[0].credentials[0], { S3Client, PutObjectCommand } = req('@aws-sdk/client-s3')
  const s3 = new S3Client({ region: 'us-east-1', endpoint: 'http://127.0.0.1:4566', forcePathStyle: true, credentials: { accessKeyId: c.accessKey, secretAccessKey: c.secretKey } })
  const k = (n, e) => `empresas/${id(1)}/capacitaciones/${id(207)}/${id(n)}.${e}`
  await s3.send(new PutObjectCommand({ Bucket, Key: k(371, 'pdf'), Body: '%PDF-1.4\n% PDF original completo de QA, 5 paginas\n%%EOF', ContentType: 'application/pdf' }))
  for (const n of [372, 373]) await s3.send(new PutObjectCommand({ Bucket, Key: k(n, 'mp4'), Body: fs.readFileSync(__dirname + '/v.mp4'), ContentType: 'video/mp4' }))
  for (const u of ['sup1', 'sup2', 'admin', 'trab']) await sesion(u); await sesion('adminb', 'qa-hu25-b')
})
test('CP-1137a el supervisor y el administrador obtienen el video por material y se descarga', async () => {
  for (const u of ['sup1', 'admin']) { const r = await video(u, 201, 301); assert.strictEqual(r.s, 200, r.t); assert.deepStrictEqual([r.j.estado, r.j.tipo, r.j.capsula], ['LISTO', 'video/mp4', null]); assert.strictEqual((await fetch(r.j.url, { headers: { range: 'bytes=0-99' } })).status, 206) }
})
test('CP-1137b aislamiento: otra empresa, otro supervisor, sin sesión y material de otro curso o empresa', async () => {
  const x = [['adminb', 201, 301], ['sup2', 201, 301], [null, 201, 301], ['sup1', 201, 341], ['sup1', 201, 361], ['adminb', 204, 301], ['sup1', 201, 999]], o = []
  for (const [u, c, m] of x) { const r = await video(u, c, m); o.push(`${u} curso ${c} material ${m}: ${r.s}`); assert.ok([401, 403, 404].includes(r.s), `${u} ${c} ${m}: ${r.s} ${limpio(r.t)}`) }
  console.log(o.join(' | '))
})
test('CP-1137c el trabajador no obtiene nada de un curso en borrador ni de uno publicado que no tiene asignado', async () => {
  for (const [c, m] of [[201, 301], [206, 361]]) { const r = await video('trab', c, m); console.log(c, r.s); assert.ok([403, 404].includes(r.s), limpio(r.t)) }
})
test('CP-1138a control: el video de la cápsula 3 está bloqueado para el trabajador por la ruta de cápsula', async () => {
  const r = await pide('trab', `/capacitaciones/${id(207)}/capsulas/${id(573)}/video`); console.log(r.s, r.t); assert.strictEqual(r.s, 409)
})
test('CP-1138b orden de cápsulas: el mismo video tampoco se entrega al trabajador por la ruta de material', async () => {
  const r = await video('trab', 207, 372); console.log(r.s, limpio(r.t)); if (r.s === 200) console.log('descarga del video:', (await fetch(r.j.url, { headers: { range: 'bytes=0-99' } })).status)
  assert.ok([403, 404, 409].includes(r.s), `la ruta de cápsula responde 409 y la de material ${r.s}`)
})
test('CP-1138c un video que no está en ninguna cápsula del curso no se entrega al trabajador', async () => {
  const r = await video('trab', 207, 373); console.log(r.s, limpio(r.t)); assert.ok([403, 404, 409].includes(r.s), `responde ${r.s}`)
})
test('CP-1138d ¿puede el trabajador conocer el identificador del material bloqueado con sus propias pantallas?', async () => {
  const o = {}; for (const [n, ruta] of [['lista', '/mis-capacitaciones'], ['cápsulas', `/mis-capacitaciones/${id(207)}/capsulas`], ['diapositivas de la cápsula 1', `/capacitaciones/${id(207)}/capsulas/${id(571)}/diapositivas`], ['diapositivas de la cápsula 2 (bloqueada)', `/capacitaciones/${id(207)}/capsulas/${id(572)}/diapositivas`]]) { const r = await pide('trab', ruta); o[n] = `${r.s} · video 372: ${r.t.includes(id(372))} · PDF 371: ${r.t.includes(id(371))}` }
  console.log(JSON.stringify(o, null, 1))
})
test('CP-1139a un PDF no se entrega como video (supervisor)', async () => {
  const r = await video('sup1', 207, 371); console.log(r.s, limpio(r.t)); assert.ok([400, 404].includes(r.s), `responde ${r.s} con tipo ${r.j?.tipo}`)
})
test('CP-1139b el trabajador no obtiene el PDF original completo por la ruta de video', async () => {
  const r = await video('trab', 207, 371); let d = ''; if (r.s === 200) { const f = await fetch(r.j.url); d = `${f.status} ${(await f.text()).slice(0, 50).replace(/\n/g, ' ')}` }
  console.log(r.s, limpio(r.t), '\n  descarga:', d); assert.ok([400, 403, 404, 409].includes(r.s), `responde ${r.s} y la descarga da «${d}»`)
})
test('CP-1140 estados: en proceso, con error y subida sin terminar', async () => {
  const o = []; for (const [e, v, m] of [['LISTO', 'PROCESANDO', null], ['LISTO', 'PENDIENTE', null], ['LISTO', 'ERROR', 'Motivo de QA'], ['PROCESANDO', 'NO_APLICA', null]]) { psql(`update materiales_capacitacion set estado='${e}',video_estado='${v}',video_motivo=${m ? `'${m}'` : 'null'} where id='${id(373)}'`); const r = await video('sup1', 207, 373); o.push([r.s, r.j.estado, r.j.motivo, r.j.url]) }
  console.log(JSON.stringify(o)); assert.deepStrictEqual(o, [[200, 'PROCESANDO', null, null], [200, 'PROCESANDO', null, null], [200, 'ERROR', 'Motivo de QA', null], [200, 'PROCESANDO', null, null]])
})
// Mover dentro del mismo material
const version = () => Number(psql(`select version_preguntas from capacitaciones where id='${id(201)}'`))
const mover = async (q, k, segundo = null) => { const r = await pide('sup1', `/capacitaciones/${id(201)}/preguntas/${id(q)}`, 'PUT', { tipo: 'OPCION_UNICA', enunciado: 'Movida', explicacion: 'x', opciones: [{ texto: 'Sí', correcta: true }, { texto: 'No', correcta: false }], capsulaId: k && id(k), segundo, version: version() }); assert.strictEqual(r.s, 200, r.t) }
const fuente = async (q) => (await pide('sup1', `/capacitaciones/${id(201)}/preguntas/${id(q)}/fuente`)).j
const ver = (f) => ({ etiqueta: f.etiqueta, capsula: f.capsula?.titulo ?? null, ...(f.diapositiva ? { rango: `${f.diapositiva.desde}-${f.diapositiva.hasta}`, imagen: f.diapositiva.url?.match(/qa\/(\d+)-/)?.[1] } : { tramo: `${f.video?.inicioSeg}-${f.video?.finSeg}` }) })
test('CP-1141a CA1: pregunta con rango 1–2 movida a otra cápsula del mismo PDF (3–5): sigue mostrando su rango', async () => {
  psql(`update capsulas set contenido='{"desde":1,"hasta":2}' where id='${id(503)}'; insert into capsulas(empresa_id,id,capacitacion_id,material_id,creado_por_id,tipo,titulo,orden,contenido,actualizado_en) select empresa_id,'${id(506)}',capacitacion_id,material_id,creado_por_id,tipo,'Manual del arnés, parte 2',9,'{"desde":3,"hasta":5}',now() from capsulas where id='${id(503)}' on conflict do nothing; update preguntas set fuente='{"tipo":"DIAPOSITIVA","desde":1,"hasta":2,"materialId":"${id(303)}"}' where id='${id(604)}'`)
  const a = ver(await fuente(604)); await mover(604, 506); const b = ver(await fuente(604)); console.log('antes ', JSON.stringify(a), '\n  después', JSON.stringify(b)); assert.deepStrictEqual([b.rango, b.imagen], [a.rango, a.imagen])
})
test('CP-1141b CA1: pregunta de la diapositiva 2 movida a la cápsula 3–5 del mismo PDF: misma diapositiva y sin nombrar otra cápsula como origen', async () => {
  const a = ver(await fuente(603)); await mover(603, 506); const b = ver(await fuente(603)); console.log('antes ', JSON.stringify(a), '\n  después', JSON.stringify(b)); assert.strictEqual(b.imagen, '2'); assert.strictEqual(b.capsula, a.capsula, `la diapositiva 2 no está en «${b.capsula}»`)
})
test('CP-1141c CA1: pregunta de video 0:10 movida a otra cápsula del mismo video: mismo tramo y misma cápsula de origen', async () => {
  const a = ver(await fuente(601)); await mover(601, 502, 90); const b = ver(await fuente(601)); console.log('antes ', JSON.stringify(a), '\n  después', JSON.stringify(b)); assert.deepStrictEqual(b, a)
})
test.after(() => psql(`begin; delete from preguntas; insert into preguntas select * from qa_snap_preguntas; delete from capsulas where id='${id(506)}'; update capsulas set contenido='{"desde":1,"hasta":5}' where id='${id(503)}'; commit;`))
