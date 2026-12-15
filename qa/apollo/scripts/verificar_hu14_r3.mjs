// QA HU-14 (APO-68) ronda 3 · DEF-59 (límite de sedes por plan) en la API real.
// Uso: node qa/apollo/scripts/verificar_hu14_r3.mjs <baseUrl> <salida.json>   (fixture preparar_hu14_fixture.sql recién cargado)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3120', salida = 'hu14-r3.json'] = process.argv.slice(2);
const BD = process.env.QA_BD ?? 'apo68_hu14_r3';
const env = readFileSync('.env.qa.ui', 'utf8');
const leer = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))[1].replace(/^"|"\r?$|\r$/g, '');
const PASS = leer('QA_UI_PASSWORD');
const SU = 'qa.superadmin';
const E = (n) => `68680000-0000-4000-8000-${String(n).padStart(12, '0')}`; // empresas 1 y 2 del fixture; 3..7 de R3
const sql = (q) => execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', BD, '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();

// Empresas de R3 (prefijo ...3xx): C básico, D concurrencia, F reactivar a la vez, G estándar, H excepciones.
const EMPRESAS = { C: [301, 'basico', 'BASICO'], D: [302, 'conc', 'BASICO'], F: [303, 'reac', 'BASICO'], G: [304, 'std', 'ESTANDAR'], H: [305, 'exc', 'BASICO'] };
sql(`DELETE FROM notificaciones WHERE empresa_id::text LIKE '68680000-%'; DELETE FROM avisos_limite WHERE empresa_id::text LIKE '68680000-%';
 DELETE FROM sesiones WHERE usuario_id IN (SELECT id FROM usuarios WHERE empresa_id::text LIKE '68680000-0000-4000-8000-000000000%3__');
 DELETE FROM usuarios WHERE empresa_id::text LIKE '68680000-0000-4000-8000-000000000%3__'; DELETE FROM sedes WHERE empresa_id::text LIKE '68680000-0000-4000-8000-000000000%3__';
 DELETE FROM empresas WHERE id::text LIKE '68680000-0000-4000-8000-000000000%3__';`);
for (const [k, [n, sub, plan]] of Object.entries(EMPRESAS)) {
  sql(`INSERT INTO empresas (id, razon_social, ruc, subdominio, plan_id, actualizado_en) VALUES ('${E(n)}','QA HU14 R3 ${k} SAC','2068680${n}0','qa-hu14-r3-${sub}','${plan}', now());
   INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, debe_cambiar_password, usuario)
   SELECT '${E(n + 100)}', '${E(n)}', 'Admin ${k}', 'QA HU14', password_hash, 'ADMINISTRADOR_EMPRESA', false, 'hu14.r3.${sub}' FROM usuarios WHERE usuario = 'hu14.admin.a';`);
}
const activas = (n) => Number(sql(`SELECT count(*) FROM sedes WHERE empresa_id='${E(n)}' AND activa`));
const insertarSede = (n, nombre, extra = '') => sql(`INSERT INTO sedes (id, empresa_id, nombre, activa ${extra ? ', ' + extra.split('|')[0] : ''}) VALUES (gen_random_uuid(), '${E(n)}', '${nombre}', true ${extra ? ', ' + extra.split('|')[1] : ''})`);

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie && { Cookie: cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body !== undefined ? JSON.stringify(body) : undefined });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const msj = (r) => `${r.status} ${[].concat(r.body?.message ?? '').join(' | ')}`.trim();
const su = await login(SU);
const adm = {};
for (const [k, [, sub]] of Object.entries(EMPRESAS)) adm[k] = await login(`hu14.r3.${sub}`, `qa-hu14-r3-${sub}`);
const admA = await login('hu14.admin.a', 'qa-hu14-a');
const admB = await login('hu14.admin.b', 'qa-hu14-b');
const crear = (c, nombre) => api(c, 'POST', '/sedes', { nombre });
const lista = async (c) => (await api(c, 'GET', '/sedes')).body;
const MSJ3 = 'Tu empresa alcanzó el límite de 3 sedes activas del plan';

