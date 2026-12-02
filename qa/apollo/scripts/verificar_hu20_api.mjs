// QA HU-20 (APO-97) · API de diapositivas: tramo y URLs firmadas (CA1), imágenes por diapositiva (detalle 1),
// errores y reintento del render, aislamiento entre empresas y roles, y firma de las URLs.
// Uso (desde apps/api, para resolver sharp): node ../../qa/apollo/scripts/verificar_hu20_api.mjs <baseUrl> <salida.json>
// Requiere preparar_hu20_fixture.sql + subir_hu20_fixture.mjs y los renders ya en LISTO (304 en ERROR).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(join(process.cwd(), 'package.json'));
const sharp = require('sharp');

const [base = 'http://127.0.0.1:3120', salida = 'hu20-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const ui = leerEnv('../../.env.qa.ui');
const PASS = ui.QA_UI_PASSWORD;
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const C = { a1: id(201), a2: id(202), b: id(204) };
const K = { pdf: id(501), rango: id(502), pptx: id(503), ppt: id(504), danado: id(505), video: id(506), a2: id(511), b: id(541) };
const M = { pdf: id(301), danado: id(304), video: id(305) };

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const t = performance.now();
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json, bytes: Buffer.byteLength(texto), ms: Math.round(performance.now() - t) };
}
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
const msg = (b) => (typeof b === 'object' && b ? [].concat(b.message ?? '').join(' | ') : String(b)).slice(0, 200);
const conUrl = (b) => (b.diapositivas ?? []).filter(d => d.urls).map(d => d.numero);
const rango = (a) => a.length ? `${a[0]}–${a.at(-1)} (${a.length})` : 'ninguna';

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado, obtenido, resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}

const sup1 = await login('hu20.sup1.a', 'qa-hu20-a');
const sup2 = await login('hu20.sup2.a', 'qa-hu20-a');
const adminA = await login('hu20.admin.a', 'qa-hu20-a');
const adminB = await login('hu20.admin.b', 'qa-hu20-b');
const trab = await login('hu20.trab.a', 'qa-hu20-a');
const su = await login(ui.QA_UI_USUARIO);
const D = (curso, cap, q = '') => `/capacitaciones/${curso}/capsulas/${cap}/diapositivas${q}`;

// ---------- CP-216 · CA1 · primera respuesta pequeña: todas con LQIP, URLs solo del tramo ----------
let r = await api(sup1, 'GET', D(C.a1, K.pdf));
const b0 = r.body;
check('CP-216', 'GET diapositivas PDF 12 sin parámetros', '200 · LISTO · 12 con LQIP y dimensiones · URLs solo en 1–6 · 3 anchos',
  `${r.status} · ${b0.estado} · total ${b0.total} · LQIP ${b0.diapositivas?.filter(d => d.lqip?.startsWith('data:image/')).length} · URLs ${rango(conUrl(b0))} · anchos ${JSON.stringify(b0.anchos)} · ${r.bytes} B · ${r.ms} ms`,
  r.status === 200 && b0.estado === 'LISTO' && b0.total === 12 && b0.diapositivas.every(d => d.lqip?.startsWith('data:image/') && d.ancho > 0 && d.alto > 0) && JSON.stringify(conUrl(b0)) === '[1,2,3,4,5,6]' && JSON.stringify(b0.anchos) === '[480,1280,2560]');
