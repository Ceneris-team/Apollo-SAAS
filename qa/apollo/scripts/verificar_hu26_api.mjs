// QA HU-26 (APO-124) · API del banco de preguntas: crear los 3 tipos (CA1), reglas por tipo (detalle 1),
// anclaje a una cápsula de video (CA2), recorte/borrado de cápsulas con preguntas, concurrencia, estados,
// permisos y aislamiento entre empresas.
// Uso: node qa/apollo/scripts/verificar_hu26_api.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu26_fixture.sql recién cargado (el script modifica los cursos 201, 205, 207 y 208).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3120', salida = 'hu26-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const ui = leerEnv('.env.qa.ui');
const PASS = ui.QA_UI_PASSWORD;
const id = (n) => `26260000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = { api: id(201), ajeno: id(202), rev: id(203), b: id(204), obs: id(205), pub: id(206), lleno: id(207), capLlena: id(208) };
const K = { v30: id(501), vFull: id(502), diap: id(503), mov: id(504), ajena: id(511), b: id(541), obs: id(551), llena: id(581) };
const Q = { rev: id(621), b: id(641) };

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
const msg = (b) => (typeof b === 'object' && b ? [].concat(b.message ?? '').join(' | ') : String(b)).slice(0, 200);
const ok2 = (r) => r.status >= 200 && r.status < 300;

const resultados = [];
const ingles = new Set();
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado, obtenido, resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const st = (r, extra = '') => `${r.status}${extra ? ' · ' + extra : ''}${r.status >= 400 ? ' · «' + msg(r.body) + '»' : ''}`;
const anotarIngles = (r) => { for (const m of [].concat(r.body?.message ?? [])) if (/ must | should | property /.test(m)) ingles.add(m); };

const sup1 = await login('hu26.sup1.a', 'qa-hu26-a');
const sup2 = await login('hu26.sup2.a', 'qa-hu26-a');
const adminA = await login('hu26.admin.a', 'qa-hu26-a');
const adminB = await login('hu26.admin.b', 'qa-hu26-b');
const trab = await login('hu26.trab.a', 'qa-hu26-a');
const su = await login(ui.QA_UI_USUARIO);

const P = `/capacitaciones/${C.api}/preguntas`;
let banco = (await api(sup1, 'GET', P)).body;
let v = banco.version;
const base1 = { enunciado: '¿Cuál es el EPP mínimo para entrar a planta?', explicacion: 'El casco, los lentes y los zapatos de seguridad son obligatorios en planta.' };
const unica = (extra = {}) => ({ tipo: 'OPCION_UNICA', ...base1, opciones: [{ texto: 'Casco, lentes y zapatos', correcta: true }, { texto: 'Solo casco', correcta: false }, { texto: 'Ninguno', correcta: false }], ...extra });
const multiple = (extra = {}) => ({ tipo: 'OPCION_MULTIPLE', enunciado: '¿Qué elementos son EPP?', explicacion: 'Casco y guantes son EPP; el celular no.', opciones: [{ texto: 'Casco', correcta: true }, { texto: 'Guantes', correcta: true }, { texto: 'Celular', correcta: false }, { texto: 'Radio', correcta: false }], ...extra });
const vf = (esVerdadera, extra = {}) => ({ tipo: 'VERDADERO_FALSO', enunciado: 'Se puede entrar a planta sin casco.', explicacion: 'Falso: el casco es obligatorio.', esVerdadera, ...extra });

// ---------- CP-228 · CA1 · crear los 3 tipos: se guardan al final del banco ----------
check('CP-228', 'GET banco inicial', '200 · vacío · editable · límites 100/10/5 s · 3 cápsulas de video (sin la de diapositivas)',
  `200 · ${banco.preguntas?.length} preguntas · editable=${banco.capacitacion?.editable} · ${JSON.stringify(banco.limites)} · video ${banco.capsulasVideo?.map(c => `${c.titulo} ${c.inicioSeg}-${c.finSeg}`).join(', ')}`,
  banco.preguntas?.length === 0 && banco.capacitacion.editable && banco.limites.maxPreguntas === 100 && banco.capsulasVideo.length === 3 && !banco.capsulasVideo.some(c => c.id === K.diap));
let r = await api(sup1, 'POST', P, { ...unica(), version: v });
let p = r.body.preguntas?.at(-1);
check('CP-228', 'Crear OPCION_UNICA (3 opciones, 1 correcta, explicación)', '201 · orden 1 · origen MANUAL · ids a,b,c · versión +1 · suelta',
  st(r, `orden ${p?.orden} · ${p?.origen} · ${p?.opciones?.map(o => `${o.id}${o.correcta ? '✓' : ''}`).join(',')} · versión ${v}→${r.body.version} · cápsula ${p?.capsulaId}`),
  ok2(r) && p.orden === 1 && p.origen === 'MANUAL' && p.opciones.map(o => o.id).join('') === 'abc' && p.opciones[0].correcta && r.body.version === v + 1 && p.capsulaId === null && p.explicacion === base1.explicacion);
v = r.body.version;
const idUnica = p?.id;
r = await api(sup1, 'POST', P, { ...multiple(), version: v });
p = r.body.preguntas?.at(-1);
check('CP-228', 'Crear OPCION_MULTIPLE (2 de 4 correctas)', '201 · orden 2 · 2 correctas', st(r, `orden ${p?.orden} · correctas ${p?.opciones?.filter(o => o.correcta).map(o => o.id)}`), ok2(r) && p.orden === 2 && p.opciones.filter(o => o.correcta).length === 2);
v = r.body.version;
r = await api(sup1, 'POST', P, { ...vf(false), version: v });
p = r.body.preguntas?.at(-1);
check('CP-228', 'Crear VERDADERO_FALSO con esVerdadera=false', '201 · orden 3 · opciones v/f fijas · correcta «Falso»', st(r, `orden ${p?.orden} · ${JSON.stringify(p?.opciones)}`), ok2(r) && p.orden === 3 && p.opciones.find(o => o.correcta)?.texto === 'Falso' && p.opciones.length === 2);
v = r.body.version;
check('CP-228', 'Persistencia en la BD', '3 filas, orden 1..3, origen MANUAL, creado por Sup A1', sql(`SELECT string_agg(orden || ':' || tipo || ':' || origen, ' ' ORDER BY orden) || ' · autor ' || count(DISTINCT creado_por_id) FROM preguntas WHERE capacitacion_id='${C.api}'`),
  sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}' AND origen='MANUAL' AND creado_por_id='${id(102)}'`) === '3');

