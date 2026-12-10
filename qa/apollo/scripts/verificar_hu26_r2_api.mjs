// QA HU-26 (APO-124) · RONDA 2 · smoke, sanity y re-testing de DEF-20 (CP-233) más los riesgos del arreglo
// (c40293a): «version» obligatoria en POST, PUT, DELETE y duplicar (400) y siempre comparada (409);
// mensaje único en español; empresa_id en las preguntas creadas y duplicadas (RLS); superadmin y otra empresa.
// Uso: node qa/apollo/scripts/verificar_hu26_r2_api.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu26_r2_fixture.sql cargado (usa el curso 202 de Sup A2 y el 204 de la empresa B).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3120', salida = 'hu26-r2-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const ui = leerEnv('.env.qa.ui');
const PASS = ui.QA_UI_PASSWORD;
const id = (n) => `26260000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMP_A = id(1), EMP_B = id(2);
const C = { a2: id(202), b: id(204), pub: id(206) };
const Q = { b: id(641) };
const MSJ = 'Falta la versión del banco de preguntas que estás viendo. Recarga la página e inténtalo de nuevo.';

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) return { error: r.status };
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
const mensajes = (b) => [].concat(typeof b === 'object' && b ? (b.message ?? []) : [String(b)]);
const msg = (b) => mensajes(b).join(' | ').slice(0, 220);
const ok2 = (r) => r.status >= 200 && r.status < 300;
const soloMsj = (r) => r.status === 400 && mensajes(r.body).length === 1 && mensajes(r.body)[0] === MSJ;

const resultados = [];
function check(tipo, cp, nombre, esperado, obtenido, ok) {
  resultados.push({ tipo, cp, nombre, esperado, obtenido, resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${tipo} · ${cp} · ${nombre} → ${obtenido}`);
}
const st = (r, extra = '') => `${r.status}${extra ? ' · ' + extra : ''}${r.status >= 400 ? ' · «' + msg(r.body) + '»' : ''}`;
const vf = (esVerdadera, extra = {}) => ({ tipo: 'VERDADERO_FALSO', enunciado: 'Se puede entrar a planta sin casco.', explicacion: 'Falso: el casco es obligatorio.', esVerdadera, ...extra });
const unica = (extra = {}) => ({ tipo: 'OPCION_UNICA', enunciado: '¿Cuál es el EPP mínimo?', explicacion: 'Casco, lentes y zapatos.', opciones: [{ texto: 'Casco, lentes y zapatos', correcta: true }, { texto: 'Solo casco', correcta: false }], ...extra });

// ---------- SMOKE ----------
const sup2 = await login('hu26.sup2.a', 'qa-hu26-a');
const sup1 = await login('hu26.sup1.a', 'qa-hu26-a');
const adminA = await login('hu26.admin.a', 'qa-hu26-a');
const adminB = await login('hu26.admin.b', 'qa-hu26-b');
const trab = await login('hu26.trab.a', 'qa-hu26-a');
const su = await login(ui.QA_UI_USUARIO);
for (const [n, c] of Object.entries({ 'hu26.sup1.a': sup1, 'hu26.sup2.a': sup2, 'hu26.admin.a': adminA, 'hu26.admin.b': adminB, 'hu26.trab.a': trab, 'superadmin QA': su }))
  check('Smoke', '—', `login ${n}`, '200 con cookie', typeof c === 'string' && c ? '200' : `error ${c?.error}`, typeof c === 'string' && !!c);
const P = `/capacitaciones/${C.a2}/preguntas`;
let r = await api(sup2, 'GET', P);
check('Smoke', '—', 'GET banco del curso de Sup A2', '200 · version numérica · editable', st(r, `version=${r.body.version} · ${r.body.preguntas?.length} preguntas`), ok2(r) && Number.isInteger(r.body.version));
check('Smoke', '—', 'Migración RLS: preguntas sin empresa_id', '0', sql(`SELECT count(*) FROM preguntas WHERE empresa_id IS NULL`), sql(`SELECT count(*) FROM preguntas WHERE empresa_id IS NULL`) === '0');
check('Smoke', '—', 'RLS activo y forzado en preguntas', 'true|true', sql(`SELECT relrowsecurity||'|'||relforcerowsecurity FROM pg_class WHERE relname='preguntas'`), sql(`SELECT relrowsecurity||'|'||relforcerowsecurity FROM pg_class WHERE relname='preguntas'`) === 'true|true');

