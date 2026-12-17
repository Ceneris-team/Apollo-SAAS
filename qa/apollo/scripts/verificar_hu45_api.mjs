// QA HU-45 (APO-207) · CA2: el servidor valida el avance del video. Contra la API real y la base apo207_hu45.
// Uso: node verificar_hu45_api.mjs <baseUrl> <salida.json>   (requiere preparar_hu45_fixture.sql y la API arriba)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
const [base = 'http://127.0.0.1:3145', salida = 'hu45-api.json'] = process.argv.slice(2);
const env = Object.fromEntries(readFileSync('.env.qa.ui', 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = env.QA_UI_PASSWORD;
const id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apo207_hu45', '-At', '-c', q], { encoding: 'utf8' }).trim();
async function login(usuario, sub = 'qa-hu45-a') {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, subdominio: sub }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body, raw) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), ...(body !== undefined || raw ? { 'Content-Type': 'application/json' } : {}) }, body: raw ?? (body === undefined ? undefined : JSON.stringify(body)) });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
}
const res = [];
function check(cp, nombre, esperado, obtenido, ok) {
  res.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const av = (c, cu, ca) => `/mis-capacitaciones/${id(cu)}/capsulas/${id(ca)}/avance`;
const filas = (u, ca) => Number(sql(`select count(*) from avances_capsula where usuario_id='${id(u)}' and capsula_id='${id(ca)}'`));
const t = {}; for (const [k, u] of Object.entries({ t1: 'hu45.t1', t2: 'hu45.t2', t3: 'hu45.t3', t4: 'hu45.t4', t5: 'hu45.t5' })) t[k] = await login(u);
const admin = await login('hu45.admin.a'); const tb = await login('hu45.tb', 'qa-hu45-b');

// CP-543 · un salto se rechaza con 422 y no guarda nada
let g = await api(t.t1, 'GET', av(0, 201, 501));
check('CP-543', 'GET avance inicial = inicio del tramo (10)', '200 · segundoMaximo 10 · registra true', `${g.status} · ${g.body.segundoMaximo} · ${g.body.registra}`, g.status === 200 && g.body.segundoMaximo === 10 && g.body.registra === true);
let p = await api(t.t1, 'POST', av(0, 201, 501), { segundo: 60 });
check('CP-543', 'Salto 10→60 s sin haber visto nada', '422 con lo validado (10)', `${p.status} · ${JSON.stringify(p.body)}`, p.status === 422 && p.body.segundoMaximo === 10);
const mx = sql(`select segundo_maximo from avances_capsula where usuario_id='${id(103)}' and capsula_id='${id(501)}'`);
check('CP-543', 'El rechazo no guarda avance', 'máximo sigue en 10 (inicio del tramo)', `máximo ${mx || '(sin fila)'}`, Number(mx || 10) === 10);
await new Promise(r => setTimeout(r, 9500)); // 10 s de video exigen tiempo real
p = await api(t.t1, 'POST', av(0, 201, 501), { segundo: 20 });
check('CP-543', 'Avance dentro de lo permitido (10→20)', '200 · segundoMaximo 20', `${p.status} · ${JSON.stringify(p.body)}`, p.status === 200 && p.body.segundoMaximo === 20);
p = await api(t.t1, 'POST', av(0, 201, 501), { segundo: 15 });
check('CP-543', 'Retroceder no baja el máximo', '200 · segundoMaximo 20', `${p.status} · ${JSON.stringify(p.body)}`, p.status === 200 && p.body.segundoMaximo === 20);

// CP-545 · el primer reporte de un video corto
p = await api(t.t2, 'POST', av(0, 202, 502), { segundo: 20 });
const g2 = await api(t.t2, 'GET', av(0, 202, 502));
check('CP-545', 'Video de 20 s marcado como visto con UNA sola llamada, sin ver nada', '422 (no pasó el tiempo del video)', `${p.status} · ${JSON.stringify(p.body)} · GET completada=${g2.body.completada}`, p.status === 422);

// CP-544 · ráfaga de reportes sin esperar (video de 600 s)
const t0 = Date.now(); let seg = 0, n = 0, rech = 0;
while (Date.now() - t0 < 20000) {
  const r = await api(t.t3, 'POST', av(0, 203, 503), { segundo: Math.min(600, seg + 2) }); n++;
  if (r.status === 200) seg = r.body.segundoMaximo; else { rech++; const u = await api(t.t3, 'POST', av(0, 203, 503), { segundo: seg + 0.5 }); n++; if (u.status === 200) seg = u.body.segundoMaximo; }
}
const dur = (Date.now() - t0) / 1000;
const fin = await api(t.t3, 'GET', av(0, 203, 503));
check('CP-544', 'Ráfaga de reportes durante 20 s (video de 600 s): lo reconocido no supera el tiempo real', `≤ ${(dur * 1.1 + 2).toFixed(1)} s y sin completar`, `${seg} s reconocidos tras ${n} llamadas (${rech} rechazadas) en ${dur.toFixed(1)} s · completada=${fin.body.completada}`, fin.body.completada !== true && seg <= dur * 1.1 + 2.5);

// CP-546 · finalizar exige avance validado
const rec = await api(t.t4, 'GET', `/mis-capacitaciones/${id(201)}/capsulas`);
const version = rec.body.versionRecorrido;
let f = await api(t.t4, 'POST', `/mis-capacitaciones/${id(201)}/finalizar`, { version, secciones: [id(501)], respuestas: {} });
check('CP-546', 'finalizar con el video en `secciones` pero sin avance validado', '409 «Aún faltan videos por ver completos.»', `${f.status} · ${f.body.message}`, f.status === 409 && /videos/.test(f.body.message));
// El mismo curso, con el atajo de la ráfaga, se completa
const rec5 = await api(t.t5, 'GET', `/mis-capacitaciones/${id(202)}/capsulas`);
let s5 = 0; for (let i = 0; i < 40 && s5 < 20; i++) { const r = await api(t.t5, 'POST', av(0, 202, 502), { segundo: Math.min(20, s5 + 2) }); if (r.status === 200) s5 = r.body.segundoMaximo; else break; }
f = await api(t.t5, 'POST', `/mis-capacitaciones/${id(202)}/finalizar`, { version: rec5.body.versionRecorrido, secciones: [id(502)], respuestas: {} });
check('CP-554', 'Curso cerrado y aprobado tras una ráfaga de ~1 s, sin ver el video', '409 (no se vio el video)', `${f.status} · ${JSON.stringify(f.body)}`, f.status === 409);

// CP-547 · valores inválidos
for (const [etq, cuerpo, raw, esp] of [
  ['sin cuerpo', undefined, '{}', 400], ['texto', { segundo: 'abc' }, null, 400], ['negativo', { segundo: -1 }, null, 400],
  ['mayor a 86 400', { segundo: 86401 }, null, 400], ['4 decimales', { segundo: 20.1234 }, null, 400], ['null', { segundo: null }, null, 400],
  ['antes del tramo (2 s)', { segundo: 2 }, null, 400], ['después del tramo (80 s)', { segundo: 80 }, null, 400], ['JSON roto', undefined, '{"segundo":', 400],
]) { const r = await api(t.t1, 'POST', av(0, 201, 501), cuerpo, raw); check('CP-547', `Valor inválido: ${etq}`, String(esp), `${r.status} · ${typeof r.body === 'object' ? r.body.message : r.body}`, r.status === esp); }
const sinSt = await api(t.t1, 'POST', av(0, 201, 501), { segundo: 'x' });
const roto = await api(t.t1, 'POST', av(0, 201, 501), undefined, '{"segundo":');
check('CP-547', 'JSON mal formado: el mensaje de error está en español', 'mensaje en español', JSON.stringify(roto.body.message), !/Unexpected|input|position/i.test(String(roto.body.message)));
check('CP-547', 'El mensaje de error está en español y sin stack', 'texto en español', JSON.stringify(sinSt.body.message), !/at |Error:|class-validator/.test(JSON.stringify(sinSt.body)));

// CP-548 · límite exacto y pausa larga (se simula el paso del tiempo en la base) y concurrencia
sql(`update avances_capsula set segundo_maximo=10, ultimo_reporte_en=now()-interval '10 minutes', completada_en=null where usuario_id='${id(103)}' and capsula_id='${id(501)}'`);
let l = await api(t.t1, 'POST', av(0, 201, 501), { segundo: 46 });
check('CP-548', 'Tras una pausa de 10 min solo se reconocen 30 s × 1,1 + 2 (35 s): 46 s se rechaza', '422', `${l.status}`, l.status === 422);
l = await api(t.t1, 'POST', av(0, 201, 501), { segundo: 45 });
check('CP-548', 'Límite exacto (10 + 35 = 45 s)', '200', `${l.status} · ${JSON.stringify(l.body)}`, l.status === 200);
sql(`update avances_capsula set segundo_maximo=10, ultimo_reporte_en=now()-interval '10 minutes' where usuario_id='${id(105)}' and capsula_id='${id(501)}'`);
sql(`insert into avances_capsula (id, empresa_id, usuario_id, capacitacion_id, capsula_id, segundo_maximo, ultimo_reporte_en, actualizado_en) values (gen_random_uuid(), '${id(1)}', '${id(105)}', '${id(201)}', '${id(501)}', 10, now()-interval '10 minutes', now()) on conflict do nothing`);
const dos = await Promise.all([api(t.t3, 'POST', av(0, 201, 501), { segundo: 40 }), api(t.t3, 'POST', av(0, 201, 501), { segundo: 44 })]);
const m = sql(`select segundo_maximo from avances_capsula where usuario_id='${id(105)}' and capsula_id='${id(501)}'`);
check('CP-548', 'Dos pestañas a la vez no suman permiso', 'máximo ≤ 45', `respuestas ${dos.map(x => x.status).join('/')} · máximo ${m || '(sin fila)'}`, Number(m || 10) <= 45);

// CP-549 · reintentar y reactivar reinician el avance
sql(`insert into avances_capsula (id, empresa_id, usuario_id, capacitacion_id, capsula_id, segundo_maximo, completada_en, actualizado_en) values (gen_random_uuid(), '${id(1)}', '${id(106)}', '${id(201)}', '${id(501)}', 70, now(), now()) on conflict do nothing`);
sql(`insert into avances_capacitacion (id, usuario_id, capacitacion_id, iniciado_en, completado_en, mejor_nota, intentos_usados, capsulas_completadas, actualizado_en) values (gen_random_uuid(), '${id(106)}', '${id(201)}', now(), now(), 10, 1, 1, now())`);
const t4 = await login('hu45.t4');
const ri = await api(t4, 'POST', `/mis-capacitaciones/${id(201)}/reintentar`);
check('CP-549', 'reintentar borra el avance de video', '200/201 · 0 filas', `${ri.status} · ${filas(106, 501)} filas`, ri.status < 300 && filas(106, 501) === 0);
sql(`insert into avances_capsula (id, empresa_id, usuario_id, capacitacion_id, capsula_id, segundo_maximo, completada_en, actualizado_en) values (gen_random_uuid(), '${id(1)}', '${id(106)}', '${id(201)}', '${id(501)}', 70, now(), now()) on conflict do nothing`);
const re = await api(admin, 'POST', `/capacitaciones/${id(201)}/intentos/${id(106)}/reactivar`);
check('CP-549', 'La reactivación del administrador borra el avance de video', '200/201 · 0 filas', `${re.status} · ${filas(106, 501)} filas`, re.status < 300 && filas(106, 501) === 0);

// CP-551 · cursos que no registran avance
let a = await api(t.t1, 'GET', av(0, 204, 504)); let b = await api(t.t1, 'POST', av(0, 204, 504), { segundo: 5 });
check('CP-551', 'Curso ya aprobado: GET completada y no registra; POST 403', 'registra false · 403', `${a.body.registra}/${a.body.completada} · ${b.status} ${b.body.message ?? ''}`, a.body.registra === false && b.status === 403);
a = await api(t.t1, 'GET', av(0, 205, 505)); b = await api(t.t1, 'POST', av(0, 205, 505), { segundo: 5 });
check('CP-551', 'Intentos agotados: no registra; POST 403', 'registra false · 403', `${a.body.registra} · ${b.status} ${b.body.message ?? ''}`, a.body.registra === false && b.status === 403);
// cápsula inexistente / no es de video
const x = await api(t.t1, 'POST', av(0, 201, 599), { segundo: 20 });
check('CP-551', 'Cápsula inexistente', '404', `${x.status}`, x.status === 404);

// CP-552 · sesión, rol y empresa
const s1 = await api(null, 'POST', av(0, 201, 501), { segundo: 20 }); const s2 = await api(null, 'GET', av(0, 201, 501));
check('CP-552', 'Sin sesión (POST y GET)', '401', `${s1.status}/${s2.status}`, s1.status === 401 && s2.status === 401);
const r1 = await api(admin, 'POST', av(0, 201, 501), { segundo: 20 }); const r2 = await api(admin, 'GET', av(0, 201, 501));
check('CP-552', 'Administrador de empresa (rol que no es TRABAJADOR)', '403', `${r1.status}/${r2.status}`, r1.status === 403 && r2.status === 403);
const o1 = await api(tb, 'POST', av(0, 201, 501), { segundo: 20 }); const o2 = await api(tb, 'GET', av(0, 201, 501));
check('CP-552', 'Trabajador de OTRA empresa sobre el curso de la empresa A', '404', `${o1.status}/${o2.status}`, o1.status === 404 && o2.status === 404);
const o3 = await api(t.t1, 'GET', av(0, 206, 506));
check('CP-552', 'Trabajador de A sobre el curso de la empresa B', '404', `${o3.status}`, o3.status === 404);
const ub = await api(t.t1, 'GET', '/mis-capacitaciones/no-es-uuid/capsulas/x/avance');
check('CP-552', 'Identificadores que no son UUID', '400', `${ub.status}`, ub.status === 400);

writeFileSync(salida, JSON.stringify(res, null, 1));
console.log(`\n${res.filter(r => r.resultado === 'Aprobado').length}/${res.length} aprobados`);