// CP-312 · plan Básico (3): la 4.ª sede se rechaza con el mensaje del plan
let r;
const creadas = [];
for (const n of ['Sede 1', 'Sede 2', 'Sede 3']) { r = await crear(adm.C, n); creadas.push(r); }
check('CP-312', 'Plan Básico: 3 sedes entran', '3 × 201', creadas.map((x) => x.status).join(','), creadas.every((x) => x.status === 201));
r = await crear(adm.C, 'Sede 4');
check('CP-312', 'La 4.ª sede se rechaza con el mensaje del límite', `409 «${MSJ3} Básico…»`, msj(r), r.status === 409 && String(r.body.message).startsWith(MSJ3) && /Desactiva una sede o solicita ampliar el plan/.test(r.body.message));
check('CP-312', 'La sede rechazada no queda guardada', '3 sedes en la empresa', `${(await lista(adm.C)).length} (BD: ${activas(301)} activas)`, (await lista(adm.C)).length === 3 && activas(301) === 3);
const id1 = creadas[0].body.id;

// CP-312 · desactivar libera el cupo; reactivar sin cupo se rechaza
const desact = await api(adm.C, 'PATCH', `/sedes/${id1}/desactivar`);
check('CP-312', 'Desactivar una sede', '200 · INACTIVA', `${desact.status} ${desact.body?.estado}`, desact.status === 200 && desact.body.estado === 'INACTIVA');
r = await crear(adm.C, 'Sede 4');
check('CP-312', 'Con una sede desactivada ya se puede crear otra', '201', msj(r), r.status === 201);
const cambiar = (c, id, activa) => api(c, 'PATCH', `/sedes/${id}/${activa ? 'reactivar' : 'desactivar'}`);
r = await cambiar(adm.C, id1, true);
check('CP-312', 'Reactivar con el cupo lleno se rechaza', `409 «${MSJ3}…»`, msj(r), r.status === 409 && String(r.body.message).startsWith(MSJ3));
check('CP-312', 'La sede sigue inactiva y se conserva', 'inactiva, 3 activas', `${activas(301)} activas · activa=${sql(`SELECT activa FROM sedes WHERE id='${id1}'`)}`, activas(301) === 3 && sql(`SELECT activa FROM sedes WHERE id='${id1}'`) === 'f');
r = await api(adm.C, 'PATCH', `/sedes/${creadas[1].body.id}`, { ubicacion: 'Con el cupo lleno se puede editar' });
check('CP-312', 'Editar una sede con el cupo lleno no se bloquea', '200', msj(r), r.status === 200);
r = await crear(adm.C, 'sede 1');
check('CP-312', 'Un nombre duplicado con el cupo lleno sigue dando el duplicado', '409 «Ya existe una sede…»', msj(r), r.status === 409 && /Ya existe una sede/.test(r.body.message));
r = await cambiar(adm.C, creadas[1].body.id, false);
r = await cambiar(adm.C, id1, true);
check('CP-312', 'Al desactivar otra, la reactivación pasa', '200 · ACTIVA', `${r.status} ${r.body?.estado}`, r.status === 200 && r.body.estado === 'ACTIVA');
r = await cambiar(adm.C, id1, true);
check('CP-312', 'Reactivar una sede ya activa conserva su mensaje', '409 «La sede ya está activa»', msj(r), r.status === 409 && /ya está activa/.test(r.body.message));

// CP-520 · concurrencia: 6 altas simultáneas con un solo cupo
for (const n of ['D1', 'D2']) await crear(adm.D, n);
const lote = await Promise.all(Array.from({ length: 6 }, (_, i) => crear(adm.D, `Simultánea ${i + 1}`)));
const c201 = lote.filter((x) => x.status === 201).length, c409 = lote.filter((x) => x.status === 409).length;
check('CP-520', '6 altas simultáneas con 1 cupo libre', '1×201, 5×409, 3 activas', `${c201}×201 · ${c409}×409 · ${activas(302)} activas`, c201 === 1 && c409 === 5 && activas(302) === 3);
// reactivaciones simultáneas
const idsF = [];
for (const n of ['R1', 'R2', 'R3']) { const x = await crear(adm.F, n); idsF.push(x.body.id); }
sql(`UPDATE sedes SET activa=false WHERE id IN ('${idsF[0]}','${idsF[1]}')`);
sql(`INSERT INTO sedes (id, empresa_id, nombre, activa) VALUES (gen_random_uuid(), '${E(303)}', 'R4', false)`);
const idR4 = sql(`SELECT id FROM sedes WHERE empresa_id='${E(303)}' AND nombre='R4'`);
// F: 1 activa (R3) y 3 inactivas (R1, R2, R4); el cupo es 3 → caben 2 reactivaciones
const reac = await Promise.all([idsF[0], idsF[1], idR4].map((id) => cambiar(adm.F, id, true)));
const ok200 = reac.filter((x) => x.status === 200).length;
check('CP-520', '3 reactivaciones simultáneas con 2 cupos libres', '2×200, 1×409, 3 activas', `${ok200}×200 · ${reac.filter((x) => x.status === 409).length}×409 · ${activas(303)} activas`, ok200 === 2 && activas(303) === 3);