// ---------- CP-229 · reglas por tipo (detalle 1) y campos obligatorios ----------
const negativos = [
  ['Sin explicación', unica({ explicacion: '' })],
  ['Explicación solo espacios', unica({ explicacion: '   ' })],
  ['Sin enunciado', unica({ enunciado: '' })],
  ['Enunciado de 501 caracteres', unica({ enunciado: 'x'.repeat(501) })],
  ['Explicación de 1001 caracteres', unica({ explicacion: 'x'.repeat(1001) })],
  ['Opción de 201 caracteres', unica({ opciones: [{ texto: 'x'.repeat(201), correcta: true }, { texto: 'B', correcta: false }] })],
  ['ÚNICA con 1 opción', unica({ opciones: [{ texto: 'A', correcta: true }] })],
  ['ÚNICA con 7 opciones', unica({ opciones: 'ABCDEFG'.split('').map((t, i) => ({ texto: t, correcta: i === 0 })) })],
  ['ÚNICA con 2 correctas', unica({ opciones: [{ texto: 'A', correcta: true }, { texto: 'B', correcta: true }, { texto: 'C', correcta: false }] })],
  ['ÚNICA sin correcta', unica({ opciones: [{ texto: 'A', correcta: false }, { texto: 'B', correcta: false }] })],
  ['Opción vacía', unica({ opciones: [{ texto: 'A', correcta: true }, { texto: '  ', correcta: false }] })],
  ['Opciones repetidas (mayúsculas y espacios)', unica({ opciones: [{ texto: 'Casco', correcta: true }, { texto: ' casco ', correcta: false }] })],
  ['MÚLTIPLE con 2 opciones', multiple({ opciones: [{ texto: 'A', correcta: true }, { texto: 'B', correcta: false }] })],
  ['MÚLTIPLE con 1 correcta', multiple({ opciones: [{ texto: 'A', correcta: true }, { texto: 'B', correcta: false }, { texto: 'C', correcta: false }] })],
  ['MÚLTIPLE con todas correctas', multiple({ opciones: [{ texto: 'A', correcta: true }, { texto: 'B', correcta: true }, { texto: 'C', correcta: true }] })],
  ['V/F sin esVerdadera', vf(undefined)],
  ['V/F con opciones propias', vf(true, { opciones: [{ texto: 'Sí', correcta: true }, { texto: 'No', correcta: false }] })],
  ['ÚNICA con esVerdadera', unica({ esVerdadera: true })],
  ['Tipo inexistente', unica({ tipo: 'ABIERTA' })],
  ['Forzar origen IA', unica({ origen: 'IA' })],
  ['Forzar orden', unica({ orden: 1 })],
];
for (const [nombre, cuerpo] of negativos) {
  r = await api(sup1, 'POST', P, { ...cuerpo, version: v });
  anotarIngles(r);
  check('CP-229', nombre, '400 con mensaje y sin guardar', st(r), r.status === 400);
}
check('CP-229', 'Ningún rechazo se guardó', 'Siguen 3 preguntas', sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`), sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`) === '3');
for (const [nombre, cuerpo, n] of [['ÚNICA con 6 opciones (máximo)', unica({ opciones: 'ABCDEF'.split('').map((t, i) => ({ texto: t, correcta: i === 5 })) }), 6], ['MÚLTIPLE con 6 opciones y 5 correctas', multiple({ opciones: 'ABCDEF'.split('').map((t, i) => ({ texto: t, correcta: i > 0 })) }), 6], ['Límites exactos 500 / 1000 / 200', unica({ enunciado: 'e'.repeat(500), explicacion: 'x'.repeat(1000), opciones: [{ texto: 'o'.repeat(200), correcta: true }, { texto: 'B', correcta: false }] }), 2]]) {
  r = await api(sup1, 'POST', P, { ...cuerpo, version: v });
  p = r.body.preguntas?.at(-1);
  check('CP-229', nombre, `201 · ${n} opciones`, st(r, `${p?.opciones?.length} opciones · ids ${p?.opciones?.map(o => o.id).join('')}`), ok2(r) && p.opciones.length === n);
  if (ok2(r)) v = r.body.version;
}
r = await api(sup1, 'POST', P, { ...unica({ enunciado: '  Espacios   al  inicio  ', opciones: [{ texto: '  Uno   dos ', correcta: true }, { texto: 'Tres', correcta: false }] }), version: v });
p = r.body.preguntas?.at(-1);
check('CP-229', 'Espacios sobrantes', 'Se recortan en enunciado y opciones', st(r, `«${p?.enunciado}» · «${p?.opciones?.[0]?.texto}»`), ok2(r) && p.enunciado === 'Espacios   al  inicio' && p.opciones[0].texto === 'Uno dos');
if (ok2(r)) v = r.body.version;