r = await api(sup1, 'GET', D(C.a1, K.pdf, '?desde=7&cantidad=6'));
check('CP-216', 'Tramo siguiente desde=7 cantidad=6', '200 · URLs en 7–12', `${r.status} · URLs ${rango(conUrl(r.body))}`, r.status === 200 && JSON.stringify(conUrl(r.body)) === '[7,8,9,10,11,12]');
r = await api(sup1, 'GET', D(C.a1, K.pptx, '?desde=1&cantidad=40'));
check('CP-216', 'cantidad=40 (máximo) en el PPTX de 50', '200 · URLs en 1–40', `${r.status} · URLs ${rango(conUrl(r.body))} · ${r.bytes} B`, r.status === 200 && conUrl(r.body).length === 40);
for (const [q, esperado] of [['?cantidad=41', 400], ['?cantidad=0', 400], ['?desde=0', 400], ['?desde=abc', 400]]) {
  r = await api(sup1, 'GET', D(C.a1, K.pdf, q));
  check('CP-216', `Parámetro inválido ${q}`, `${esperado} con mensaje`, `${r.status} · «${msg(r.body)}»`, r.status === esperado);
}
r = await api(sup1, 'GET', D(C.a1, K.pdf, '?desde=99'));
check('CP-216', 'desde=99 mayor que el total (12)', '200 · se acota a la última diapositiva', `${r.status} · URLs ${rango(conUrl(r.body))}`, r.status === 200 && JSON.stringify(conUrl(r.body)) === '[12]');
const r2 = await api(sup1, 'GET', D(C.a1, K.pdf));
check('CP-216', 'URLs estables dentro de la misma hora (caché del navegador)', 'Misma URL en dos peticiones seguidas',
  r2.body.diapositivas[0].urls[1280] === b0.diapositivas[0].urls[1280] ? 'idénticas' : 'distintas', r2.body.diapositivas[0].urls[1280] === b0.diapositivas[0].urls[1280]);

// ---------- CP-217 · Det. 1 · imágenes WebP por diapositiva en 3 anchos ----------
const pesos = {};
for (const a of [480, 1280, 2560]) {
  const t = performance.now();
  const img = await fetch(b0.diapositivas[0].urls[a]);
  const buf = Buffer.from(await img.arrayBuffer());
  const meta = img.status === 200 ? await sharp(buf).metadata() : {};
  pesos[a] = { status: img.status, tipo: img.headers.get('content-type'), cache: img.headers.get('cache-control'), kb: +(buf.length / 1024).toFixed(1), ancho: meta.width, alto: meta.height, formato: meta.format, ms: Math.round(performance.now() - t) };
}
check('CP-217', 'Diapositiva 1 del PDF en 480/1280/2560', '200 · image/webp · lado mayor 480/1280/2560 · Cache-Control immutable',
  Object.entries(pesos).map(([a, p]) => `${a}: ${p.status} ${p.formato} ${p.ancho}×${p.alto} ${p.kb} KB`).join(' · ') + ` · cache «${pesos[1280].cache}»`,
  Object.entries(pesos).every(([a, p]) => p.status === 200 && p.formato === 'webp' && Math.max(p.ancho, p.alto) === +a) && /immutable/.test(pesos[1280].cache ?? ''));
const hoja = b0.diapositivas[0];
check('CP-217', 'Dimensiones del manifiesto = imagen real de 2560', `${pesos[2560].ancho}×${pesos[2560].alto} (16:9)`, `${hoja.ancho}×${hoja.alto}`, hoja.ancho === pesos[2560].ancho && hoja.alto === pesos[2560].alto);
r = await api(sup1, 'GET', D(C.a1, K.rango));
check('CP-217', 'Cápsula PDF páginas 3–5', '200 · total 3 · páginas 3,4,5 numeradas 1–3', `${r.status} · total ${r.body.total} · páginas ${r.body.diapositivas?.map(d => d.pagina)} · números ${r.body.diapositivas?.map(d => d.numero)}`,
  r.status === 200 && r.body.total === 3 && JSON.stringify(r.body.diapositivas.map(d => d.pagina)) === '[3,4,5]');

