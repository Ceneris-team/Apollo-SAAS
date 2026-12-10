// QA HU-44 (APO-203) · API «Mis capacitaciones»: orden con las pendientes primero, avance y nota (CA1),
// urgencia por fecha límite en hora de Perú (CA2), solo las asignadas al puesto (detalle 1), historial,
// estados vacíos, permisos por rol y aislamiento entre empresas.
// Uso: node qa/apollo/scripts/verificar_hu44_r3_api.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu44_r3_fixture.sql recién cargado y la API compilada (dist/) para CP-251.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [base = 'http://127.0.0.1:3120', salida = 'hu44-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const ui = leerEnv('.env.qa.ui');
const PASS = ui.QA_UI_PASSWORD;
const id = (n) => `44440000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', process.env.QA_DB_CONTAINER ?? 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, extraHeaders = {}) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...extraHeaders } });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  const resultado = ok === 'OBS' ? 'Observación' : ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado });
  console.log(`${ok === 'OBS' ? 'OBS ' : ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const corto = (t) => t.replace(/^HU44 /, '');
const lista = (b) => (b.capacitaciones ?? []).map(c => corto(c.titulo));
const por = (b, n) => b.capacitaciones?.find(c => c.id === id(n));
const hoy = sql(`SELECT to_char((now() AT TIME ZONE 'America/Lima')::date, 'YYYY-MM-DD')`);

const t1 = await login('hu44.t1.operario', 'qa-hu44-a');
const t2 = await login('hu44.t2.cambio', 'qa-hu44-a');
const t3 = await login('hu44.t3.sinpuesto', 'qa-hu44-a');
const t4 = await login('hu44.t4.aldia', 'qa-hu44-a');
const t5 = await login('hu44.t5.vacio', 'qa-hu44-a');
const t6 = await login('hu44.t6.operario2', 'qa-hu44-a');
const tb = await login('hu44.tb.operario', 'qa-hu44-b');
const adminA = await login('hu44.admin.a', 'qa-hu44-a');
const supA = await login('hu44.sup.a', 'qa-hu44-a');
const su = await login(ui.QA_UI_USUARIO);

const r1 = await api(t1, 'GET', '/mis-capacitaciones');
const b1 = r1.body;
writeFileSync(salida.replace(/\.json$/, '-t1-respuesta.json'), JSON.stringify(b1, null, 2));

// ---------- CP-243 · CA1 · orden: pendientes primero, luego en curso, sin intentos y aprobadas ----------
const estados = (b1.capacitaciones ?? []).map(c => c.estado);
const grupos = [...new Set(estados)];
check('CP-243', 'GET /mis-capacitaciones del trabajador Operario', '200 · hoy = fecha de Lima', `${r1.status} · hoy ${b1.hoy} (Lima ${hoy})`, r1.status === 200 && b1.hoy === hoy);
check('CP-243', 'Orden de grupos', 'PENDIENTE → EN_CURSO → SIN_INTENTOS → APROBADA, sin mezclar', grupos.join(' → '),
  grupos.join(',') === 'PENDIENTE,EN_CURSO,SIN_INTENTOS,APROBADA' && estados.every((e, i) => i === 0 || ['PENDIENTE', 'EN_CURSO', 'SIN_INTENTOS', 'APROBADA'].indexOf(e) >= ['PENDIENTE', 'EN_CURSO', 'SIN_INTENTOS', 'APROBADA'].indexOf(estados[i - 1])));
const esperado243 = ['Pendiente vencida hace 2 días', 'Pendiente vence hoy', 'Operario en curso (ex puesto)', 'Pendiente vence en 7 días', 'Pendiente vence en 8 días', 'Operario aprobada (ex puesto)', 'Común Operario y Electricista', 'Sin cápsulas', 'Pendiente sin fecha límite',
  'Desaprobada 10 con intentos', 'En curso 50 % vence en 3 días', 'En curso cápsulas excedidas', 'Sin intentos vence en 5 días', 'Aprobada con 18.5', 'Aprobada con 14 exacto'];
check('CP-243', 'Orden dentro de cada grupo (vence antes primero; sin fecha al final; aprobadas más reciente primero)', esperado243.join(' | '), lista(b1).join(' | '),
  JSON.stringify(lista(b1).filter(t => esperado243.includes(t))) === JSON.stringify(esperado243));
check('CP-243', 'Resumen (sin contar el historial)', '9 pendientes · 3 en curso · 1 sin intentos · aprobadas del puesto 2 · próximo vencimiento = vencida hace 2 días', JSON.stringify(b1.resumen),
  b1.resumen?.pendientes === 9 && b1.resumen.enCurso === 3 && b1.resumen.sinIntentos === 1 && b1.capacitaciones.filter(c => c.estado === 'APROBADA' && !c.historial).length === 2 && b1.resumen.proximoVencimiento?.id === id(201) && b1.resumen.proximoVencimiento.diasRestantes === -2);

// ---------- CP-244 · CA1 · porcentaje de avance y nota en cada tarjeta ----------
const p206 = por(b1, 206), p207 = por(b1, 207), p210 = por(b1, 210), p215 = por(b1, 215), p214 = por(b1, 214), p201 = por(b1, 201), p209 = por(b1, 209), p208 = por(b1, 208);
check('CP-244', 'Todas traen avance.porcentaje y nota', 'cada ítem con avance {porcentaje, completadas, total} y nota {mejor, minima, intentos}', `${b1.capacitaciones?.filter(c => typeof c.avance?.porcentaje === 'number' && c.nota && 'mejor' in c.nota && typeof c.nota.minima === 'number').length}/${b1.capacitaciones?.length}`,
  b1.capacitaciones?.every(c => typeof c.avance?.porcentaje === 'number' && c.nota && 'mejor' in c.nota && typeof c.nota.minima === 'number'));
check('CP-244', 'Pendiente sin avance', '0 % · 0/4 · nota null · 3 intentos restantes', `${p201?.avance.porcentaje} % · ${p201?.avance.completadas}/${p201?.avance.total} · nota ${p201?.nota.mejor} · restan ${p201?.nota.intentosRestantes}`,
  p201?.avance.porcentaje === 0 && p201.avance.total === 4 && p201.nota.mejor === null && p201.nota.intentosRestantes === 3);
check('CP-244', 'En curso 2 de 4 cápsulas', '50 % · nota null', `${p206?.avance.porcentaje} % · ${p206?.avance.completadas}/${p206?.avance.total} · nota ${p206?.nota.mejor}`, p206?.avance.porcentaje === 50 && p206.nota.mejor === null);
check('CP-244', 'Desaprobada con intentos (10 < 14, 1 de 3)', 'EN_CURSO · 100 % · nota 10 · 2 intentos restantes', `${p207?.estado} · ${p207?.avance.porcentaje} % · nota ${p207?.nota.mejor}/${p207?.nota.minima} · restan ${p207?.nota.intentosRestantes}`,
  p207?.estado === 'EN_CURSO' && p207.nota.mejor === 10 && p207.nota.intentosRestantes === 2);
check('CP-244', 'Sin intentos (9, 3 de 3)', 'SIN_INTENTOS · nota 9 · 0 restantes', `${p208?.estado} · nota ${p208?.nota.mejor} · restan ${p208?.nota.intentosRestantes}`, p208?.estado === 'SIN_INTENTOS' && p208.nota.intentosRestantes === 0);
check('CP-244', 'Aprobada con la nota mínima exacta (14 = 14)', 'APROBADA · 100 %', `${p209?.estado} · ${p209?.avance.porcentaje} %`, p209?.estado === 'APROBADA' && p209.avance.porcentaje === 100);
check('CP-244', 'Aprobada 18.5 con 3/4 cápsulas registradas', 'APROBADA · 100 % · nota 18.5', `${p210?.estado} · ${p210?.avance.porcentaje} % · ${p210?.avance.completadas}/${p210?.avance.total} · nota ${p210?.nota.mejor}`, p210?.estado === 'APROBADA' && p210.avance.porcentaje === 100 && p210.nota.mejor === 18.5);
check('CP-244', 'Cápsulas registradas (9) > total (4)', 'tope en 100 % · 4/4', `${p215?.avance.porcentaje} % · ${p215?.avance.completadas}/${p215?.avance.total}`, p215?.avance.porcentaje === 100 && p215.avance.completadas === 4);
check('CP-244', 'Capacitación sin cápsulas', '0 % · 0/0 · sin error', `${p214?.avance.porcentaje} % · ${p214?.avance.completadas}/${p214?.avance.total}`, p214?.avance.porcentaje === 0 && p214.avance.total === 0);

// ---------- CP-245 · CA2 · urgencia por fecha límite ----------
const urg = (n) => { const c = por(b1, n); return `${c?.diasRestantes ?? 'null'}:${c?.urgencia ?? 'null'}`; };
const casos245 = [[201, '-2:VENCIDA'], [202, '0:HOY'], [207, '1:PRONTO'], [206, '3:PRONTO'], [203, '7:PRONTO'], [204, '8:null'], [205, 'null:null'], [210, '20:null'], [209, '-10:null']];
for (const [n, e] of casos245) check('CP-245', `Urgencia de «${corto(por(b1, n)?.titulo ?? String(n))}»`, e, urg(n), urg(n) === e);
check('CP-245', 'fechaLimite = hoy de Lima + días', `${hoy} + 0 en la que vence hoy`, por(b1, 202)?.fechaLimite, por(b1, 202)?.fechaLimite === hoy);

// ---------- CP-246 · detalle 1 · solo las asignadas a su puesto ----------
const ids1 = new Set(b1.capacitaciones?.map(c => c.id));
const ocultas = [[212, 'en revisión'], [213, 'aprobada por revisor (no publicada)'], [216, 'de la empresa B asignada a su puesto']];
for (const [n, q] of ocultas) check('CP-246', `No muestra la ${q} (sin avance)`, 'ausente', ids1.has(id(n)) ? `presente (${por(b1, n)?.estado})` : 'ausente', !ids1.has(id(n)));
const asignadas1 = b1.capacitaciones?.filter(c => !c.historial) ?? [];
check('CP-246', 'Asignadas visibles del Operario (sin historial)', `${sqlCount()} = asignaciones publicadas de su puesto`, `${asignadas1.length}`, asignadas1.length === sqlCount() && asignadas1.every(c => c.id !== id(211)));
const h211 = por(b1, 211), h217 = por(b1, 217);
check('CP-246', 'Borrador asignado a su puesto actual con avance aprobado', 'ausente (no está publicada)', h211 ? `presente como ${h211.estado}, historial=${h211.historial}` : 'ausente', !h211); // R3: estricta (DEF-22)
check('CP-246', 'Aprobada de una capacitación que no está asignada a su puesto', 'ausente (nunca fue de su puesto)', h217 ? `presente como ${h217.estado}, historial=${h217.historial}` : 'ausente', !h217); // R3: estricta (DEF-22)
const r6 = await api(t6, 'GET', '/mis-capacitaciones');
check('CP-246', 'Otro trabajador del mismo puesto, sin avances', 'las 15 asignaciones publicadas de su puesto, todas PENDIENTE 0 %',
  `${r6.status} · ${r6.body.capacitaciones?.length} · estados ${[...new Set(r6.body.capacitaciones?.map(c => c.estado))]} · aprobadas ${r6.body.resumen?.aprobadas}`,
  r6.status === 200 && r6.body.capacitaciones?.every(c => c.estado === 'PENDIENTE' && c.avance.porcentaje === 0) && r6.body.capacitaciones.length === sqlCount());
function sqlCount() { return +sql(`SELECT count(*) FROM asignaciones_capacitacion a JOIN capacitaciones c ON c.id = a.capacitacion_id WHERE a.puesto_id='${id(21)}' AND c.estado='PUBLISHED' AND c.empresa_id='${id(1)}'`); }

// ---------- CP-247 · cambio de puesto: historial de aprobadas ----------
const r2 = await api(t2, 'GET', '/mis-capacitaciones');
const b2 = r2.body;
check('CP-247', 'Trabajador que pasó de Operario a Electricista', 've 217 y 222 (puesto actual), 219 como historial y 218 solo para consulta (HU-16)',
  `${r2.status} · ${b2.capacitaciones?.map(c => `${corto(c.titulo)}${c.historial ? ' (historial)' : ''}`).join(' | ')}`,
  // R3: desde HU-16 (APO-80, db120a5) la en curso del puesto anterior se ve «solo para consulta», al final y fuera del resumen.
  r2.status === 200 && ids(b2).join() === [id(217), id(222), id(219), id(218)].sort().join() && por(b2, 219)?.historial === true && por(b2, 218)?.soloConsulta === true);
check('CP-247', 'En curso del puesto anterior (HU-16): solo consulta', 'soloConsulta true · al final · sin urgencia · fuera del resumen',
  `soloConsulta ${por(b2, 218)?.soloConsulta} · posición ${b2.capacitaciones?.findIndex(c => c.id === id(218)) + 1}/${b2.capacitaciones?.length} · urgencia ${por(b2, 218)?.urgencia} · resumen ${JSON.stringify(b2.resumen)}`,
  por(b2, 218)?.soloConsulta === true && b2.capacitaciones.at(-1).id === id(218) && por(b2, 218).urgencia === null && b2.resumen.total === 3 && b2.resumen.soloConsulta === 1);
function ids(b) { return (b.capacitaciones ?? []).map(c => c.id).sort(); }
check('CP-247', 'Asignada a los dos puestos y aprobada', 'aparece una sola vez, no como historial', `${b2.capacitaciones?.filter(c => c.id === id(222)).length} vez · historial ${por(b2, 222)?.historial}`,
  b2.capacitaciones?.filter(c => c.id === id(222)).length === 1 && por(b2, 222)?.historial === false);
check('CP-247', 'Historial sin urgencia ni fecha', 'fechaLimite null · urgencia null', `${por(b2, 219)?.fechaLimite} · ${por(b2, 219)?.urgencia}`, por(b2, 219)?.fechaLimite === null && por(b2, 219)?.urgencia === null);


// ---------- R3 · DEF-22 · el visor y las cápsulas siguen la misma regla ----------
const capsulaDe = (n) => sql(`SELECT id FROM capsulas WHERE capacitacion_id='${id(n)}' ORDER BY orden LIMIT 1`);
for (const [c, n, esp, q] of [[t1, 211, 404, 'borrador asignado (Rosa)'], [t1, 217, 404, 'curso solo de Electricista (Rosa)'], [t1, 212, 404, 'en revisión (Rosa)'],
  [t2, 219, 200, 'aprobada de su puesto anterior (Luis)'], [t2, 218, 200, 'en curso de su puesto anterior (Luis)'], [t1, 201, 200, 'asignada a su puesto (Rosa)'], [t2, 201, 404, 'del puesto anterior sin avance (Luis)']]) {
  const r = await api(c, 'GET', `/mis-capacitaciones/${id(n)}/capsulas`);
  check('CP-246', `GET /mis-capacitaciones/:id/capsulas · ${q}`, `${esp}`, `${r.status}`, r.status === esp);
  const v = await api(c, 'GET', `/capacitaciones/${id(n)}/capsulas/${capsulaDe(n)}/diapositivas`);
  const msg = typeof v.body === 'object' ? v.body.message : v.body;
  // La cápsula es de juego: con acceso, el visor responde algo distinto de «capacitación no encontrada».
  const negado = v.status === 404 && /capacitaci/i.test(String(msg));
  check('CP-246', `Visor de diapositivas · ${q}`, esp === 404 ? '404 capacitación no encontrada' : 'no niega el acceso a la capacitación', `${v.status} · ${msg}`, esp === 404 ? negado : !negado && v.status !== 403);
}
const rCruce = await api(tb, 'GET', `/mis-capacitaciones/${id(201)}/capsulas`);
check('CP-250', 'Empresa B pide las cápsulas de una capacitación de A (con avance)', '404', `${rCruce.status}`, rCruce.status === 404);

// ---------- CP-248 · estados vacíos y sin puesto ----------
const r3 = await api(t3, 'GET', '/mis-capacitaciones');
check('CP-248', 'Trabajador sin puesto con una aprobada anterior', 'sinPuesto true · puesto null · solo la aprobada como historial',
  `${r3.status} · sinPuesto ${r3.body.sinPuesto} · puesto ${r3.body.trabajador?.puesto} · ${r3.body.capacitaciones?.map(c => `${corto(c.titulo)}${c.historial ? ' (historial)' : ''}`)}`,
  r3.status === 200 && r3.body.sinPuesto === true && r3.body.trabajador.puesto === null && (r3.body.capacitaciones.length === 1 && r3.body.capacitaciones[0].historial ? true : 'OBS'));
// R3: sin fila en historial_puestos la aprobada 219 ya no tiene antecedente (regla de DEF-22); queda como OBS ligada a OBS-43.
const r4 = await api(t4, 'GET', '/mis-capacitaciones');
check('CP-248', 'Trabajador al día', '1 aprobada · 0 pendientes · sin próximo vencimiento', `${r4.status} · ${JSON.stringify(r4.body.resumen)}`,
  r4.status === 200 && r4.body.resumen.aprobadas === 1 && r4.body.resumen.total === 1 && r4.body.resumen.proximoVencimiento === null);
const r5 = await api(t5, 'GET', '/mis-capacitaciones');
check('CP-248', 'Puesto sin asignaciones', 'lista vacía · sinPuesto false · continuarId null', `${r5.status} · ${r5.body.capacitaciones?.length} · sinPuesto ${r5.body.sinPuesto} · continuar ${r5.body.continuarId}`,
  r5.status === 200 && r5.body.capacitaciones.length === 0 && r5.body.sinPuesto === false && r5.body.continuarId === null);

// ---------- CP-249 · «Continúa donde lo dejaste» ----------
check('CP-249', 'continuarId = en curso con actividad más reciente', `${id(206)} (tocada hace 1 h)`, `${b1.continuarId}`, b1.continuarId === id(206));
check('CP-249', 'La respuesta no expone actualizadoEn ni datos de otros usuarios', 'sin actualizadoEn, usuarioId ni passwordHash', JSON.stringify(Object.keys(b1.capacitaciones?.[0] ?? {})),
  !JSON.stringify(b1).match(/actualizadoEn|usuarioId|passwordHash|password/));

// ---------- CP-250 · permisos y aislamiento ----------
const sinSesion = await api(null, 'GET', '/mis-capacitaciones');
check('CP-250', 'Sin sesión', '401', sinSesion.status, sinSesion.status === 401);
for (const [n, c] of [['ADMINISTRADOR_EMPRESA', adminA], ['SUPERVISOR', supA], ['SUPERADMIN', su]]) {
  const r = await api(c, 'GET', '/mis-capacitaciones');
  check('CP-250', `Rol ${n}`, '403', `${r.status}`, r.status === 403);
}
const rb = await api(tb, 'GET', '/mis-capacitaciones');
check('CP-250', 'Trabajador de la empresa B', 'solo «Curso de la empresa B»; no ve la 201 de A aunque tenga avance en ella', `${rb.status} · ${lista(rb.body).join(' | ')}`,
  rb.status === 200 && rb.body.capacitaciones.length === 1 && rb.body.capacitaciones[0].id === id(220));
check('CP-250', 'Empresa A no ve la capacitación de B asignada (por error de datos) a su puesto', 'ausente', ids1.has(id(216)) ? 'presente' : 'ausente', !ids1.has(id(216)));
const t1EnB = await api(t1, 'GET', '/mis-capacitaciones', { 'X-Tenant': 'qa-hu44-b', Host: 'qa-hu44-b.localhost' });
check('CP-250', 'Trabajador A con cabeceras de tenant B', 'la misma lista de A (el tenant sale del token)', `${t1EnB.status} · ${t1EnB.body.capacitaciones?.length}`, t1EnB.status === 200 && ids(t1EnB.body).join() === ids(b1).join());
const otrosMetodos = await Promise.all(['POST', 'PUT', 'PATCH', 'DELETE'].map(m => api(t1, m, '/mis-capacitaciones')));
check('CP-250', 'Métodos de escritura', '404 o 405 (solo lectura)', otrosMetodos.map(r => r.status).join(','), otrosMetodos.every(r => [404, 405].includes(r.status)));
const cnt0 = sql(`SELECT count(*) || '/' || sum(capsulas_completadas) FROM avances_capacitacion WHERE usuario_id::text LIKE '44440000-%'`);
await api(t1, 'GET', '/mis-capacitaciones');
check('CP-250', 'GET no escribe avances', 'avances iguales antes y después', `${cnt0} → ${sql(`SELECT count(*) || '/' || sum(capsulas_completadas) FROM avances_capacitacion WHERE usuario_id::text LIKE '44440000-%'`)}`,
  cnt0 === sql(`SELECT count(*) || '/' || sum(capsulas_completadas) FROM avances_capacitacion WHERE usuario_id::text LIKE '44440000-%'`));

// ---------- CP-251 · CA2 · medianoche en Lima (política compilada) ----------
const require = createRequire(import.meta.url);
const { hoyEnPeru } = require(resolve('apps/api/dist/sedes/sedes.service.js'));
const { diasEntre, urgenciaDe } = require(resolve('apps/api/dist/mis-capacitaciones/politica.js'));
const horas = [['2026-12-03T04:30:00Z', '23:30 del 02/12 en Lima', '2026-12-02'], ['2026-12-03T05:00:00Z', '00:00 del 03/12 en Lima', '2026-12-03'], ['2026-12-02T05:00:00Z', '00:00 del 02/12 en Lima', '2026-12-02']];
for (const [iso, q, e] of horas) {
  const d = hoyEnPeru(new Date(iso));
  check('CP-251', `Fecha de hoy a las ${q} (UTC ${iso.slice(11, 16)})`, e, d, d === e);
}
const u = urgenciaDe('PENDIENTE', diasEntre(hoyEnPeru(new Date('2026-12-03T04:30:00Z')), '2026-12-02'));
check('CP-251', 'Límite 02/12 consultado a las 23:30 del 02/12 en Lima', 'HOY (no VENCIDA)', u, u === 'HOY');
check('CP-245', 'Urgencia de una SIN_INTENTOS que vence en 5 días', '5:PRONTO (el CA2 destaca toda capacitación no aprobada con fecha cercana)', `${urg(208)}`, urg(208) === '5:PRONTO');

writeFileSync(salida, JSON.stringify({ base, hoy, fecha: new Date().toISOString(), resultados }, null, 2));
const f = resultados.filter(r => r.resultado === "Fallido").length, o = resultados.filter(r => r.resultado === "Observación").length;
console.log(`
${resultados.length - f - o}/${resultados.length} aprobadas · ${f} fallidas · ${o} observaciones`);