// ---------- CP-231 · CA2 · anclar a una cápsula de video ----------
const anclar = (capsulaId, segundo, extra = {}) => ({ ...vf(true, { enunciado: `Pregunta en ${segundo} s`, ...extra }), capsulaId, segundo });
r = await api(sup1, 'POST', P, { ...anclar(K.v30, 42), version: v });
p = r.body.preguntas?.at(-1);
check('CP-231', 'Anclar en 0:42 a la cápsula 0:30–2:00', '201 · capsulaId de la cápsula · segundo 42 (absoluto del material)', st(r, `cápsula …${p?.capsulaId?.slice(-3)} · segundo ${p?.segundo}`), ok2(r) && p.capsulaId === K.v30 && p.segundo === 42);
if (ok2(r)) v = r.body.version;
const idAnclada42 = p?.id;
for (const [nombre, cuerpo, esperado] of [
  ['Segundo 29.9 (antes del inicio 0:30)', anclar(K.v30, 29.9), 400],
  ['Segundo 119.1 (después de finSeg-1)', anclar(K.v30, 119.1), 400],
  ['Segundo 45 (a 3 s de la de 42)', anclar(K.v30, 45), 400],
  ['Segundo 46.96 (se redondea a 47.0 → justo 5 s)', anclar(K.v30, 46.96), 201],
  ['Segundo 119 (último permitido)', anclar(K.v30, 119), 201],
  ['Segundo 30 (inicio exacto)', anclar(K.v30, 30), 201],
  ['Cápsula de DIAPOSITIVAS', anclar(K.diap, 10), 400],
  ['Cápsula de otra capacitación (Sup A2)', anclar(K.ajena, 10), 404],
  ['Cápsula de otra empresa', anclar(K.b, 10), 404],
  ['capsulaId sin segundo', { ...vf(true), capsulaId: K.vFull }, 400],
  ['segundo sin capsulaId', { ...vf(true), segundo: 10 }, 400],
  ['Segundo negativo', anclar(K.vFull, -1), 400],
  ['Segundo con 4 decimales', anclar(K.vFull, 10.12345), 400],
  ['MOV 0:00–0:30 en 0:15', anclar(K.mov, 15), 201],
]) {
  r = await api(sup1, 'POST', P, { ...cuerpo, version: v });
  anotarIngles(r);
  p = r.body.preguntas?.at(-1);
  const okE = esperado === 201 ? ok2(r) : r.status === esperado;
  check('CP-231', nombre, String(esperado), st(r, ok2(r) ? `segundo ${p?.segundo}` : ''), okE);
  if (ok2(r)) v = r.body.version;
}
// límite por cápsula: la cápsula llena del curso 208 ya tiene 10
let b208 = (await api(adminA, 'GET', `/capacitaciones/${C.capLlena}/preguntas`)).body;
r = await api(adminA, 'POST', `/capacitaciones/${C.capLlena}/preguntas`, { ...anclar(K.llena, 115), version: b208.version });
check('CP-231', 'Pregunta 11 en una cápsula con 10', '400 «hasta 10 preguntas»', st(r), r.status === 400 && /10/.test(msg(r.body)));
r = await api(adminA, 'POST', `/capacitaciones/${C.capLlena}/preguntas`, { ...vf(true), version: b208.version });
check('CP-231', 'En la misma capacitación, suelta en el banco', '201 (el límite es por cápsula)', st(r), ok2(r));