// ---------- CP-218 · Det. 1 · PPT y PPTX convertidos a imágenes por diapositiva ----------
for (const [cap, nombre] of [[K.pptx, 'PPTX'], [K.ppt, 'PPT']]) {
  r = await api(sup1, 'GET', D(C.a1, cap));
  const u = r.body.diapositivas?.[0]?.urls?.[1280];
  const img = u ? await fetch(u) : null;
  const buf = img ? Buffer.from(await img.arrayBuffer()) : Buffer.alloc(0);
  const st = img?.status === 200 ? await sharp(buf).stats() : null;
  const meta = img?.status === 200 ? await sharp(buf).metadata() : {};
  check('CP-218', `${nombre} de 50 diapositivas`, '200 · LISTO · total 50 · imagen 1 en WebP con contenido (no en blanco)',
    `${r.status} · ${r.body.estado} · total ${r.body.total} · ${meta.width}×${meta.height} · desviación ${st ? st.channels[0].stdev.toFixed(1) : '-'}`,
    r.status === 200 && r.body.total === 50 && st && st.channels[0].stdev > 5);
}
check('CP-218', 'PPT: número real de diapositivas en metadatos', 'metadatos.diapositivas = 50', sql(`SELECT metadatos::text FROM materiales_capacitacion WHERE id='${id(303)}'`), /"diapositivas": 50/.test(sql(`SELECT metadatos::text FROM materiales_capacitacion WHERE id='${id(303)}'`)));
r = await api(sup1, 'GET', `/capacitaciones/${C.a1}/materiales`);
const lista = Array.isArray(r.body) ? r.body : (r.body.materiales ?? []);
const est = Object.fromEntries(lista.map(m => [m.id.slice(-3), m.renderEstado]));
check('CP-220', 'Lista de materiales con renderEstado y renderMotivo', 'pdf/pptx/ppt LISTO · dañado ERROR con motivo · mp4 NO_APLICA',
  `${r.status} · ${JSON.stringify(est)} · motivo 304 «${lista.find(m => m.id === M.danado)?.renderMotivo}»`,
  r.status === 200 && est['301'] === 'LISTO' && est['302'] === 'LISTO' && est['303'] === 'LISTO' && est['304'] === 'ERROR' && est['305'] === 'NO_APLICA' && !!lista.find(m => m.id === M.danado)?.renderMotivo);

// ---------- CP-219 · error del render y reintento ----------
r = await api(sup1, 'GET', D(C.a1, K.danado));
check('CP-219', 'Cápsula con PDF dañado', '200 · ERROR · motivo seguro (sin rutas ni trazas) · sin diapositivas', `${r.status} · ${r.body.estado} · «${r.body.motivo}» · ${r.body.diapositivas?.length}`,
  r.status === 200 && r.body.estado === 'ERROR' && r.body.motivo && !/[\\/]|at |Error:/.test(r.body.motivo) && r.body.diapositivas.length === 0);
r = await api(sup1, 'POST', `/capacitaciones/${C.a1}/materiales/${M.pdf}/reintentar-render`);
check('CP-219', 'Reintentar un render LISTO', '409 · no está en error', `${r.status} · «${msg(r.body)}»`, r.status === 409);
r = await api(sup1, 'POST', `/capacitaciones/${C.a1}/materiales/${M.video}/reintentar-render`);
check('CP-219', 'Reintentar en un video (NO_APLICA)', '409/400', `${r.status} · «${msg(r.body)}»`, r.status === 409 || r.status === 400);
r = await api(adminB, 'POST', `/capacitaciones/${C.a1}/materiales/${M.danado}/reintentar-render`);
check('CP-225', 'Empresa B reintenta el render de la empresa A', '404/403 · sin cambios', `${r.status} · estado ${sql(`SELECT render_estado FROM materiales_capacitacion WHERE id='${M.danado}'`)}`, (r.status === 404 || r.status === 403) && sql(`SELECT render_estado FROM materiales_capacitacion WHERE id='${M.danado}'`) === 'ERROR');
r = await api(sup1, 'POST', `/capacitaciones/${C.a1}/materiales/${M.danado}/reintentar-render`);
const tras = await api(sup1, 'GET', D(C.a1, K.danado));
check('CP-219', 'Reintentar el render en ERROR', '2xx · renderEstado PENDIENTE · intentos 0 · el visor pasa a PROCESANDO', `${r.status} · ${r.body.renderEstado} · visor ${tras.body.estado}`,
  r.status < 300 && (r.body.renderEstado === 'PENDIENTE' || r.body.renderEstado === 'PROCESANDO') && tras.body.estado === 'PROCESANDO');
let fin = '';
for (let i = 0; i < 60; i++) { fin = sql(`SELECT render_estado || '|' || render_intentos || '|' || coalesce(render_motivo,'') FROM materiales_capacitacion WHERE id='${M.danado}'`); if (fin.startsWith('ERROR')) break; await new Promise(s => setTimeout(s, 2000)); }
check('CP-219', 'El reintento de un archivo dañado vuelve a ERROR', 'ERROR con el mismo motivo', fin, fin.startsWith('ERROR|') && /dañado/.test(fin));

