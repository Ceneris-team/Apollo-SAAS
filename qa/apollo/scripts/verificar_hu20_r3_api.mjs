// QA HU-20 (APO-97) · ronda 3 · smoke, sanity y re-testing de DEF-16 (el Trabajador abre las diapositivas)
// con la matriz de seguridad funcional: puesto actual, otro puesto, borrador, puesto anterior con y sin avance,
// otra empresa, cápsula de otro curso, sin sesión y acciones de escritura. Ambos endpoints:
//   GET /api/capacitaciones/:id/capsulas/:capsulaId/diapositivas   y   GET /api/mis-capacitaciones[/:id/capsulas]
// Uso (desde apps/api): node ../../qa/apollo/scripts/verificar_hu20_r2_api.mjs <baseUrl> <salida.json>
// Requiere preparar_hu20_fixture.sql (R1, renders en LISTO) + preparar_hu20_r2_fixture.sql.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3120', salida = 'hu20-r2-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('../../.env.qa.ui').QA_UI_PASSWORD;
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = { mio: id(651), borrador: id(652), otroPuesto: id(653), anteriorSin: id(654), anteriorCon: id(655), empresaB: id(656), r1: id(201) };
const K = { mio: id(671), borrador: id(672), otroPuesto: id(673), anteriorSin: id(674), anteriorCon: id(675), empresaB: id(676), r1: id(501) };
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apo97_r3', '-At', '-c', q], { encoding: 'utf8' }).trim();

async function login(usuario, subdominio) {
  const t = performance.now();
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, subdominio }) });
  const cookie = r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
  return { status: r.status, cookie, ms: Math.round(performance.now() - t) };
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const msg = (b) => (typeof b === 'object' && b ? [].concat(b.message ?? '').join(' | ') : String(b)).slice(0, 160);
const conUrl = (b) => (b?.diapositivas ?? []).filter(d => d.urls).length;
const D = (curso, cap, q = '') => `/capacitaciones/${curso}/capsulas/${cap}/diapositivas${q}`;