// ---------- CP-230 · editar, duplicar, eliminar y límite de 100 ----------
banco = (await api(sup1, 'GET', P)).body; v = banco.version;
const antes = banco.preguntas.length;
r = await api(sup1, 'PUT', `${P}/${idUnica}`, { ...multiple({ enunciado: 'Editada a varias correctas' }), version: v });
p = r.body.preguntas?.find(x => x.id === idUnica);
check('CP-230', 'PUT cambia el tipo de ÚNICA a MÚLTIPLE', '200 · conserva orden y origen · nuevo tipo', st(r, `orden ${p?.orden} · ${p?.tipo} · ${p?.origen}`), ok2(r) && p.orden === 1 && p.tipo === 'OPCION_MULTIPLE' && p.origen === 'MANUAL');
if (ok2(r)) v = r.body.version;
r = await api(sup1, 'PUT', `${P}/${idAnclada42}`, { ...anclar(K.v30, 50), version: v });
check('CP-230', 'PUT mueve el ancla de 42 a 50 s (a 3 s de la de 47)', '400 (separación); la propia no cuenta', st(r), r.status === 400);
r = await api(sup1, 'PUT', `${P}/${idAnclada42}`, { ...anclar(K.v30, 37), version: v });
check('CP-230', 'PUT mueve el ancla de 42 a 37 s', '200 (no choca consigo misma)', st(r, `segundo ${r.body.preguntas?.find(x => x.id === idAnclada42)?.segundo}`), ok2(r));
if (ok2(r)) v = r.body.version;
r = await api(sup1, 'POST', `${P}/${idAnclada42}/duplicar?version=${v}`);
p = r.body.preguntas?.at(-1);
check('CP-230', 'Duplicar una anclada', '201 · copia al final, MANUAL y suelta', st(r, `orden ${p?.orden}/${r.body.preguntas?.length} · ${p?.origen} · cápsula ${p?.capsulaId}`), ok2(r) && p.orden === antes + 1 && p.capsulaId === null && p.segundo === null);
if (ok2(r)) v = r.body.version;
r = await api(sup1, 'DELETE', `${P}/${banco.preguntas[1].id}?version=${v}`);
const ordenes = r.body.preguntas?.map(x => x.orden).join(',');
check('CP-230', 'Eliminar la pregunta 2', '200 · orden compacto 1..n', st(r, ordenes), ok2(r) && ordenes === Array.from({ length: antes }, (_, i) => i + 1).join(','));
if (ok2(r)) v = r.body.version;
r = await api(sup1, 'DELETE', `${P}/${Q.b}?version=${v}`);
check('CP-230', 'Eliminar una pregunta de la empresa B por la ruta propia', '404', st(r), r.status === 404);
let b207 = (await api(adminA, 'GET', `/capacitaciones/${C.lleno}/preguntas`)).body;
r = await api(adminA, 'POST', `/capacitaciones/${C.lleno}/preguntas`, { ...vf(true), version: b207.version });
check('CP-230', 'Pregunta 101', '400 «hasta 100»', st(r), r.status === 400 && /100/.test(msg(r.body)));
r = await api(adminA, 'POST', `/capacitaciones/${C.lleno}/preguntas/${b207.preguntas[0].id}/duplicar?version=${b207.version}`);
check('CP-230', 'Duplicar con 100', '400 «hasta 100»', st(r), r.status === 400);