// ---------- CP-225 · aislamiento entre empresas y supervisores ----------
const casos = [
  [adminB, D(C.a1, K.pdf), 'Admin empresa B → cápsula de A', [404]],
  [adminB, D(C.b, K.b), 'Admin empresa B → su propia cápsula (control)', [200]],
  [sup2, D(C.a1, K.pdf), 'Supervisor A2 → curso de A1', [404]],
  [sup1, D(C.a2, K.a2), 'Supervisor A1 → curso de A2', [404]],
  [adminA, D(C.a2, K.a2), 'Admin A → curso de A2 de su empresa', [200]],
  [sup1, D(C.a1, K.b), 'Cápsula de B por la ruta del curso de A1', [404]],
  [adminA, D(C.a1, K.video), 'Cápsula de video', [400]],
];
for (const [ck, path, nombre, ok] of casos) {
  r = await api(ck, 'GET', path);
  check('CP-225', nombre, ok.join('/'), `${r.status} · URLs ${conUrl(r.body ?? {}).length}${r.status >= 400 ? ` · «${msg(r.body)}»` : ''}`, ok.includes(r.status) && (r.status === 200 || conUrl(r.body ?? {}).length === 0));
}
// Firma: cambiar la clave de la URL firmada (A → B) o la fecha debe ser rechazado por S3.
const uA = new URL(b0.diapositivas[0].urls[1280]);
const bB = (await api(adminB, 'GET', D(C.b, K.b))).body;
const uB = new URL(bB.diapositivas[0].urls[1280]);
const manip = new URL(uA); manip.pathname = uB.pathname;
let img = await fetch(manip);
check('CP-225', 'URL firmada de A con la ruta de una imagen de B', '403 de S3 (firma inválida)', `${img.status}`, img.status === 403);
const sinFirma = new URL(uA); sinFirma.search = '';
img = await fetch(sinFirma);
check('CP-225', 'Imagen sin firma (bucket privado)', '403', `${img.status}`, img.status === 403);

// ---------- CP-226 · roles sin permiso, sesión y vigencia de la firma ----------
for (const [ck, nombre, ok] of [[trab, 'TRABAJADOR de la empresa A (actor de la HU)', [200]], [su, 'SUPERADMIN', [403, 404]], [null, 'Sin sesión', [401]]]) {
  r = await api(ck, 'GET', D(C.a1, K.pdf));
  check('CP-226', nombre, ok.join('/'), `${r.status} · «${msg(r.body)}»`, ok.includes(r.status));
}
r = await api(sup1, 'GET', `/capacitaciones/${C.a1}/capsulas/no-es-uuid/diapositivas`);
check('CP-226', 'Id de cápsula no UUID', '400', `${r.status}`, r.status === 400);
const fecha = uA.searchParams.get('X-Amz-Date'), expira = +uA.searchParams.get('X-Amz-Expires');
const firmada = new Date(`${fecha.slice(0, 4)}-${fecha.slice(4, 6)}-${fecha.slice(6, 8)}T${fecha.slice(9, 11)}:${fecha.slice(11, 13)}:${fecha.slice(13, 15)}Z`);
const vence = new Date(firmada.getTime() + expira * 1000);
check('CP-226', 'Vigencia de la firma', 'Firmada a la hora en punto · 7200 s · expiraEn coincide · ≥ 1 h restante',
  `firmada ${firmada.toISOString()} · ${expira} s · vence ${vence.toISOString()} · expiraEn ${b0.expiraEn} · resta ${Math.round((vence - Date.now()) / 60000)} min`,
  firmada.getUTCMinutes() === 0 && firmada.getUTCSeconds() === 0 && expira === 7200 && vence.toISOString() === b0.expiraEn && vence - Date.now() >= 3600_000);
const vieja = new URL(uA); vieja.searchParams.set('X-Amz-Date', '20261201T000000Z');
img = await fetch(vieja);
check('CP-226', 'URL con fecha de firma alterada (caducada)', '403', `${img.status}`, img.status === 403);

writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), pesos, resultados }, null, 2));
const f = resultados.filter(x => x.resultado !== 'Aprobado').length;
console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL`);