// ---------- SANITY · con la versión correcta todo funciona ----------
let v = r.body.version;
r = await api(sup2, 'POST', P, { ...unica(), version: v });
check('Sanity', 'CP-228', 'POST con versión', '201 · versión +1', st(r, `versión ${v}→${r.body.version}`), ok2(r) && r.body.version === v + 1);
const p1 = r.body.preguntas?.at(-1)?.id; v = r.body.version;
r = await api(sup2, 'PUT', `${P}/${p1}`, { ...unica({ enunciado: '¿Cuál es el EPP mínimo para planta?' }), version: v });
check('Sanity', 'CP-229', 'PUT con versión', '200 · versión +1', st(r, `versión ${v}→${r.body.version}`), ok2(r) && r.body.version === v + 1);
v = r.body.version;
r = await api(sup2, 'POST', `${P}/${p1}/duplicar?version=${v}`);
check('Sanity', 'CP-229', 'Duplicar con versión', '201/200 · una pregunta más', st(r, `${r.body.preguntas?.length} preguntas`), ok2(r) && r.body.preguntas?.length === 2);
const p2 = r.body.preguntas?.at(-1)?.id; v = r.body.version;
r = await api(sup2, 'DELETE', `${P}/${p2}?version=${v}`);
check('Sanity', 'CP-229', 'DELETE con versión', '200 · una pregunta menos', st(r, `${r.body.preguntas?.length} preguntas`), ok2(r) && r.body.preguntas?.length === 1);
v = r.body.version;
r = await api(sup2, 'POST', P, vf(true));
check('Sanity', 'CP-233', 'Negativa: POST sin versión', '400', st(r), r.status === 400);

// ---------- RE-TESTING · CP-233 (DEF-20), mismos pasos que la ronda 1 ----------
const conteo = () => sql(`SELECT count(*)||'·'||(SELECT version_preguntas FROM capacitaciones WHERE id='${C.a2}') FROM preguntas WHERE capacitacion_id='${C.a2}'`);
let antes = conteo();
r = await api(sup2, 'POST', P, vf(true, { enunciado: 'Sin versión' }));
check('Re-testing', 'CP-233', 'POST sin «version»', `400 «${MSJ}» y nada cambia`, st(r, `preguntas·versión ${antes}→${conteo()}`), soloMsj(r) && conteo() === antes);
r = await api(sup2, 'PUT', `${P}/${p1}`, vf(true, { enunciado: 'Sin versión' }));
check('Re-testing', 'CP-233', 'PUT sin «version»', '400 mensaje único y nada cambia', st(r, `preguntas·versión ${antes}→${conteo()}`), soloMsj(r) && conteo() === antes);
r = await api(sup2, 'DELETE', `${P}/${p1}`);
check('Re-testing', 'CP-233', 'DELETE sin «version»', '400 mensaje único y nada cambia', st(r, `preguntas·versión ${antes}→${conteo()}`), soloMsj(r) && conteo() === antes);
r = await api(sup2, 'POST', `${P}/${p1}/duplicar`);
check('Re-testing', 'CP-233', 'Duplicar sin «version»', '400 mensaje único y nada cambia', st(r, `preguntas·versión ${antes}→${conteo()}`), soloMsj(r) && conteo() === antes);
for (const [nombre, req] of [
  ['POST', () => api(sup2, 'POST', P, { ...vf(true), version: v - 1 })],
  ['PUT', () => api(sup2, 'PUT', `${P}/${p1}`, { ...vf(true), version: v - 1 })],
  ['DELETE', () => api(sup2, 'DELETE', `${P}/${p1}?version=${v - 1}`)],
  ['Duplicar', () => api(sup2, 'POST', `${P}/${p1}/duplicar?version=${v - 1}`)],
]) {
  r = await req();
  check('Re-testing', 'CP-233', `${nombre} con versión vieja`, '409 y nada cambia', st(r, `preguntas·versión ${antes}→${conteo()}`), r.status === 409 && conteo() === antes);
}
// Dos editores leen la misma versión: A guarda con versión; B intenta guardar (sin versión y con la vieja)
const vComun = v;
const rA = await api(sup2, 'PUT', `${P}/${p1}`, { ...vf(true, { enunciado: 'Cambio de la pestaña A' }), version: vComun });
const rB1 = await api(adminA, 'PUT', `${P}/${p1}`, vf(false, { enunciado: 'Cambio de la pestaña B (sin versión)' }));
const rB2 = await api(adminA, 'PUT', `${P}/${p1}`, { ...vf(false, { enunciado: 'Cambio de la pestaña B (versión vieja)' }), version: vComun });
const final = sql(`SELECT enunciado FROM preguntas WHERE id='${p1}'`);
check('Re-testing', 'CP-233', 'A guarda con versión; B sin versión y luego con la versión vieja', 'A 200 · B 400 y 409 · queda el cambio de A', `A ${rA.status} · B ${rB1.status} y ${rB2.status} · queda «${final}»`, ok2(rA) && rB1.status === 400 && rB2.status === 409 && final === 'Cambio de la pestaña A');
v = rA.body.version;
const dos = await Promise.all([sup2, adminA].map((c, i) => api(c, 'POST', P, { ...vf(true, { enunciado: `Simultánea ${i + 1}` }), version: v })));
check('Re-testing', 'CP-233', 'Dos altas simultáneas con la misma versión', '1 éxito + 1 409', dos.map(x => x.status).join(' + '), dos.filter(ok2).length === 1 && dos.some(x => x.status === 409));
const ord = sql(`SELECT string_agg(orden::text, ',' ORDER BY orden) FROM preguntas WHERE capacitacion_id='${C.a2}'`);
const n = +sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${C.a2}'`);
check('Re-testing', 'CP-233', 'Orden del banco tras todo lo anterior', '1..n sin huecos ni repetidos', ord, ord === Array.from({ length: n }, (_, i) => i + 1).join(','));