// ---------- CP-232 · recortar o borrar una cápsula con preguntas ancladas ----------
let caps = (await api(sup1, 'GET', `/capacitaciones/${C.api}/capsulas`)).body;
const anclAntes = sql(`SELECT count(*) FROM preguntas WHERE capsula_id='${K.v30}'`);
r = await api(sup1, 'PATCH', `/capacitaciones/${C.api}/capsulas/${K.v30}`, { inicioSeg: 30, finSeg: 45, version: caps.version });
check('CP-232', 'Recortar la cápsula a 0:30–0:45 (deja fuera 47 y 119)', '409 PREGUNTAS_ANCLADAS con la lista; sin cambios', st(r, `${r.body.codigo} · ${r.body.preguntas?.map(x => x.segundo).join(', ')}`), r.status === 409 && r.body.codigo === 'PREGUNTAS_ANCLADAS' && r.body.preguntas?.length === 2);
r = await api(sup1, 'PATCH', `/capacitaciones/${C.api}/capsulas/${K.v30}`, { inicioSeg: 30, finSeg: 45, version: caps.version, desanclarPreguntas: true });
const tras = sql(`SELECT coalesce(string_agg(segundo::text, ',' ORDER BY segundo), '') FROM preguntas WHERE capsula_id='${K.v30}'`);
check('CP-232', 'Repetir con desanclarPreguntas=true', '200 · quedan ancladas solo las de 30 y 37; las otras 2 sueltas en el banco', st(r, `ancladas ${tras} (antes ${anclAntes}) · total banco ${sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`)}`), ok2(r) && tras === '30,37');
caps = (await api(sup1, 'GET', `/capacitaciones/${C.api}/capsulas`)).body;
r = await api(sup1, 'DELETE', `/capacitaciones/${C.api}/capsulas/${K.mov}?version=${caps.version}`);
check('CP-232', 'Borrar la cápsula MOV con una pregunta', '409 PREGUNTAS_ANCLADAS', st(r, r.body.codigo), r.status === 409 && r.body.codigo === 'PREGUNTAS_ANCLADAS');
const totalAntes = sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`);
r = await api(sup1, 'DELETE', `/capacitaciones/${C.api}/capsulas/${K.mov}?version=${caps.version}&desanclarPreguntas=true`);
check('CP-232', 'Borrar con desanclarPreguntas=true', '200 · la cápsula se borra y la pregunta queda en el banco', st(r, `preguntas ${totalAntes}→${sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`)} · cápsula ${sql(`SELECT count(*) FROM capsulas WHERE id='${K.mov}'`)}`), ok2(r) && sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`) === totalAntes && sql(`SELECT count(*) FROM capsulas WHERE id='${K.mov}'`) === '0');
caps = (await api(sup1, 'GET', `/capacitaciones/${C.api}/capsulas`)).body;
r = await api(sup1, 'PATCH', `/capacitaciones/${C.api}/capsulas/${K.vFull}`, { titulo: 'Solo cambio el título', version: caps.version });
check('CP-232', 'Editar el título de una cápsula sin preguntas afectadas', '200 sin aviso', st(r), ok2(r));

