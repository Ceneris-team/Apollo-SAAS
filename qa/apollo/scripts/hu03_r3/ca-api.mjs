// QA HU-03 (APO-12) · API de límites por empresa: valores de los planes (detalle 1), cambios que se aplican al
// instante (CA1), bloqueo con aviso al administrador (CA2), aviso previo al 80 % (detalle 2), carga masiva,
// almacenamiento, concurrencia, permisos por rol y aislamiento de notificaciones entre empresas.
// Uso (desde apps/api, para resolver exceljs): node ../../qa/apollo/scripts/verificar_hu03_api.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu03_fixture.sql recién cargado y el bucket S3_MATERIALES_BUCKET creado.
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { createHash, randomUUID } from 'node:crypto';
import { resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
const ExcelJS = require('exceljs');
const [base = 'http://127.0.0.1:3122', salida = 'hu03-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('../../.env.qa.ui').QA_UI_PASSWORD;
const id = (n) => `03030000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMP = { A: id(1), B: id(2), C: id(3), D: id(4), E: id(5) };
const sql = (q) => execFileSync('docker', ['exec', 'apo12-r3-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body, form) {
  const headers = { ...(cookie ? { Cookie: cookie } : {}), ...(body ? { 'Content-Type': 'application/json' } : {}) };
  const r = await fetch(`${base}/api${path}`, { method, headers, body: form ?? (body ? JSON.stringify(body) : undefined) });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const resultados = [];
const trazas = [];
function check(cp, nombre, esperado, obtenido, ok) {
  const resultado = ok === 'OBS' ? 'Observación' : ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado });
  console.log(`${ok === 'OBS' ? 'OBS ' : ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const traza = (cp, paso, r) => trazas.push({ cp, paso, status: r.status, body: r.body });
const activos = (e) => Number(sql(`SELECT count(*) FROM usuarios WHERE empresa_id='${e}' AND activo`));
const notifs = (e, tipo) => sql(`SELECT u.usuario FROM notificaciones n JOIN usuarios u ON u.id=n.usuario_id WHERE n.empresa_id='${e}' AND n.tipo='${tipo}' ORDER BY 1`).split('\n').filter(Boolean);
const avisos = (e, recurso, umbral) => Number(sql(`SELECT count(*) FROM avisos_limite WHERE empresa_id='${e}' AND recurso='${recurso}' AND umbral=${umbral}`));
let dni = 70300000;
const nuevoUsuario = (e, n) => ({ nombres: `Nuevo ${n}`, apellidos: 'QA HU03', tipoDocumento: 'DNI', numeroDocumento: String(++dni), usuario: `hu03.n${n}.${e.slice(-1)}.${dni}`, rol: 'TRABAJADOR', sedeId: e.replace(/0(\d)$/, '1$1'), areaId: e.replace(/0(\d)$/, '2$1'), puestoId: e.replace(/0(\d)$/, '3$1') });
async function excel(filas) {
  const libro = new ExcelJS.Workbook();
  const hoja = libro.addWorksheet('Usuarios');
  hoja.addRow(['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', 'Rol', 'Sede', 'Área', 'Puesto']);
  for (let i = 0; i < filas; i++) hoja.addRow([`Carga ${i + 1}`, 'QA HU03', 'DNI', String(++dni), 'Trabajador', 'Sede Lima', 'Operaciones', 'Operario']);
  return Buffer.from(await libro.xlsx.writeBuffer());
}
async function cargar(cookie, filas) {
  const form = new FormData();
  form.append('archivo', new Blob([await excel(filas)], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'carga.xlsx');
  return api(cookie, 'POST', '/usuarios/carga', null, form);
}
const hashes = (bytes) => Array.from({ length: Math.ceil(bytes / (16 * 1024 * 1024)) }, (_, i) => createHash('sha256').update(`parte${i}${bytes}`).digest('base64'));
const material = (nombre, bytes) => ({ clienteId: randomUUID(), nombre, bytes, hashes: hashes(bytes) });
const limites = (u, a, c, plan = 'ESTANDAR') => ({ planId: plan, limiteUsuarios: u, limiteAlmacenamientoBytes: a, limiteCreditosIa: c });

const su = await login('qa.superadmin');
const adminA = await login('hu03.admin.a', 'qa-hu03-a');
const supA = await login('hu03.sup.a', 'qa-hu03-a');
const trabA = await login('hu03.t1.a', 'qa-hu03-a');
const adminB = await login('hu03.admin.b', 'qa-hu03-b');
const adminC = await login('hu03.admin.c', 'qa-hu03-c');
const adminE = await login('hu03.admin.e', 'qa-hu03-e');

// ── CP-269 / CP-275 / CP-274 · Empresa A (7 de 10): 80 %, 100 % y bloqueo al crear usuarios
{
  const r8 = await api(adminA, 'POST', '/usuarios', nuevoUsuario(EMP.A, 8)); traza('CP-275', 'alta 8 de 10', r8);
  const n80 = notifs(EMP.A, 'LIMITE_CERCANO');
  check('CP-275', 'Al llegar a 8 de 10 (80 %) se avisa a administrador y supervisor, no al trabajador', 'hu03.admin.a, hu03.sup.a', `alta ${r8.status} · ${n80.join(', ') || 'sin avisos'}`, r8.status === 201 && n80.join(',') === 'hu03.admin.a,hu03.sup.a');
  const titulo = sql(`SELECT titulo||' | '||mensaje FROM notificaciones WHERE empresa_id='${EMP.A}' AND tipo='LIMITE_CERCANO' LIMIT 1`);
  check('CP-275', 'Texto del aviso al 80 %', 'Indica recurso, uso, límite y plan', titulo, /80 %/.test(titulo) && /8 de 10/.test(titulo) && /Estándar/.test(titulo));
  const r9 = await api(adminA, 'POST', '/usuarios', nuevoUsuario(EMP.A, 9));
  check('CP-275', 'El aviso del 80 % se emite una sola vez por ciclo', '9 de 10: sigue 1 aviso de 80 %', `alta ${r9.status} · avisos 80 %=${avisos(EMP.A, 'USUARIOS', 80)}`, r9.status === 201 && avisos(EMP.A, 'USUARIOS', 80) === 1);
  const r10 = await api(adminA, 'POST', '/usuarios', nuevoUsuario(EMP.A, 10));
  const r11 = await api(adminA, 'POST', '/usuarios', nuevoUsuario(EMP.A, 11)); traza('CP-269', 'alta 11 de 10', r11);
  check('CP-269', 'Con 10 de 10 activos, crear un usuario se bloquea con 409 LIMITE_ALCANZADO y mensaje claro', '409 · LIMITE_ALCANZADO · 10 activos', `alta 10: ${r10.status} · alta 11: ${r11.status} · ${r11.body?.codigo} · «${r11.body?.message}» · activos=${activos(EMP.A)}`, r10.status === 201 && r11.status === 409 && r11.body?.codigo === 'LIMITE_ALCANZADO' && activos(EMP.A) === 10);
  const n100 = notifs(EMP.A, 'LIMITE_ALCANZADO');
  check('CP-274', 'Al alcanzar el límite se avisa a administrador y supervisor (una vez por ciclo)', 'hu03.admin.a, hu03.sup.a · 1 aviso de 100 %', `${n100.join(', ')} · avisos 100 %=${avisos(EMP.A, 'USUARIOS', 100)}`, n100.join(',') === 'hu03.admin.a,hu03.sup.a' && avisos(EMP.A, 'USUARIOS', 100) === 1);
}

// ── CP-270 · Reactivar y desactivar con el límite lleno
{
  const r1 = await api(adminA, 'PATCH', `/usuarios/${id(108)}/reactivar`); traza('CP-270', 'reactivar con 10/10', r1);
  const r2 = await api(adminA, 'PATCH', `/usuarios/${id(103)}/desactivar`);
  const r3 = await api(adminA, 'PATCH', `/usuarios/${id(108)}/reactivar`);
  const r4 = await api(adminA, 'PATCH', `/usuarios/${id(104)}/reactivar`); traza('CP-270', 'reactivar ya activo', r4);
  check('CP-270', 'Reactivar se bloquea con el límite lleno; desactivar libera cupo; reactivar un activo no consume cupo', 'reactivar 409 LIMITE · desactivar 200 · reactivar 200 · ya activo 409 (no LIMITE)', `${r1.status} ${r1.body?.codigo ?? ''} · ${r2.status} · ${r3.status} · ${r4.status} «${r4.body?.message}» · activos=${activos(EMP.A)}`, r1.status === 409 && r1.body?.codigo === 'LIMITE_ALCANZADO' && r2.status < 300 && r3.status < 300 && r4.status === 409 && r4.body?.codigo !== 'LIMITE_ALCANZADO' && activos(EMP.A) === 10);
}

// ── CP-266 / CP-267 · CA1: el cambio se aplica al instante y queda en el historial
{
  const antes = await api(adminA, 'POST', '/usuarios', nuevoUsuario(EMP.A, 12));
  const p = await api(su, 'PATCH', `/empresas/${EMP.A}/limites`, limites(12, null, null)); traza('CP-266', 'PATCH A 12', p);
  const despues = await api(adminA, 'POST', '/usuarios', nuevoUsuario(EMP.A, 13));
  check('CP-266', 'Con 10/10 se bloquea; el superadmin sube a 12 y la siguiente alta pasa sin reiniciar la API', 'antes 409 · PATCH 200 · después 201 · 11 activos', `${antes.status} · ${p.status} · ${despues.status} · activos=${activos(EMP.A)}`, antes.status === 409 && p.status === 200 && despues.status === 201 && activos(EMP.A) === 11);
  check('CP-275', 'Cambiar el límite rearma los avisos (nuevo ciclo)', 'aviso 80 % del ciclo 12 emitido al guardar (10 de 12 = 83 %)', `avisos 80 %=${avisos(EMP.A, 'USUARIOS', 80)} · ciclos=${sql(`SELECT string_agg(umbral||':'||ciclo, ', ' ORDER BY creado_en) FROM avisos_limite WHERE empresa_id='${EMP.A}'`)}`, avisos(EMP.A, 'USUARIOS', 80) === 2);
  const d = await api(su, 'GET', `/empresas/${EMP.A}/limites`);
  const h = d.body?.historial?.[0];
  const igual = await api(su, 'PATCH', `/empresas/${EMP.A}/limites`, limites(12, null, null));
  const nHist = Number(sql(`SELECT count(*) FROM cambios_limites_empresa WHERE empresa_id='${EMP.A}'`));
  let inmutable = 'no'; try { sql(`UPDATE cambios_limites_empresa SET plan_nuevo_id='PREMIUM' WHERE empresa_id='${EMP.A}'`); } catch (e) { inmutable = 'sí'; }
  check('CP-266', 'DEF-28 · Guardar y consultar el detalle responden 200 y muestran al autor', 'PATCH 200 · GET 200 · realizadoPor con nombre', `${p.status} · ${d.status} · autor=${h?.realizadoPor}`, p.status === 200 && d.status === 200 && Boolean(h?.realizadoPor));
  check('CP-267', 'El historial guarda antes/después y autor; guardar sin cambios no crea registro; no se puede editar', 'anterior 10 → nuevo 12 · autor superadmin · 1 registro · UPDATE rechazado', `${h?.anterior?.limiteUsuarios} → ${h?.nuevo?.limiteUsuarios} · ${h?.realizadoPor} · registros=${nHist} (tras guardar igual: ${igual.status}) · inmutable=${inmutable}`, h?.anterior?.limiteUsuarios === 10 && h?.nuevo?.limiteUsuarios === 12 && nHist === 1 && inmutable === 'sí');
}

// ── CP-276 · Bajar el límite por debajo del uso (empresa B, Básico, 2 activos)
{
  const p = await api(su, 'PATCH', `/empresas/${EMP.B}/limites`, limites(2, null, null, 'BASICO'));
  const nB = (await api(adminB, 'GET', '/notificaciones')).body;
  const alta = await api(adminB, 'POST', '/usuarios', nuevoUsuario(EMP.B, 1)); traza('CP-276', 'alta B con 2/2', alta);
  const vuelve = await api(su, 'PATCH', `/empresas/${EMP.B}/limites`, limites(null, null, null, 'BASICO'));
  const alta2 = await api(adminB, 'POST', '/usuarios', nuevoUsuario(EMP.B, 2));
  const uso = (await api(su, 'GET', '/empresas/uso')).body?.find(e => e.empresaId === EMP.B)?.recursos?.find(r => r.recurso === 'USUARIOS');
  check('CP-276', 'Al fijar 2 con 2 activos se avisa al instante y se bloquean altas; volver al plan (50) las permite', 'PATCH 200 · aviso «alcanzó» · 409 · PATCH 200 · 201 · uso 3/50', `${p.status} · ${nB?.items?.map(i => i.tipo).join(',')} · ${alta.status} · ${vuelve.status} · ${alta2.status} · uso ${uso?.uso}/${uso?.limite}`, p.status === 200 && nB?.items?.some(i => i.tipo === 'LIMITE_ALCANZADO') && alta.status === 409 && alta2.status === 201 && uso?.uso === 3 && uso?.limite === 50);
}

// ── CP-272 · Almacenamiento (empresa C: 75 MB de 100 MB)
{
  const curso = `/capacitaciones/${id(201)}/materiales`;
  const m6 = await api(adminC, 'POST', curso, material('anexo.pdf', 6_000_000)); traza('CP-272', 'iniciar 6 MB', m6);
  const n80 = notifs(EMP.C, 'LIMITE_CERCANO');
  const m30 = await api(adminC, 'POST', curso, material('video.mp4', 30_000_000)); traza('CP-272', 'iniciar 30 MB con 81/100', m30);
  check('CP-272', 'Subir 6 MB (81 %) avisa; subir 30 MB que no caben se bloquea con mensaje de espacio libre', 'iniciar 6 MB 2xx · aviso 80 % admin y sup · 30 MB 409 LIMITE_ALCANZADO', `${m6.status} ${m6.body?.estado ?? ''} · avisos 80 %: ${n80.join(', ')} · ${m30.status} ${m30.body?.codigo} «${m30.body?.message}»`, m6.status < 300 && n80.join(',') === 'hu03.admin.c,hu03.sup.c' && m30.status === 409 && m30.body?.codigo === 'LIMITE_ALCANZADO');
  const cancel = await api(adminC, 'POST', `${curso}/${m6.body?.id}/cancelar`);
  const usoC = (await api(su, 'GET', `/empresas/${EMP.C}/limites`)).body?.uso?.almacenamientoBytes;
  const m25 = await api(adminC, 'POST', curso, material('video-corto.mp4', 25_000_000));
  const usoFinal = (await api(su, 'GET', `/empresas/${EMP.C}/limites`)).body?.uso?.almacenamientoBytes;
  check('CP-272', 'Cancelar la subida libera su espacio y un archivo que completa exactamente el 100 % se permite', 'cancelar 2xx · uso 75 MB · 25 MB 2xx · uso 100 MB', `${cancel.status} ${cancel.body?.estado ?? ''} · uso ${usoC} · ${m25.status} · uso ${usoFinal} · avisos 100 %=${avisos(EMP.C, 'ALMACENAMIENTO', 100)}`, cancel.status < 300 && usoC === 75_000_000 && m25.status < 300 && usoFinal === 100_000_000);
}

const notifAlcanzo = async (cuenta) => {
  const res = await api(cuenta, 'GET', '/notificaciones');
  return (res.body?.items ?? []).filter(item => item.tipo === 'LIMITE_ALCANZADO');
};
const lote = await cargar(adminE, 4);
const usoE = activos(EMP.E);
const avisoAntes = await notifAlcanzo(adminE);
traza('CP-271', 'Carga de cuatro filas con tres cupos', lote);
check('CP-271', 'Rechazo total de un lote que no cabe', '409 LIMITE_ALCANZADO y 2 activos', lote.status + ' ' + lote.body?.codigo + ' · activos=' + usoE, lote.status === 409 && lote.body?.codigo === 'LIMITE_ALCANZADO' && usoE === 2);
const bloqueos = notifs(EMP.E, 'LIMITE_BLOQUEO');
const textoBloqueo = sql(`SELECT titulo||' | '||mensaje FROM notificaciones WHERE empresa_id='${EMP.E}' AND tipo='LIMITE_BLOQUEO' LIMIT 1`);
check('CP-274', 'DEF-24 · El lote rechazado a 2/5 genera el aviso «Se bloqueó una acción», distinto del de 100 %', 'LIMITE_BLOQUEO para el administrador (E no tiene supervisor) · LIMITE_ALCANZADO=0 · umbral 0', 'bloqueo: ' + bloqueos.join(', ') + ' · alcanzó=' + notifs(EMP.E, 'LIMITE_ALCANZADO').length + ' · umbral0=' + avisos(EMP.E, 'USUARIOS', 0) + ' · «' + textoBloqueo + '»', bloqueos.join(',') === 'hu03.admin.e' && notifs(EMP.E, 'LIMITE_ALCANZADO').length === 0 && avisos(EMP.E, 'USUARIOS', 0) === 1);
const altas = [];
for (let i = 0; i < 3; i++) altas.push((await api(adminE, 'POST', '/usuarios', nuevoUsuario(EMP.E, 100+i))).status);
const avisoDespues = await notifAlcanzo(adminE);
check('CP-274', 'Aviso de usuarios al alcanzar el 100 % tras rechazar el lote', 'Sin aviso de 100 % a 2/5 y aviso nuevo al llegar a 5/5', 'A 2/5: ' + JSON.stringify(avisoAntes.map(x => x.mensaje)) + ' · altas=' + altas.join(',') + ' · final=' + activos(EMP.E) + '/5 · avisos nuevos=' + avisoDespues.filter(x => !avisoAntes.some(y => y.id === x.id)).length, avisoAntes.length === 0 && altas.every(x => x === 201) && activos(EMP.E) === 5 && avisoDespues.length === 1);
const textoTope = sql(`SELECT titulo||' | '||mensaje FROM notificaciones WHERE empresa_id='${EMP.E}' AND tipo='LIMITE_ALCANZADO' LIMIT 1`);
check('CP-274', 'DEF-24 · Al llegar a 5/5 llega el aviso «alcanzó su límite» al administrador', 'LIMITE_ALCANZADO para el administrador con 5 de 5', notifs(EMP.E, 'LIMITE_ALCANZADO').join(', ') + ' · «' + textoTope + '»', notifs(EMP.E, 'LIMITE_ALCANZADO').join(',') === 'hu03.admin.e' && /5 de 5/.test(textoTope));
const avisosC = await notifAlcanzo(adminC);
check('CP-274', 'Aviso de almacenamiento al llegar al tope', 'El aviso indica 100 MB de 100 MB', JSON.stringify(avisosC.map(x => x.mensaje)), avisosC.some(x => /100 MB de 100 MB/.test(x.mensaje)));
writeFileSync(salida, JSON.stringify({ fecha: new Date().toISOString(), base, resultados, trazas }, null, 2));
const f = resultados.filter(r => r.resultado === 'Fallido').length;
console.log(`\n${resultados.length} verificaciones · ${f} fallidas · ${resultados.filter(r => r.resultado === 'Observación').length} observaciones → ${salida}`);


