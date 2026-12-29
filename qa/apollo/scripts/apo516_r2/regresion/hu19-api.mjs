// QA HU-19 (APO-93) · RONDA 2 (retest OBS-26/OBS-27 sobre 216c6ae): mismas pruebas de la ronda 1 con
// verificación estricta de mensajes en español y del rango de PPT sin contar.
// QA HU-19 (APO-93) · casos de API: crear (CA1), reordenar (CA2), validación de rangos, 409 optimista,
// estados no editables, permisos, aislamiento entre empresas y límite de 50 cápsulas.
// Uso: node qa/apollo/scripts/verificar_hu19_api.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu19_fixture.sql recién cargado (el script modifica los cursos 201 y 205).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3119', salida = 'hu19-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const ui = leerEnv('.env.qa.ui');
const PASS = ui.QA_UI_PASSWORD;
const id = (n) => `19190000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = { api: id(201), ajeno: id(202), rev: id(203), b: id(204), obs: id(205), pub: id(206), lleno: id(207) };
const M = { mp4: id(301), mov3: id(302), pdf: id(303), pptx: id(304), ppt: id(305), proc: id(306), mp4b: id(307), ajeno: id(311), b: id(341), obs: id(351) };
const K = { rev: id(521), b: id(541), pub: id(561) };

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
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_qa_apo516_r2_a', '-At', '-c', q], { encoding: 'utf8' }).trim();
const ordenBD = (curso) => sql(`SELECT coalesce(string_agg(orden::text, ',' ORDER BY orden), '') FROM capsulas WHERE capacitacion_id = '${curso}'`);
const secuencia = (n) => Array.from({ length: n }, (_, i) => i + 1).join(',');
const msg = (b) => (typeof b === 'object' && b ? [].concat(b.message ?? '').join(' | ') : String(b)).slice(0, 220);

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado, obtenido, resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const st = (r, esperado, extra = "") => `${r.status}${extra ? " · " + extra : ""}${r.status >= 400 && r.status !== esperado || r.status >= 400 ? " · «" + msg(r.body) + "»" : ""}`;

const sup1 = await login('hu19.sup1.a', 'qa-hu19-a');
const sup2 = await login('hu19.sup2.a', 'qa-hu19-a');
const adminA = await login('hu19.admin.a', 'qa-hu19-a');
const adminB = await login('hu19.admin.b', 'qa-hu19-b');
const trab = await login('hu19.trab.a', 'qa-hu19-a');
const su = await login(ui.QA_UI_USUARIO);

const P = `/capacitaciones/${C.api}`;
let v; // versión vigente del recorrido del curso 201

// ---------- CP-161 · CA1 · crear cápsula de VIDEO: se agrega al final ----------
let r = await api(sup1, 'GET', `${P}/capsulas`);
v = r.body.version;
const mats = (r.body.materiales ?? []).map(m => m.id);
check('CP-161', 'GET capsulas inicial: vacío, editable, solo materiales LISTO', '200 · 0 cápsulas · editable · 6 materiales LISTO (sin el PROCESANDO)',
  st(r, 200, `${r.body.capsulas?.length} cápsulas · editable=${r.body.capacitacion?.editable} · ${mats.length} materiales · procesando=${mats.includes(M.proc)} · max=${r.body.maxCapsulas}`),
  r.status < 300 && r.body.capsulas.length === 0 && r.body.capacitacion.editable === true && mats.length === 6 && !mats.includes(M.proc));

r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'VIDEO', titulo: 'Bienvenida', descripcion: 'Primer fragmento', materialId: M.mp4, inicioSeg: 10, finSeg: 70, version: v });
let c = r.body.capsulas?.at(-1);
check('CP-161', 'POST VIDEO 10–70 s de un MP4 de 120 s', '201 · orden 1 · contenido {inicioSeg:10, finSeg:70} · versión +1',
  st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)} · versión ${v}→${r.body.version}`),
  r.status < 300 && c.orden === 1 && c.contenido.inicioSeg === 10 && c.contenido.finSeg === 70 && r.body.version === v + 1);
v = r.body.version;