// ---------- CP-233 · concurrencia ----------
banco = (await api(sup1, 'GET', P)).body; v = banco.version;
const pid = banco.preguntas[0].id;
r = await api(sup1, 'PUT', `${P}/${pid}`, { ...vf(true, { enunciado: 'Versión vieja' }), version: v - 1 });
check('CP-233', 'PUT con versión vieja', '409 y sin cambios', st(r), r.status === 409);
r = await api(sup1, 'POST', P, { ...vf(true, { enunciado: 'Sin versión' }) });
check('CP-233', 'POST sin «version»', '400/409: la versión es obligatoria para no perder cambios', st(r, `versión ${v}→${r.body.version}`), r.status === 400 || r.status === 409);
banco = (await api(sup1, 'GET', P)).body;
// dos editores leen la misma versión; A guarda con versión; B guarda sin versión y pisa a A
const vComun = banco.version;
const rA = await api(sup1, 'PUT', `${P}/${pid}`, { ...vf(true, { enunciado: 'Cambio de la pestaña A' }), version: vComun });
const rB = await api(adminA, 'PUT', `${P}/${pid}`, { ...vf(false, { enunciado: 'Cambio de la pestaña B (sin versión)' }) });
const final = sql(`SELECT enunciado FROM preguntas WHERE id='${pid}'`);
check('CP-233', 'A guarda con versión; B guarda sin versión sobre la misma pregunta', 'B recibe 409 y queda el cambio de A', `A ${rA.status} · B ${rB.status} · queda «${final}»`, ok2(rA) && rB.status === 409 && final === 'Cambio de la pestaña A');
r = await api(sup1, 'DELETE', `${P}/${pid}`);
check('CP-233', 'DELETE sin «version»', '400/409', st(r), r.status === 400 || r.status === 409);
banco = (await api(sup1, 'GET', P)).body;
const dos = await Promise.all([1, 2].map(i => api(i === 1 ? sup1 : adminA, 'POST', P, { ...vf(true, { enunciado: `Simultánea ${i}` }), version: banco.version })));
check('CP-233', 'Dos altas simultáneas con la misma versión', '1 éxito + 1 409', dos.map(x => x.status).join(' + '), dos.filter(ok2).length === 1 && dos.some(x => x.status === 409));
const ord = sql(`SELECT string_agg(orden::text, ',' ORDER BY orden) FROM preguntas WHERE capacitacion_id='${C.api}'`);
const n = +sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.api}'`);
check('CP-233', 'Orden del banco tras todo lo anterior', '1..n sin huecos ni repetidos', ord, ord === Array.from({ length: n }, (_, i) => i + 1).join(','));

// ---------- CP-234 · estados ----------
const bRev = (await api(adminA, 'GET', `/capacitaciones/${C.rev}/preguntas`)).body;
check('CP-234', 'GET en IN_REVIEW', '200 · editable=false · 1 pregunta', `editable=${bRev.capacitacion?.editable} · ${bRev.preguntas?.length}`, bRev.capacitacion?.editable === false && bRev.preguntas?.length === 1);
for (const [nombre, m, path, body] of [
  ['POST en IN_REVIEW', 'POST', `/capacitaciones/${C.rev}/preguntas`, { ...vf(true), version: bRev.version }],
  ['PUT en IN_REVIEW', 'PUT', `/capacitaciones/${C.rev}/preguntas/${Q.rev}`, { ...vf(false), version: bRev.version }],
  ['DELETE en IN_REVIEW', 'DELETE', `/capacitaciones/${C.rev}/preguntas/${Q.rev}?version=${bRev.version}`],
  ['Duplicar en IN_REVIEW', 'POST', `/capacitaciones/${C.rev}/preguntas/${Q.rev}/duplicar?version=${bRev.version}`],
  ['POST en PUBLISHED', 'POST', `/capacitaciones/${C.pub}/preguntas`, { ...vf(true), version: 0 }],
]) { r = await api(adminA, m, path, body); check('CP-234', nombre, '409', st(r), r.status === 409); }
const bObs = (await api(adminA, 'GET', `/capacitaciones/${C.obs}/preguntas`)).body;
r = await api(adminA, 'POST', `/capacitaciones/${C.obs}/preguntas`, { ...anclar(K.obs, 20), version: bObs.version });
check('CP-234', 'POST anclada en OBSERVED', '201', st(r), ok2(r));