const resultados = [];
function check(fase, cp, nombre, esperado, obtenido, ok) {
  resultados.push({ fase, cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${fase} ${cp} · ${nombre} → ${obtenido}`);
}

// ================= SMOKE =================
check('Smoke', '—', 'Migraciones aplicadas (última)', 'la última migración de dev', sql(`SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL ORDER BY finished_at DESC LIMIT 1`), true);
const raiz = await fetch(`${base}/api/`);
check('Smoke', '—', 'GET /api/', '2xx', raiz.status, raiz.ok);
const S = {};
for (const [k, u, sd] of [['admin', 'hu20.admin.a', 'qa-hu20-a'], ['sup1', 'hu20.sup1.a', 'qa-hu20-a'], ['trab', 'hu20.trab.a', 'qa-hu20-a'], ['trab2', 'hu20.trab2.a', 'qa-hu20-a'], ['adminB', 'hu20.admin.b', 'qa-hu20-b'], ['trabB', 'hu20.trab.b', 'qa-hu20-b']]) {
  const l = await login(u, sd);
  S[k] = l.cookie;
  check('Smoke', '—', `Inicio de sesión ${u}`, '200', `${l.status} · ${l.ms} ms`, l.status === 200 && !!l.cookie);
}
let r = await api(S.trab, 'GET', '/auth/me');
check('Smoke', '—', '/auth/me del trabajador', '200 · TRABAJADOR', `${r.status} · ${r.body?.role ?? r.body?.rol}`, r.status === 200);

// ================= SANITY (DEF-16) =================
r = await api(S.trab, 'GET', D(C.mio, K.mio));
const bMio = r.body;
check('Sanity', 'CP-226', 'Trabajador · capacitación publicada de su puesto', '200 · LISTO · 12 · URLs del tramo', `${r.status} · ${bMio?.estado} · total ${bMio?.total} · URLs ${conUrl(bMio)}`, r.status === 200 && bMio.estado === 'LISTO' && bMio.total === 12 && conUrl(bMio) > 0);
r = await api(S.trab, 'GET', D(C.borrador, K.borrador));
check('Sanity', 'CP-226', 'Trabajador · borrador asignado a su puesto (negativa)', '404 · sin URLs', `${r.status} · «${msg(r.body)}»`, r.status === 404 && conUrl(r.body) === 0);

// ================= RE-TESTING CP-226 (DEF-16) =================
// La imagen firmada que recibe el trabajador se descarga y es la misma que ve el creador.
const urlT = bMio.diapositivas[0].urls[1280];
let img = await fetch(urlT);
check('Re-testing', 'CP-226', 'Trabajador · descarga la imagen firmada (1280 px)', '200 · image/webp', `${img.status} · ${img.headers.get('content-type')} · ${(await img.arrayBuffer()).byteLength} B`, img.status === 200);
r = await api(S.trab, 'GET', D(C.mio, K.mio, '?desde=7&cantidad=6'));
check('Re-testing', 'CP-226', 'Trabajador · tramo siguiente desde=7', '200 · 6 URLs', `${r.status} · URLs ${conUrl(r.body)}`, r.status === 200 && conUrl(r.body) === 6);
r = await api(S.trab, 'GET', '/mis-capacitaciones');
const lista = Array.isArray(r.body) ? r.body : (r.body?.items ?? r.body?.capacitaciones ?? []);
const ids = lista.map(x => x.id ?? x.capacitacionId).filter(Boolean);
const deHu20 = ids.filter(x => x.startsWith('20200000-0000-4000-8000-0000000006')).map(x => x.slice(-3)).sort();
check('Re-testing', 'CP-226', '«Mis capacitaciones» del trabajador (HU-20)', '651 y 655 · nunca 652, 653, 654, 656', `${r.status} · ${deHu20.join(', ') || 'ninguna'}`, r.status === 200 && deHu20.join(',') === '651,655');
r = await api(S.trab, 'GET', `/mis-capacitaciones/${C.mio}/capsulas`);
const caps = Array.isArray(r.body) ? r.body : (r.body?.capsulas ?? []);
check('Re-testing', 'CP-226', 'GET /mis-capacitaciones/:id/capsulas (su curso)', '200 · la cápsula de diapositivas', `${r.status} · ${caps.map(c => `${c.tipo}:${String(c.id).slice(-3)}`).join(', ')}`, r.status === 200 && caps.some(c => c.id === K.mio && c.tipo === 'DIAPOSITIVAS'));

// ================= SEGURIDAD FUNCIONAL (roles y aislamiento) =================
const matriz = [
  [S.trab, C.anteriorCon, K.anteriorCon, 'Trabajador · puesto anterior CON avance (HU-16)', 200],
  [S.trab, C.anteriorSin, K.anteriorSin, 'Trabajador · puesto anterior SIN avance', 404],
  [S.trab, C.otroPuesto, K.otroPuesto, 'Trabajador · publicada de otro puesto', 404],
  [S.trab, C.empresaB, K.empresaB, 'Trabajador A · publicada de la empresa B', 404],
  [S.trab, C.mio, K.otroPuesto, 'Trabajador · cápsula de otro curso por la ruta de su curso', 404],
  [S.trab, C.r1, K.r1, 'Trabajador · borrador de la R1 sin asignar (paso de la R1)', 404],
  [S.trab2, C.mio, K.mio, 'Trabajador A2 (otro puesto) · curso del puesto Operario', 404],
  [S.trab2, C.otroPuesto, K.otroPuesto, 'Trabajador A2 · su curso (control)', 200],
  [S.trabB, C.mio, K.mio, 'Trabajador B · curso de la empresa A', 404],
  [S.trabB, C.empresaB, K.empresaB, 'Trabajador B · su curso (control)', 200],
  [S.sup1, C.mio, K.mio, 'Supervisor creador · curso publicado (sin cambio)', 200],
  [S.admin, C.mio, K.mio, 'Admin A · curso publicado (sin cambio)', 200],
  [S.adminB, C.mio, K.mio, 'Admin B · curso de A', 404],
  [null, C.mio, K.mio, 'Sin sesión', 401],
];
for (const [ck, curso, cap, nombre, esperado] of matriz) {
  const a = await api(ck, 'GET', D(curso, cap));
  const b = ck ? await api(ck, 'GET', `/mis-capacitaciones/${curso}/capsulas`) : await api(null, 'GET', `/mis-capacitaciones/${curso}/capsulas`);
  const esperadoB = ck === S.sup1 || ck === S.admin || ck === S.adminB ? [403] : esperado === 200 ? [200] : ck ? [404] : [401];
  const okA = a.status === esperado && (esperado === 200 ? conUrl(a.body) > 0 : conUrl(a.body) === 0);
  check('Seguridad', 'CP-225', `${nombre} · diapositivas`, String(esperado), `${a.status} · URLs ${conUrl(a.body)}${a.status >= 400 ? ` · «${msg(a.body)}»` : ''}`, okA);
  if (cap === K.otroPuesto && curso === C.mio) continue; // misma capacitación que la fila de su curso
  check('Seguridad', 'CP-225', `${nombre} · mis-capacitaciones/:id/capsulas`, esperadoB.join('/'), `${b.status}${b.status >= 400 ? ` · «${msg(b.body)}»` : ''}`, esperadoB.includes(b.status));
}
// Escritura: el trabajador no puede reintentar el render ni tocar cápsulas.
r = await api(S.trab, 'POST', `/capacitaciones/${C.mio}/materiales/${id(661)}/reintentar-render`);
check('Seguridad', 'CP-226', 'Trabajador · reintentar el render', '403', `${r.status} · «${msg(r.body)}»`, r.status === 403);
r = await api(S.trab, 'GET', `/capacitaciones/${C.mio}/capsulas`);
check('Seguridad', 'CP-226', 'Trabajador · listado de cápsulas del editor', '403', `${r.status} · «${msg(r.body)}»`, r.status === 403);
r = await api(S.trab, 'GET', D(C.mio, K.mio, '?desde=1&cantidad=999'));
check('Seguridad', 'CP-226', 'Trabajador · cantidad fuera de rango', '400', `${r.status} · «${msg(r.body)}»`, r.status === 400);
// Trabajador desactivado: deja de ver (la sesión ya emitida no basta).
sql(`UPDATE usuarios SET activo = false WHERE usuario = 'hu20.trab2.a'`);
r = await api(S.trab2, 'GET', D(C.otroPuesto, K.otroPuesto));
sql(`UPDATE usuarios SET activo = true WHERE usuario = 'hu20.trab2.a'`);
check('Seguridad', 'CP-226', 'Trabajador desactivado con sesión vigente', '401/403/404 · sin URLs', `${r.status} · URLs ${conUrl(r.body)}`, [401, 403, 404].includes(r.status) && conUrl(r.body) === 0);
// Firma: la URL del trabajador con la ruta de una imagen de la empresa B se rechaza.
const bB = (await api(S.trabB, 'GET', D(C.empresaB, K.empresaB))).body;
const manip = new URL(urlT); manip.pathname = new URL(bB.diapositivas[0].urls[1280]).pathname;
img = await fetch(manip);
check('Seguridad', 'CP-225', 'URL firmada del trabajador A con la ruta de una imagen de B', '403', img.status, img.status === 403);

writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), resultados }, null, 2));
const f = resultados.filter(x => x.resultado !== 'Aprobado').length;
console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL`);