// ---------- API · valores inválidos de «version» ----------
v = (await api(sup2, 'GET', P)).body.version;
antes = conteo();
for (const [nombre, valor] of [['negativa (-1)', -1], ['decimal (1.5)', 1.5], ['texto ("abc")', 'abc'], ['null', null]]) {
  r = await api(sup2, 'POST', P, { ...vf(true), version: valor });
  check('API', 'CP-233', `POST con version ${nombre}`, '400 mensaje único y nada cambia', st(r, `preguntas·versión ${antes}→${conteo()}`), soloMsj(r) && conteo() === antes);
}
for (const [nombre, q] of [['vacía (?version=)', '?version='], ['texto (?version=abc)', '?version=abc'], ['negativa (?version=-1)', '?version=-1']]) {
  r = await api(sup2, 'DELETE', `${P}/${p1}${q}`);
  check('API', 'CP-233', `DELETE con version ${nombre}`, '400 mensaje único y nada cambia', st(r, `preguntas·versión ${antes}→${conteo()}`), soloMsj(r) && conteo() === antes);
}
r = await api(sup2, 'POST', P, { tipo: 'VERDADERO_FALSO', esVerdadera: true });
check('API', 'CP-233', 'POST sin versión y sin enunciado ni explicación', '400 con un mensaje por campo, en español, sin repetidos', st(r), r.status === 400 && new Set(mensajes(r.body)).size === mensajes(r.body).length && mensajes(r.body).includes(MSJ) && !mensajes(r.body).some(m => / must | should | property /.test(m)));