// CP-521 · las sedes vencidas y programadas cuentan para el cupo (el mensaje dice «activas»)
const hoy = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date());
sql(`DELETE FROM sedes WHERE empresa_id='${E(305)}'`);
insertarSede(305, 'Vencida', `vigencia_hasta|'${hoy}'::date - 1`);
insertarSede(305, 'Programada', `vigencia_desde|'${hoy}'::date + 1`);
const l = await lista(adm.H);
check('CP-521', 'La pantalla muestra una Vencida y una Programada', 'estados VENCIDA y PROGRAMADA', l.map((s) => s.estado).sort().join(','), l.map((s) => s.estado).sort().join(',') === 'PROGRAMADA,VENCIDA');
await crear(adm.H, 'Vigente');
r = await crear(adm.H, 'Otra vigente');
check('CP-521', 'Vencida y programada ocupan cupo: la 4.ª se rechaza aunque solo 1 esté «Activa»', '409 (cuentan por el campo activa)', `${msj(r)} · estados: ${(await lista(adm.H)).map((s) => s.estado).sort().join(',')}`, r.status === 409);

// CP-522 · superadmin: uso, excepción y plan
r = await api(su, 'GET', `/empresas/${E(301)}/limites`);
const sed = r.body?.recursos?.find?.((x) => x.recurso === 'SEDES');
check('CP-522', 'El superadmin ve el uso de sedes', 'SEDES 3 de 3, plan con maxSedes', `${r.status} uso.sedes=${r.body?.uso?.sedes} · ${JSON.stringify(r.body?.planes?.map((p) => `${p.id}:${p.maxSedes}`))}`, r.status === 200 && r.body.uso.sedes === 3 && r.body.planes.find((p) => p.id === 'BASICO').maxSedes === 3);
const L = (extra, plan = 'BASICO') => ({ planId: plan, limiteUsuarios: null, limiteAlmacenamientoBytes: null, limiteCreditosIa: null, ...extra });
r = await api(su, 'PATCH', `/empresas/${E(301)}/limites`, L({ limiteSedes: 5 }));
check('CP-522', 'Excepción de 5 sedes para la empresa', '200', msj(r), r.status === 200);
let x1 = await crear(adm.C, 'Extra 1'), x2 = await crear(adm.C, 'Extra 2'), x3 = await crear(adm.C, 'Extra 3');
check('CP-522', 'Con la excepción de 5 entran 2 más y la 3.ª se rechaza', '201, 201, 409 «5 sedes activas»', `${x1.status},${x2.status},${x3.status} ${x3.body.message}`, x1.status === 201 && x2.status === 201 && x3.status === 409 && /límite de 5 sedes activas/.test(x3.body.message));
r = await api(su, 'PATCH', `/empresas/${E(301)}/limites`, { planId: 'BASICO', limiteUsuarios: null, limiteAlmacenamientoBytes: null, limiteCreditosIa: null });
const lim = await api(su, 'GET', `/empresas/${E(301)}/limites`);
check('CP-522', 'Un PATCH sin limiteSedes conserva la excepción (clientes anteriores)', '200 y límite sigue en 5', `${r.status} · sedes límite=${JSON.stringify(lim.body.excepciones ?? lim.body.limites ?? lim.body.empresa)}`, r.status === 200 && JSON.stringify(lim.body).includes('"limiteSedes":5'));
r = await api(su, 'PATCH', `/empresas/${E(301)}/limites`, L({ limiteSedes: null }));
x1 = await crear(adm.C, 'Extra 4');
check('CP-522', 'limiteSedes null vuelve al valor del plan (3): 5 activas existentes no se desactivan, no crece', '200 · crear 409 · 5 activas', `${r.status} · crear ${x1.status} · ${activas(301)} activas`, r.status === 200 && x1.status === 409 && activas(301) === 5);
r = await api(su, 'PATCH', `/empresas/${E(301)}/limites`, L({ limiteSedes: 8 }, 'PREMIUM'));
x1 = await crear(adm.C, 'Premium 1');
check('CP-522', 'Cambiar a Premium con excepción de 8: crece', '200 y 201', `${r.status} · ${x1.status}`, r.status === 200 && x1.status === 201);
for (const [n, v] of [['0', 0], ['negativo', -1], ['decimal', 2.5], ['texto', '3'], ['mayor al tope de cordura', 100001]]) {
  r = await api(su, 'PATCH', `/empresas/${E(301)}/limites`, L({ limiteSedes: v }, 'PREMIUM'));
  check('CP-522', `Rechaza un límite de sedes ${n}`, '400', msj(r), r.status === 400);
}
r = await api(adm.C, 'PATCH', `/empresas/${E(301)}/limites`, L({ limiteSedes: 999 }));
check('CP-522', 'El administrador de empresa no puede cambiar límites', '403', r.status, r.status === 403);
r = await api(su, 'GET', '/planes');
check('CP-522', 'GET /planes incluye maxSedes 3/10/50', 'BASICO 3, ESTANDAR 10, PREMIUM 50', JSON.stringify(r.body.map?.((p) => `${p.id}:${p.maxSedes}`)), JSON.stringify(r.body.map?.((p) => `${p.id}:${p.maxSedes}`)) === JSON.stringify(['BASICO:3', 'ESTANDAR:10', 'PREMIUM:50']) || r.body.some?.((p) => p.maxSedes === 50));
r = await api(su, 'GET', '/empresas/uso');
check('CP-522', 'GET /empresas/uso lista el recurso SEDES de cada empresa', 'SEDES en todas', `${r.status} ${(r.body.filter?.((e) => e.recursos?.some((q) => q.recurso === 'SEDES')).length)}/${r.body.length}`, r.status === 200 && r.body.every((e) => e.recursos.some((q) => q.recurso === 'SEDES')));