r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'VIDEO', titulo: 'Segundo video completo', materialId: M.mp4b, version: v });
c = r.body.capsulas?.at(-1);
check('CP-161', 'POST VIDEO sin rango toma el video completo', '201 · orden 2 · {0, 60}', st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)}`),
  r.status < 300 && c.orden === 2 && c.contenido.inicioSeg === 0 && c.contenido.finSeg === 60);
v = r.body.version;

r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'VIDEO', titulo: 'Video corto', materialId: M.mov3, version: v });
c = r.body.capsulas?.at(-1);
check('CP-161', 'POST VIDEO MOV de 3 s (menor que el mínimo): se acepta completo', '201 · orden 3 · {0, 3}', st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)}`),
  r.status < 300 && c.orden === 3 && c.contenido.finSeg === 3);
v = r.body.version;

// ---------- CP-162 · CA1 · diapositivas y juego ----------
r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'Manual páginas 2–5', materialId: M.pdf, desde: 2, hasta: 5, version: v });
c = r.body.capsulas?.at(-1);
check('CP-162', 'POST DIAPOSITIVAS PDF 2–5 de 12 páginas', '201 · orden 4 · {desde:2, hasta:5}', st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)}`),
  r.status < 300 && c.orden === 4 && c.contenido.desde === 2 && c.contenido.hasta === 5);
v = r.body.version;

r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'Charla completa', materialId: M.pptx, version: v });
c = r.body.capsulas?.at(-1);
check('CP-162', 'POST DIAPOSITIVAS PPTX sin rango toma todas', '201 · orden 5 · {1, 8}', st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)}`),
  r.status < 300 && c.orden === 5 && c.contenido.desde === 1 && c.contenido.hasta === 8);
v = r.body.version;

// R2 · OBS-27: un PPT sin contar solo admite la presentación completa.
r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'PPT antiguo desde la 3', materialId: M.ppt, desde: 3, version: v });
check('CP-162', 'R2 · OBS-27 · PPT (no se cuentan) desde 3 → rechazo explicado', '400 · «Todavía no se conoce cuántas diapositivas…»', st(r, 400),
  r.status === 400 && /Todavía no se conoce cuántas diapositivas/.test(msg(r.body)));
