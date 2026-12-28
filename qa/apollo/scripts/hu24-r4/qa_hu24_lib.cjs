// QA HU-24 · utilidades comunes: sesiones, cursos con video transcrito (simulado) y guion de la IA.
const { sec, API, WEB, RAIZ, id, PCTRL } = require('./qa_hu24_env.cjs'), { randomUUID } = require('crypto'), { Pool } = require('module').createRequire(RAIZ + '/apps/api/package.json')('pg'), { capsula, pregunta } = require('./qa_hu24_ia.cjs')
const CTRL = 'http://127.0.0.1:' + PCTRL
let pool; const sql = async (q, p) => (await (pool ??= new Pool({ connectionString: sec.admin, max: 3 })).query(q, p)).rows, cerrar = () => pool?.end()
const cookies = {}, sesion = async (u, e = 'a') => cookies[u] ??= await (async () => { const r = await fetch(API + '/api/auth/login', { method: 'POST', headers: { 'content-type': 'application/json', origin: WEB }, body: JSON.stringify({ usuario: u, password: sec.usuario, subdominio: 'qa-hu24-' + e }) }); if (!r.ok) throw Error(`login ${u}: ${r.status}`); return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; ') })()
const pide = async (k, m, ruta, b) => { const r = await fetch(`${API}/api/capacitaciones/${ruta}`, { method: m, headers: { origin: WEB, ...(k ? { cookie: k } : {}), ...(b !== undefined ? { 'content-type': 'application/json' } : {}) }, ...(b !== undefined ? { body: JSON.stringify(b) } : {}) }); const t = await r.text(); let j; try { j = JSON.parse(t) } catch { j = t } return { s: r.status, j, msg: [].concat(j?.message ?? '').join(' | ') } }
const guion = (...g) => fetch(CTRL + '/__guion', { method: 'POST', body: JSON.stringify(g) }), llamadas = async () => (await fetch(CTRL + '/__llamadas')).json()
/** Frases seguidas de `paso` segundos hasta `dur`. */
const frases = (dur, paso = 20) => { const s = []; for (let a = 0, i = 1; a < dur; a += paso, i++) s.push({ inicioSeg: a, finSeg: Math.min(a + paso, dur), texto: `Frase ${i} sobre trabajo en altura.` }); return s }
async function curso({ dur = 480, segs, ext = 'mp4', estadoMat = 'LISTO', estado = 'DRAFT', dueno = 1, empresa = 1, meta, titulo = 'Trabajo en altura' } = {}) {
  const c = randomUUID(), m = randomUUID(), t = segs === undefined ? frases(dur) : segs
  await sql(`insert into capacitaciones(id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,nota_minima,intentos,estado) values($1,$2,$3,$4,'Curso QA HU-24','Seguridad',20,14,3,$5::"EstadoCapacitacion")`, [c, id(1, empresa), id(2, dueno), titulo, estado])
  await sql(`insert into materiales_capacitacion(id,empresa_id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,actualizado_en,metadatos,transcripcion,transcripcion_disponible) values($1,$2,$3,$4,gen_random_uuid(),$5,$6,1000,'["x"]',$7,$8::"EstadoMaterial",now(),$9,$10,$11)`, [m, id(1, empresa), c, id(2, dueno), 'altura.' + ext, ext, 'qa-hu24/' + m, estadoMat, JSON.stringify(meta ?? { duracionSegundos: dur }), t === null ? null : JSON.stringify(t), !!t])
  return { c, m } }
const generar = async (k, x, o = {}) => pide(k, 'POST', `${x.c}/capsulas/generar-desde-transcripcion`, { materialId: x.m, version: 0, ...o })
const capsulas = c => sql('select id,titulo,descripcion,orden,contenido,generada_por_ia ia from capsulas where capacitacion_id=$1 order by orden', [c]), preguntas = c => sql('select id,capsula_id,enunciado,opciones,explicacion,segundo,orden,origen from preguntas where capacitacion_id=$1 order by orden', [c])
const creditos = async m => (await sql("select coalesce(sum(creditos),0)::int n,count(*)::int k from movimientos_creditos_ia where referencia=$1 or referencia in (select 'devolucion:'||id from movimientos_creditos_ia where referencia=$1)", [m]))[0]
const tramos = async c => (await capsulas(c)).map(x => [x.contenido.inicioSeg, x.contenido.finSeg])
/** Publica por la API (enviar y publicar), con el puesto del trabajador asignado. */
const publicarCurso = async (k, c) => { await sql('insert into asignaciones_capacitacion(id,capacitacion_id,puesto_id,asignado_por_id) values(gen_random_uuid(),$1,$2,$3)', [c, id(12, 1), id(2, 1)]); const e = await pide(k, 'POST', c + '/revision/enviar', {}), p = await pide(k, 'POST', c + '/revision/publicar', {}); const [{ estado }] = await sql('select estado from capacitaciones where id=$1', [c]); return estado === 'PUBLISHED' ? estado : `${estado}: ${e.msg} ${p.msg}` }
/** Petición del trabajador a /mis-capacitaciones. */
const mis = (k, m, ruta, b) => pide(k, m, '../mis-capacitaciones/' + ruta, b)
/** Deja validado lo visto hasta `seg` (en vez de esperar varios minutos de video). */
const visto = (c, cap, seg) => sql(`insert into avances_capsula(id,empresa_id,usuario_id,capacitacion_id,capsula_id,segundo_maximo,ultimo_reporte_en,saldo_seg,actualizado_en) values(gen_random_uuid(),$1,$2,$3,$4,$5,now()-interval '20 seconds',20,now())`, [id(1, 1), id(2, 3), c, cap, seg])
module.exports = { publicarCurso, mis, visto, sql, cerrar, sesion, pide, guion, llamadas, frases, curso, generar, capsulas, preguntas, creditos, tramos, capsula, pregunta, id }