// ---------- Seguridad funcional · empresa_id y aislamiento con la API nueva ----------
const filas = sql(`SELECT count(*)||'·'||count(*) FILTER (WHERE p.empresa_id = c.empresa_id) FROM preguntas p JOIN capacitaciones c ON c.id = p.capacitacion_id WHERE p.capacitacion_id='${C.a2}'`);
check('Seguridad', 'CP-235', 'Preguntas creadas y duplicadas por la API guardan la empresa del curso', 'n·n', filas, filas.split('·')[0] === filas.split('·')[1] && +filas.split('·')[0] > 0);
const todas = sql(`SELECT count(*) FROM preguntas p JOIN capacitaciones c ON c.id = p.capacitacion_id WHERE p.empresa_id <> c.empresa_id`);
check('Seguridad', 'CP-235', 'Ninguna pregunta de la BD con empresa distinta a la de su curso', '0', todas, todas === '0');
const vB = sql(`SELECT version_preguntas FROM capacitaciones WHERE id='${C.b}'`);
const antesB = sql(`SELECT enunciado||'·'||count(*) OVER () FROM preguntas WHERE id='${Q.b}'`);
for (const [nombre, req] of [
  ['GET banco de B', () => api(adminA, 'GET', `/capacitaciones/${C.b}/preguntas`)],
  ['PUT con la versión real de B', () => api(adminA, 'PUT', `/capacitaciones/${C.b}/preguntas/${Q.b}`, { ...vf(true, { enunciado: 'Intrusión A' }), version: +vB })],
  ['DELETE con la versión real de B', () => api(adminA, 'DELETE', `/capacitaciones/${C.b}/preguntas/${Q.b}?version=${vB}`)],
  ['Duplicar con la versión real de B', () => api(adminA, 'POST', `/capacitaciones/${C.b}/preguntas/${Q.b}/duplicar?version=${vB}`)],
  ['POST en el curso de B con su versión', () => api(adminA, 'POST', `/capacitaciones/${C.b}/preguntas`, { ...vf(true), version: +vB })],
]) {
  r = await req();
  check('Seguridad', 'CP-235', `Admin A · ${nombre}`, '404 y B sin cambios', st(r, `B ${antesB}→${sql(`SELECT enunciado||'·'||count(*) OVER () FROM preguntas WHERE id='${Q.b}'`)}`), r.status === 404 && sql(`SELECT enunciado||'·'||count(*) OVER () FROM preguntas WHERE id='${Q.b}'`) === antesB);
}
v = (await api(sup2, 'GET', P)).body.version;
r = await api(trab, 'POST', P, { ...vf(true), version: v });
check('Seguridad', 'CP-235', 'Trabajador · POST con versión', '403', st(r), r.status === 403);
r = await api(sup1, 'POST', P, { ...vf(true), version: v });
check('Seguridad', 'CP-235', 'Supervisor A1 · POST en curso ajeno (de Sup A2) con versión', '403/404', st(r), r.status === 403 || r.status === 404);
r = await api(su, 'POST', P, { ...vf(true, { enunciado: 'Alta del superadmin' }), version: v });
const suFila = sql(`SELECT coalesce(empresa_id::text,'NULL') FROM preguntas WHERE enunciado='Alta del superadmin'`);
check('Seguridad', 'CP-235', 'Superadmin · POST con versión en un curso de A', '403/404 controlado, o 201 con empresa A; nunca 500', st(r, `fila empresa=${suFila || '—'}`), r.status !== 500 && (r.status === 403 || r.status === 404 || (ok2(r) && suFila === EMP_A)));
v = (await api(sup2, 'GET', P)).body.version;
r = await api(su, 'POST', `${P}/${p1}/duplicar?version=${v}`);
check('Seguridad', 'CP-235', 'Superadmin · duplicar con versión', 'nunca 500', st(r), r.status !== 500);
const pubV = sql(`SELECT version_preguntas FROM capacitaciones WHERE id='${C.pub}'`);
r = await api(adminA, 'POST', `/capacitaciones/${C.pub}/preguntas`, { ...vf(true), version: +pubV });
check('Seguridad', 'CP-234', 'Curso publicado · POST con su versión real', '409/403 solo lectura', st(r), r.status === 409 || r.status === 403);

const fallidos = resultados.filter(x => x.resultado !== 'Aprobado').length;
writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), total: resultados.length, aprobados: resultados.length - fallidos, fallidos, resultados }, null, 2));
console.log(`\n${resultados.length} verificaciones · ${resultados.length - fallidos} OK · ${fallidos} FAIL`);