r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'PPT antiguo desde la 3', materialId: M.ppt, version: v });
c = r.body.capsulas?.at(-1);
check('CP-162', 'R2 · PPT (no se cuentan) sin rango = presentación completa', '201 · orden 6 · {desde:1, hasta:null}', st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)}`),
  r.status < 300 && c.orden === 6 && c.contenido.desde === 1 && c.contenido.hasta === null);
v = r.body.version;

r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'PPT desde 999', materialId: M.ppt, desde: 999, version: v });
check('CP-162', 'R2 · OBS-27 · PPT con desde=999 y sin hasta', '400 en español · no se crea la cápsula', st(r, 400), r.status === 400 && /Todavía no se conoce cuántas diapositivas/.test(msg(r.body)));
const pptHasta = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'PPT 1 a 2', materialId: M.ppt, desde: 1, hasta: 2, version: v });
check('CP-162', 'R2 · OBS-27 · PPT con desde=1 y hasta=2 (grupo sin total)', '400 · presentación completa', st(pptHasta, 400), pptHasta.status === 400 && /Todavía no se conoce/.test(msg(pptHasta.body)));
const pdf999 = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'PDF 999', materialId: M.pdf, desde: 999, version: v });
check('CP-162', 'R2 · PDF de 12 páginas con desde=999', '400 «El material solo tiene 12 diapositivas.»', st(pdf999, 400), pdf999.status === 400 && /solo tiene 12 diapositivas/.test(msg(pdf999.body)));
if (r.status < 300) { v = r.body.version; const extra = r.body.capsulas.at(-1).id; r = await api(sup1, 'DELETE', `${P}/capsulas/${extra}?version=${v}`); v = r.body.version; }

r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'JUEGO', titulo: 'Juego de repaso', version: v });
c = r.body.capsulas?.at(-1);
check('CP-162', 'POST JUEGO solo con título (reservado, sin contenido) — OBS-25', '201 · orden 7 · contenido {} (se registra para decisión del PO)', st(r, 200, `orden ${c?.orden} · ${JSON.stringify(c?.contenido)} · material=${c?.material}`),
  r.status < 300 && c.orden === 7 && JSON.stringify(c.contenido) === '{}');
v = r.body.version;
const juegoId = c?.id;

r = await api(sup1, 'GET', `${P}/recorrido`);
check('CP-161', 'GET recorrido: los pasos siguen el orden de creación', '7 pasos con orden 1..7 en el orden de creación',
  st(r, 200, `${r.body.pasos?.map(p => p.orden + ':' + p.titulo).join(' / ')} · videoSeg=${r.body.duracionVideoSeg}`),
  r.status < 300 && r.body.pasos.length === 7 && r.body.pasos.map(p => p.titulo).join('|') === 'Bienvenida|Segundo video completo|Video corto|Manual páginas 2–5|Charla completa|PPT antiguo desde la 3|Juego de repaso' && r.body.duracionVideoSeg === 123);
check('CP-161', 'BD: orden 1..n sin huecos tras crear', secuencia(7), ordenBD(C.api), ordenBD(C.api) === secuencia(7));

// ---------- CP-163 · CA1 · validaciones de creación ----------
const negativos = [
  ['título vacío', { tipo: 'VIDEO', titulo: '', materialId: M.mp4 }, 400],
  ['título solo espacios', { tipo: 'VIDEO', titulo: '   ', materialId: M.mp4 }, 400],
  ['título de 121 caracteres', { tipo: 'VIDEO', titulo: 'x'.repeat(121), materialId: M.mp4 }, 400],
  ['fin del fragmento > duración (121 s de 120)', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 0, finSeg: 121 }, 400],
  ['fragmento de 4 s (mínimo 5)', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 10, finSeg: 14 }, 400],
  ['inicio mayor que fin', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 70, finSeg: 10 }, 400],
  ['inicio negativo', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: -1, finSeg: 10 }, 400],
  ['más de 3 decimales', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 1.2345, finSeg: 10 }, 400],
  ['video recortado por páginas', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, desde: 1, hasta: 2 }, 400],
  ['material en PROCESANDO', { tipo: 'VIDEO', titulo: 'X', materialId: M.proc }, 400],
  ['VIDEO con un PDF', { tipo: 'VIDEO', titulo: 'X', materialId: M.pdf }, 400],
  ['DIAPOSITIVAS con un MP4', { tipo: 'DIAPOSITIVAS', titulo: 'X', materialId: M.mp4 }, 400],
  ['diapositivas hasta 13 de 12', { tipo: 'DIAPOSITIVAS', titulo: 'X', materialId: M.pdf, desde: 1, hasta: 13 }, 400],
  ['diapositivas desde 5 hasta 3', { tipo: 'DIAPOSITIVAS', titulo: 'X', materialId: M.pdf, desde: 5, hasta: 3 }, 400],
  ['diapositivas por segundos', { tipo: 'DIAPOSITIVAS', titulo: 'X', materialId: M.pdf, inicioSeg: 0, finSeg: 5 }, 400],
  ['VIDEO sin material', { tipo: 'VIDEO', titulo: 'X' }, 400],
  ['JUEGO con material', { tipo: 'JUEGO', titulo: 'X', materialId: M.mp4 }, 400],
  ['JUEGO con rango', { tipo: 'JUEGO', titulo: 'X', inicioSeg: 0, finSeg: 10 }, 400],
  ['tipo inexistente AUDIO', { tipo: 'AUDIO', titulo: 'X', materialId: M.mp4 }, 400],
  ['campo no permitido (orden)', { tipo: 'JUEGO', titulo: 'X', orden: 1 }, 400],
  ['material de otra capacitación (sup A2)', { tipo: 'VIDEO', titulo: 'X', materialId: M.ajeno }, 404],
  ['material inexistente', { tipo: 'VIDEO', titulo: 'X', materialId: id(399) }, 404],
];
const mensajesIngles = [];
for (const [nombre, body, esperado] of negativos) {
  r = await api(sup1, 'POST', `${P}/capsulas`, body);
  const m = msg(r.body);
  if (/should|must|property|is not/i.test(m)) mensajesIngles.push(`${nombre}: «${m}»`);
  check('CP-163', `POST rechaza: ${nombre}`, String(esperado), st(r, esperado), r.status === esperado);
}
r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'VIDEO', titulo: 'y'.repeat(120), materialId: M.mp4, inicioSeg: 10, finSeg: 15, version: v });
check('CP-163', 'Límites válidos: título de 120 caracteres y fragmento de 5 s exactos', '201 · orden 8', st(r, 200, `orden ${r.body.capsulas?.at(-1)?.orden}`), r.status < 300 && r.body.capsulas.at(-1).orden === 8);
v = r.body.version;
check('CP-163', 'BD: los rechazos no dejaron cápsulas ni huecos', secuencia(8), ordenBD(C.api), ordenBD(C.api) === secuencia(8));
check('CP-163', 'R2 · OBS-26 · Mensajes de validación de DTO en español', 'Todos en español', mensajesIngles.length ? `${mensajesIngles.length} en inglés · ${mensajesIngles.slice(0, 3).join(' · ')}` : `Todos en español (${negativos.length} rechazos)`, mensajesIngles.length === 0);
for (const [nombre, body, patron] of [
  ['título vacío', { tipo: 'VIDEO', titulo: '', materialId: M.mp4 }, /«titulo» es obligatorio\./],
  ['inicio mayor que fin', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 70, finSeg: 10 }, /^El inicio debe ser menor que el fin\.$/],
  ['inicio igual a fin', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 30, finSeg: 30 }, /^El inicio debe ser menor que el fin\.$/],
  ['fragmento de 4 s (sigue la regla de 5 s)', { tipo: 'VIDEO', titulo: 'X', materialId: M.mp4, inicioSeg: 10, finSeg: 14 }, /al menos 5 segundos/],
  ['campo no permitido (orden)', { tipo: 'JUEGO', titulo: 'X', orden: 1 }, /El campo «orden» no está permitido\./],
  ['título de 121 caracteres', { tipo: 'VIDEO', titulo: 'x'.repeat(121), materialId: M.mp4 }, /«titulo» admite hasta 120 caracteres/],
  ['tipo inexistente AUDIO', { tipo: 'AUDIO', titulo: 'X', materialId: M.mp4 }, /«tipo» debe ser uno de estos valores/],
]) {
  r = await api(sup1, 'POST', `${P}/capsulas`, body);
  const lista = [].concat(r.body?.message ?? []);
  check('CP-163', `R2 · OBS-26 · mensaje: ${nombre}`, `400 · ${patron}`, `${r.status} · «${lista.join(' | ')}»`,
    r.status === 400 && lista.some(m => patron.test(m)) && new Set(lista).size === lista.length);
}
check('CP-163', 'R2 · BD: los rechazos adicionales no dejaron cápsulas', secuencia(8), ordenBD(C.api), ordenBD(C.api) === secuencia(8));

// ---------- CP-165 · CA2 · reordenar y reflejar en el recorrido ----------
r = await api(sup1, 'GET', `${P}/capsulas`);
const ids0 = r.body.capsulas.map(x => x.id);
const titulos0 = r.body.capsulas.map(x => x.titulo);
const nuevo = [ids0[3], ids0[0], ids0[6], ids0[1], ids0[2], ids0[7], ids0[5], ids0[4]];
r = await api(sup1, 'PUT', `${P}/capsulas/orden`, { version: v, ids: nuevo });
check('CP-165', 'PUT orden con una permutación válida', '200 · el listado vuelve en el nuevo orden · versión +1',
  st(r, 200, `versión ${v}→${r.body.version}`), r.status < 300 && r.body.capsulas.map(x => x.id).join() === nuevo.join() && r.body.version === v + 1);
v = r.body.version;
r = await api(sup1, 'GET', `${P}/recorrido`);
const esperadoTit = nuevo.map(x => titulos0[ids0.indexOf(x)]);
check('CP-165', 'GET recorrido refleja el nuevo orden (vista del trabajador)', esperadoTit.join(' / '), r.body.pasos?.map(p => p.titulo).join(' / '),
  r.status < 300 && r.body.pasos.map(p => p.id).join() === nuevo.join() && r.body.pasos.every((p, i) => p.orden === i + 1));
r = await api(adminA, 'GET', `${P}/recorrido`);
check('CP-165', 'Otro usuario (admin A) ve el mismo orden guardado', 'Mismo orden', st(r, 200, r.body.pasos?.map(p => p.orden).join(',')), r.status < 300 && r.body.pasos.map(p => p.id).join() === nuevo.join());
check('CP-165', 'BD: orden 1..n sin huecos tras reordenar', secuencia(8), ordenBD(C.api), ordenBD(C.api) === secuencia(8));

// ---------- CP-166 · CA2 · reordenamientos inválidos ----------
const malos = [
  ['falta una cápsula', { version: v, ids: nuevo.slice(1) }, 400],
  ['id duplicado', { version: v, ids: [nuevo[0], ...nuevo.slice(0, -1)] }, 400],
  ['una cápsula de otra empresa en lugar de una propia', { version: v, ids: [K.b, ...nuevo.slice(1)] }, 400],
  ['una de más (de otra capacitación)', { version: v, ids: [...nuevo, K.rev] }, 400],
  ['sin versión', { ids: nuevo }, 400],
  ['id que no es UUID', { version: v, ids: ['abc', ...nuevo.slice(1)] }, 400],
];
const inglesOrden = [];
for (const [nombre, body, esperado] of malos) {
  r = await api(sup1, 'PUT', `${P}/capsulas/orden`, body);
  if (/should|must|property|is not|elements/i.test(msg(r.body))) inglesOrden.push(`${nombre}: «${msg(r.body)}»`);
  check('CP-166', `PUT orden rechaza: ${nombre}`, String(esperado), st(r, esperado), r.status === esperado);
  if (nombre === 'id duplicado') check('CP-166', 'R2 · OBS-26 · id duplicado en español', '«ids» no puede tener elementos repetidos.', msg(r.body), /«ids» no puede tener elementos repetidos\./.test(msg(r.body)));
  if (nombre === 'sin versión') check('CP-166', 'R2 · OBS-26 · falta de versión en español', 'Mensaje en español', msg(r.body), !/should|must/i.test(msg(r.body)) && /version/.test(msg(r.body)));
}
check('CP-166', 'R2 · OBS-26 · todos los rechazos de PUT orden en español', 'Ninguno en inglés', inglesOrden.length ? inglesOrden.join(' · ') : 'Ninguno en inglés', inglesOrden.length === 0);
r = await api(sup1, 'GET', `${P}/capsulas`);
check('CP-166', 'Los rechazos no alteraron orden ni versión', `orden previo · versión ${v}`, `versión ${r.body.version} · mismo orden=${r.body.capsulas.map(x => x.id).join() === nuevo.join()}`,
  r.body.version === v && r.body.capsulas.map(x => x.id).join() === nuevo.join());

// ---------- CP-169 · concurrencia (409 optimista) ----------
const viejo = v - 1;
r = await api(sup1, 'PUT', `${P}/capsulas/orden`, { version: viejo, ids: [...nuevo].reverse() });
check('CP-169', 'PUT orden con versión vieja', '409 con mensaje en español', st(r, 409), r.status === 409 && /otra pestaña/.test(msg(r.body)));
r = await api(sup1, 'POST', `${P}/capsulas`, { tipo: 'JUEGO', titulo: 'Tarde', version: viejo });
check('CP-169', 'POST con versión vieja', '409', st(r, 409), r.status === 409);
r = await api(sup1, 'PATCH', `${P}/capsulas/${nuevo[0]}`, { titulo: 'Tarde', version: viejo });
check('CP-169', 'PATCH con versión vieja', '409', st(r, 409), r.status === 409);
r = await api(sup1, 'DELETE', `${P}/capsulas/${nuevo[0]}?version=${viejo}`);
check('CP-169', 'DELETE con versión vieja', '409', st(r, 409), r.status === 409);
r = await api(sup1, 'GET', `${P}/capsulas`);
check('CP-169', 'Los 409 no modificaron nada', `versión ${v} · 8 cápsulas`, `versión ${r.body.version} · ${r.body.capsulas.length} cápsulas`, r.body.version === v && r.body.capsulas.length === 8);
// Dos guardados simultáneos con la misma versión: exactamente uno gana.
const [p1, p2] = await Promise.all([
  api(sup1, 'PUT', `${P}/capsulas/orden`, { version: v, ids: [...nuevo].reverse() }),
  api(adminA, 'PUT', `${P}/capsulas/orden`, { version: v, ids: [nuevo[1], nuevo[0], ...nuevo.slice(2)] }),
]);
const estados = [p1.status, p2.status].sort().join('+');
check('CP-169', 'Dos PUT orden simultáneos con la misma versión', '200+409', estados, estados === '200+409');
r = await api(sup1, 'GET', `${P}/capsulas`);
v = r.body.version;
const ganador = p1.status === 200 ? p1 : p2;
check('CP-169', 'Queda el orden del que ganó y la versión sube una sola vez', 'orden del 200 · versión +1', `versión ${v}`, r.body.capsulas.map(x => x.id).join() === ganador.body.capsulas.map(x => x.id).join() && ganador.body.version === v);
// 5 altas simultáneas sin versión: deben serializarse sin repetir orden.
const altas = await Promise.all(Array.from({ length: 5 }, (_, i) => api(i % 2 ? adminA : sup1, 'POST', `${P}/capsulas`, { tipo: 'JUEGO', titulo: `Paralelo ${i + 1}` })));
check('CP-169', '5 POST simultáneos sin versión', '5 × 201 · orden 1..13 sin repetidos', `${altas.map(a => a.status).join(',')} · BD ${ordenBD(C.api)}`,
  altas.every(a => a.status === 201) && ordenBD(C.api) === secuencia(13));
r = await api(sup1, 'GET', `${P}/capsulas`);
v = r.body.version;

// ---------- CP-170 · editar y eliminar ----------
const video = r.body.capsulas.find(x => x.titulo === 'Bienvenida');
r = await api(sup1, 'PATCH', `${P}/capsulas/${video.id}`, { titulo: 'Bienvenida editada', descripcion: '', version: v });
let e = r.body.capsulas?.find(x => x.id === video.id);
check('CP-170', 'PATCH título y descripción vacía → null; rango y orden se mantienen', '200 · título nuevo · descripción null · {10,70} · mismo orden',
  st(r, 200, `${e?.titulo} · desc=${JSON.stringify(e?.descripcion)} · ${JSON.stringify(e?.contenido)} · orden ${video.orden}→${e?.orden}`),
  r.status < 300 && e.titulo === 'Bienvenida editada' && e.descripcion === null && e.contenido.inicioSeg === 10 && e.orden === video.orden);
v = r.body.version;
r = await api(sup1, 'PATCH', `${P}/capsulas/${video.id}`, { inicioSeg: 20, version: v });
e = r.body.capsulas?.find(x => x.id === video.id);
check('CP-170', 'PATCH solo inicio conserva el fin anterior', '200 · {20, 70}', st(r, 200, JSON.stringify(e?.contenido)), r.status < 300 && e.contenido.inicioSeg === 20 && e.contenido.finSeg === 70);
v = r.body.version;
r = await api(sup1, 'PATCH', `${P}/capsulas/${video.id}`, { materialId: M.mp4b, version: v });
e = r.body.capsulas?.find(x => x.id === video.id);
check('CP-170', 'PATCH cambio de material reinicia el rango al archivo completo', '200 · {0, 60} · material segundo.mp4', st(r, 200, `${JSON.stringify(e?.contenido)} · ${e?.material?.nombre}`),
  r.status < 300 && e.contenido.inicioSeg === 0 && e.contenido.finSeg === 60 && e.material.id === M.mp4b);
v = r.body.version;
r = await api(sup1, 'PATCH', `${P}/capsulas/${video.id}`, { materialId: M.pdf, version: v });
check('CP-170', 'PATCH a un material de otro tipo (VIDEO → PDF)', '400', st(r, 400), r.status === 400);
r = await api(sup1, 'PATCH', `${P}/capsulas/${video.id}`, { tipo: 'JUEGO', version: v });
check('CP-170', 'PATCH no permite cambiar el tipo', '400 (campo no permitido)', st(r, 400), r.status === 400);
r = await api(sup1, 'PATCH', `${P}/capsulas/${juegoId}`, { materialId: M.mp4, version: v });
check('CP-170', 'PATCH JUEGO con material', '400', st(r, 400), r.status === 400);
r = await api(sup1, 'GET', `${P}/capsulas`);
const lista = r.body.capsulas;
const medio = lista[5];
r = await api(sup1, 'DELETE', `${P}/capsulas/${medio.id}?version=${v}`);
check('CP-170', 'DELETE de la cápsula 6 de 13 compacta el orden', '200 · 12 cápsulas · orden 1..12 · las siguientes suben una posición',
  st(r, 200, `${r.body.capsulas?.length} cápsulas · BD ${ordenBD(C.api)}`),
  r.status < 300 && r.body.capsulas.length === 12 && ordenBD(C.api) === secuencia(12) && r.body.capsulas[5].id === lista[6].id);
v = r.body.version;
r = await api(sup1, 'DELETE', `${P}/capsulas/${medio.id}?version=${v}`);
check('CP-170', 'DELETE de una cápsula ya eliminada', '404', st(r, 404), r.status === 404);
r = await api(sup1, 'DELETE', `${P}/capsulas/${K.rev}`);
check('CP-170', 'DELETE de una cápsula de otra capacitación por esta ruta', '404', st(r, 404), r.status === 404 && sql(`SELECT count(*) FROM capsulas WHERE id='${K.rev}'`) === '1');
r = await api(sup1, 'GET', `/capacitaciones/no-es-uuid/capsulas`);
check('CP-170', 'Id de capacitación que no es UUID', '400', st(r, 400), r.status === 400);

// ---------- CP-171 · estados no editables ----------
for (const [nombre, curso, capsula] of [['IN_REVIEW', C.rev, K.rev], ['PUBLISHED', C.pub, K.pub]]) {
  const Q = `/capacitaciones/${curso}`;
  r = await api(adminA, 'GET', `${Q}/capsulas`);
  const ver = r.body.version;
  check('CP-171', `${nombre}: GET muestra el recorrido en solo lectura`, '200 · editable=false', st(r, 200, `editable=${r.body.capacitacion?.editable}`), r.status < 300 && r.body.capacitacion.editable === false);
  const ops = [
    ['POST', `${Q}/capsulas`, { tipo: 'JUEGO', titulo: 'No', version: ver }],
    ['PATCH', `${Q}/capsulas/${capsula}`, { titulo: 'No', version: ver }],
    ['PUT', `${Q}/capsulas/orden`, { version: ver, ids: [capsula] }],
    ['DELETE', `${Q}/capsulas/${capsula}?version=${ver}`],
  ];
  for (const [m, p, b] of ops) {
    r = await api(adminA, m, p, b);
    check('CP-171', `${nombre}: ${m} rechazado`, '409', st(r, 409), r.status === 409);
  }
  check('CP-171', `${nombre}: la cápsula sigue intacta`, '1 cápsula, título original', sql(`SELECT count(*)||' · '||max(titulo) FROM capsulas WHERE capacitacion_id='${curso}'`), sql(`SELECT count(*) FROM capsulas WHERE capacitacion_id='${curso}' AND titulo<>'No'`) === '1');
}
r = await api(adminA, 'POST', `/capacitaciones/${C.obs}/capsulas`, { tipo: 'DIAPOSITIVAS', titulo: 'Corrección', materialId: M.obs });
check('CP-171', 'OBSERVED: sí se puede crear', '201 · orden 1', st(r, 200, `orden ${r.body.capsulas?.at(-1)?.orden}`), r.status < 300 && r.body.capsulas.at(-1).orden === 1);

// ---------- CP-172 · permisos por rol ----------
const rutas = (curso, capsula) => [
  ['GET', `/capacitaciones/${curso}/capsulas`],
  ['POST', `/capacitaciones/${curso}/capsulas`, { tipo: 'JUEGO', titulo: 'Intruso' }],
  ['PUT', `/capacitaciones/${curso}/capsulas/orden`, { version: 0, ids: [capsula] }],
  ['PATCH', `/capacitaciones/${curso}/capsulas/${capsula}`, { titulo: 'Intruso' }],
  ['DELETE', `/capacitaciones/${curso}/capsulas/${capsula}`],
  ['GET', `/capacitaciones/${curso}/recorrido`],
];
const primera = (await api(sup1, 'GET', `${P}/capsulas`)).body.capsulas[0].id;
for (const [quien, cookie, esperado] of [['TRABAJADOR', trab, 403], ['SUPERADMIN', su, 403], ['sin sesión', null, 401], ['supervisor A2 (no la creó)', sup2, 404]]) {
  const obtenidos = [];
  for (const [m, p, b] of rutas(C.api, primera)) obtenidos.push((await api(cookie, m, p, b)).status);
  check('CP-172', `${quien} en las 6 rutas del curso de sup A1`, `6 × ${esperado}`, obtenidos.join(','), obtenidos.every(s => s === esperado));
}
r = await api(sup1, 'GET', `/capacitaciones/${C.ajeno}/capsulas`);
check('CP-172', 'Supervisor A1 en el curso de supervisor A2', '404', st(r, 404), r.status === 404);
r = await api(adminA, 'GET', `${P}/capsulas`);
check('CP-172', 'Administrador A en el curso de su supervisor', '200', st(r, 200), r.status === 200);
check('CP-172', 'BD: ningún intento sin permiso creó cápsulas «Intruso»', '0', sql(`SELECT count(*) FROM capsulas WHERE titulo='Intruso'`), sql(`SELECT count(*) FROM capsulas WHERE titulo='Intruso'`) === '0');

// ---------- CP-173 · aislamiento entre empresas ----------
let obtenidos = [];
for (const [m, p, b] of rutas(C.api, primera)) obtenidos.push((await api(adminB, m, p, b)).status);
check('CP-173', 'Admin empresa B en las 6 rutas de un curso de empresa A', '6 × 404', obtenidos.join(','), obtenidos.every(s => s === 404));
obtenidos = [];
for (const [m, p, b] of rutas(C.b, K.b)) obtenidos.push((await api(adminA, m, p, b)).status);
check('CP-173', 'Admin empresa A en las 6 rutas de un curso de empresa B', '6 × 404', obtenidos.join(','), obtenidos.every(s => s === 404));
r = await api(adminA, 'PATCH', `${P}/capsulas/${K.b}`, { titulo: 'Intruso' });
check('CP-173', 'PATCH de la cápsula de B usando un curso propio en la ruta', '404', st(r, 404), r.status === 404);
r = await api(adminA, 'POST', `${P}/capsulas`, { tipo: 'VIDEO', titulo: 'Intruso', materialId: M.b });
check('CP-173', 'POST en curso propio con un material de empresa B', '404', st(r, 404), r.status === 404);
check('CP-173', 'BD: la cápsula de B sigue intacta', 'Cápsula B · orden 1', sql(`SELECT titulo||' · orden '||orden FROM capsulas WHERE id='${K.b}'`), sql(`SELECT titulo FROM capsulas WHERE id='${K.b}'`) === 'Cápsula B');

// ---------- CP-174 · límite de 50 ----------
r = await api(adminA, 'GET', `/capacitaciones/${C.lleno}/capsulas`);
const vl = r.body.version;
check('CP-174', 'Curso con 50 cápsulas informa el máximo', '200 · 50 cápsulas · maxCapsulas 50', st(r, 200, `${r.body.capsulas?.length} · max ${r.body.maxCapsulas}`), r.status < 300 && r.body.capsulas.length === 50 && r.body.maxCapsulas === 50);
r = await api(adminA, 'POST', `/capacitaciones/${C.lleno}/capsulas`, { tipo: 'JUEGO', titulo: 'La 51', version: vl });
check('CP-174', 'POST de la cápsula 51', '400 «hasta 50 cápsulas»', st(r, 400), r.status === 400 && /50/.test(msg(r.body)));
const ids50 = (await api(adminA, 'GET', `/capacitaciones/${C.lleno}/capsulas`)).body.capsulas.map(x => x.id);
r = await api(adminA, 'PUT', `/capacitaciones/${C.lleno}/capsulas/orden`, { version: vl, ids: [...ids50].reverse() });
check('CP-174', 'Reordenar las 50 (máximo del DTO)', '201 · orden invertido', st(r, 200, `primera=${r.body.capsulas?.[0]?.titulo}`), r.status < 300 && r.body.capsulas[0].titulo === 'Juego 50' && ordenBD(C.lleno) === secuencia(50));

const resumen = { aprobados: resultados.filter(x => x.resultado === 'Aprobado').length, fallidos: resultados.filter(x => x.resultado === 'Fallido').length, total: resultados.length };
writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), resumen, mensajesIngles, resultados }, null, 2));
console.log(JSON.stringify(resumen));