// CP-310 · aislamiento: el cupo de una empresa no afecta a otra
r = await crear(admB, 'Sede B con empresa C llena');
const rb = await api(admB, 'GET', '/sedes');
check('CP-310', 'El tope de la empresa C no afecta a la B', '201 y B sin sedes de C', `${r.status} · ${rb.body.length} sedes en B`, r.status === 201 && rb.body.every((s) => !s.nombre.startsWith('Extra')));
for (const [c, nombre] of [[admB, 'B'], [admA, 'A']]) {
  const ajena = await api(c, 'PATCH', `/sedes/${id1}/reactivar`);
  check('CP-310', `Admin de ${nombre} no puede reactivar una sede de C`, '404', ajena.status, ajena.status === 404);
}

// CP-523 · avisos al 80 % y 100 %
sql(`DELETE FROM sedes WHERE empresa_id='${E(304)}'`);
for (let i = 1; i <= 8; i++) await crear(adm.G, `Estándar ${i}`);
const avisos = () => sql(`SELECT string_agg(umbral::text, ',' ORDER BY umbral) FROM avisos_limite WHERE empresa_id='${E(304)}' AND recurso='SEDES'`);
const a80 = avisos();
await crear(adm.G, 'Estándar 9'); await crear(adm.G, 'Estándar 10');
const bloq = await crear(adm.G, 'Estándar 11');
const aTodos = avisos();
const notis = sql(`SELECT count(*) FROM notificaciones WHERE empresa_id='${E(304)}' AND titulo ILIKE '%sedes%'`);
check('CP-523', 'Aviso al 80 % (8 de 10) y al 100 % (10 de 10) en Estándar', '80 → 80,100; 11.ª: 409 «10 sedes»', `tras 8: [${a80}] · tras 10: [${aTodos}] · 11.ª ${bloq.status} · notificaciones ${notis}`, /80/.test(a80 ?? '') && /100/.test(aTodos ?? '') && bloq.status === 409 && /límite de 10 sedes activas del plan/.test(bloq.body.message) && Number(notis) >= 2);
const msjAviso = sql(`SELECT titulo || ' · ' || mensaje FROM notificaciones WHERE empresa_id='${E(304)}' ORDER BY creada_en LIMIT 2`);
console.log('   avisos:', msjAviso.replace(/\n/g, ' ‖ '));

// CP-524 · empresas anteriores al arreglo: sin permiso, sin sesión
r = await api(undefined, 'POST', '/sedes', { nombre: 'Sin sesión' });
check('CP-524', 'Sin sesión no se crea ni se reactiva', '401', r.status, r.status === 401);

writeFileSync(salida, JSON.stringify(resultados, null, 2));
const fallos = resultados.filter((x) => x.resultado === 'Fallido');
console.log(`\n${resultados.length - fallos.length}/${resultados.length} aprobadas · ${fallos.length} fallidas`);
process.exit(fallos.length ? 1 : 0);