// ---------- CP-235 · permisos y aislamiento ----------
const rutas = (curso, preg) => [['GET', `/capacitaciones/${curso}/preguntas`], ['POST', `/capacitaciones/${curso}/preguntas`, { ...vf(true), version: 0 }], ['PUT', `/capacitaciones/${curso}/preguntas/${preg}`, { ...vf(true), version: 0 }], ['DELETE', `/capacitaciones/${curso}/preguntas/${preg}?version=0`], ['POST', `/capacitaciones/${curso}/preguntas/${preg}/duplicar?version=0`]];
for (const [quien, ck, curso, preg, esperado] of [
  ['Admin B → curso de A', adminB, C.api, idAnclada42, [404]],
  ['Admin A → curso de B', adminA, C.b, Q.b, [404]],
  ['Sup A2 → curso de Sup A1', sup2, C.api, idAnclada42, [404]],
  ['Trabajador A', trab, C.api, idAnclada42, [403]],
  ['Superadmin', su, C.api, idAnclada42, [403, 404]],
  ['Sin sesión', null, C.api, idAnclada42, [401]],
]) {
  const st5 = [];
  for (const [m, path, body] of rutas(curso, preg)) st5.push((await api(ck, m, path, body)).status);
  check('CP-235', quien, `${esperado.join('/')} en las 5 rutas`, st5.join(' · '), st5.every(s => esperado.includes(s)));
}
check('CP-235', 'Datos de B intactos', 'La pregunta de B sigue igual', sql(`SELECT enunciado || ' · ' || segundo FROM preguntas WHERE id='${Q.b}'`), sql(`SELECT enunciado FROM preguntas WHERE id='${Q.b}'`) === 'Pregunta de la empresa B');
r = await api(adminA, 'GET', `/capacitaciones/${C.api}/preguntas`);
check('CP-235', 'Admin A → curso de Sup A1 de su empresa', '200', st(r, `${r.body.preguntas?.length} preguntas`), r.status === 200);
r = await api(sup1, 'PUT', `/capacitaciones/${C.api}/preguntas/no-uuid`, { ...vf(true), version: 0 });
check('CP-235', 'Id de pregunta no UUID', '400', st(r), r.status === 400);
// URL del video de la cápsula (apoyo de CA2)
r = await api(sup1, 'GET', `/capacitaciones/${C.api}/capsulas/${K.v30}/video`);
check('CP-235', 'GET video de la cápsula (dueño)', '200 · URL firmada · fragmento', st(r, `fragmento ${r.body.inicioSeg}-${r.body.finSeg} · url ${!!r.body.url}`), r.status === 200 && !!r.body.url);
for (const [quien, ck, curso, cap, esp] of [['Admin B', adminB, C.api, K.v30, 404], ['Sup A2', sup2, C.api, K.v30, 404], ['Trabajador', trab, C.api, K.v30, 403], ['Cápsula de diapositivas', sup1, C.api, K.diap, 400]]) {
  r = await api(ck, 'GET', `/capacitaciones/${curso}/capsulas/${cap}/video`);
  check('CP-235', `GET video · ${quien}`, String(esp), st(r), r.status === esp);
}

writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), resumen: { total: resultados.length, aprobados: resultados.filter(x => x.resultado === 'Aprobado').length }, mensajesIngles: [...ingles], resultados }, null, 2));
const f = resultados.filter(x => x.resultado !== 'Aprobado').length;
console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL · mensajes en inglés: ${ingles.size}`);
