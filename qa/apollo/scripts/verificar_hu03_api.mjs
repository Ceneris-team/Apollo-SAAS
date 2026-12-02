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
const [base = 'http://127.0.0.1:3120', salida = 'hu03-api.json'] = process.argv.slice(2);
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('../../.env.qa.ui').QA_UI_PASSWORD;
const id = (n) => `03030000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const EMP = { A: id(1), B: id(2), C: id(3), D: id(4), E: id(5) };
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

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

// ── CP-265 · Detalle 1: valores de los planes, costos de IA y empresas existentes en Estándar
{
  const r = await api(su, 'GET', '/planes'); traza('CP-265', 'GET /planes', r);
  const p = Object.fromEntries((r.body ?? []).map(x => [x.id, `${x.nombre} ${x.maxUsuarios}/${x.maxAlmacenamientoBytes / 1e9} GB/${x.creditosIaMensuales}`]));
  const esperado = { BASICO: 'Básico 50/10 GB/750', ESTANDAR: 'Estándar 250/50 GB/3750', PREMIUM: 'Premium 1000/200 GB/15000' };
  check('CP-265', 'Planes Básico, Estándar y Premium con los valores acordados', JSON.stringify(esperado), JSON.stringify(p), JSON.stringify(p) === JSON.stringify(esperado));
  const costos = sql(`SELECT string_agg(operacion||'='||creditos, ', ' ORDER BY creditos DESC) FROM costos_operacion_ia`);
  const valor = sql(`SELECT valor_credito_centimos||' céntimos · '||periodo FROM configuracion_ia`);
  check('CP-265', 'Costos de IA y valor del crédito', 'GENERAR_CAPACITACION=100, GENERAR_PREGUNTAS=10, GENERAR_IMAGEN=5 · 10 céntimos · MENSUAL', `${costos} · ${valor}`, costos === 'GENERAR_CAPACITACION=100, GENERAR_PREGUNTAS=10, GENERAR_IMAGEN=5' && valor === '10 céntimos · MENSUAL');
  const otros = sql(`SELECT string_agg(DISTINCT plan_id, ',') || ' · ' || count(*) || ' empresas · excepciones=' || count(*) FILTER (WHERE limite_usuarios IS NOT NULL OR limite_almacenamiento_bytes IS NOT NULL OR limite_creditos_ia IS NOT NULL) FROM empresas WHERE id::text NOT LIKE '03030000-%' AND id::text NOT LIKE '44440000-%'`);
  check('CP-265', 'Empresas previas a la migración quedan en Estándar sin excepciones', 'ESTANDAR · excepciones=0', otros, /^ESTANDAR · \d+ empresas · excepciones=0$/.test(otros));
}

// ── CP-278 · Solo el superadministrador consulta y edita límites
{
  const rutas = [['GET', '/planes'], ['GET', '/empresas/uso'], ['GET', `/empresas/${EMP.A}/limites`], ['PATCH', `/empresas/${EMP.A}/limites`, limites(1000, null, null, 'PREMIUM')]];
  const obtenido = [];
  for (const [quien, c] of [['admin', adminA], ['supervisor', supA], ['trabajador', trabA], ['sin sesión', null]])
    for (const [m, p, b] of rutas) { const r = await api(c, m, p, b); obtenido.push(`${quien} ${m} ${p.replace(EMP.A, ':id')} ${r.status}`); }
  const malos = obtenido.filter(o => !(o.startsWith('sin sesión') ? o.endsWith('401') : o.endsWith('403')));
  const lim = sql(`SELECT plan_id||'/'||coalesce(limite_usuarios::text,'null') FROM empresas WHERE id='${EMP.A}'`);
  check('CP-278', 'Admin, supervisor y trabajador reciben 403 (sin sesión 401) en las 4 rutas de límites', '16 respuestas 403/401 y la empresa A sigue ESTANDAR/10', malos.length ? malos.join('; ') : `16 de 16 correctas · empresa A ${lim}`, !malos.length && lim === 'ESTANDAR/10');
}

// ── CP-268 · Validaciones del PATCH
{
  const casos = [
    ['plan inexistente', limites(10, null, null, 'ORO'), 400], ['usuarios 0', limites(0, null, null), 400],
    ['usuarios negativo', limites(-5, null, null), 400], ['usuarios decimal', limites(1.5, null, null), 400],
    ['almacenamiento 0', limites(10, 0, null), 400], ['créditos negativos', limites(10, null, -1), 400],
    ['campo omitido', { planId: 'ESTANDAR', limiteUsuarios: 10, limiteAlmacenamientoBytes: null }, 400],
    ['usuarios como texto', limites('10', null, null), 400],
  ];
  const obtenido = [];
  for (const [n, b, esp] of casos) { const r = await api(su, 'PATCH', `/empresas/${EMP.A}/limites`, b); obtenido.push(`${n}: ${r.status}${r.status !== esp ? ' ✗' : ''}`); traza('CP-268', n, r); }
  const r404 = await api(su, 'PATCH', `/empresas/${randomUUID()}/limites`, limites(10, null, null)); obtenido.push(`empresa inexistente: ${r404.status}`);
  const rCero = await api(su, 'PATCH', `/empresas/${EMP.D}/limites`, limites(null, null, 0)); obtenido.push(`créditos 0 (permitido): ${rCero.status}`);
  await api(su, 'PATCH', `/empresas/${EMP.D}/limites`, limites(null, null, 150));
  const hist = Number(sql(`SELECT count(*) FROM cambios_limites_empresa WHERE empresa_id='${EMP.A}'`));
  check('CP-268', 'Datos inválidos se rechazan con 400 y no tocan la empresa', '8 × 400 · 404 · créditos 0 = 200 · sin historial en A', `${obtenido.join(' · ')} · historial A=${hist}`, !obtenido.some(o => o.includes('✗')) && r404.status === 404 && rCero.status === 200 && hist === 0);
}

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

// ── CP-279 · Notificaciones: cada usuario ve solo las suyas
{
  const lA = await api(adminA, 'GET', '/notificaciones');
  const lB = await api(adminB, 'GET', '/notificaciones');
  // hu03.t1.a se desactivó en CP-270: se usa otro trabajador activo.
  const lT = await api(await login('hu03.t3.a', 'qa-hu03-a'), 'GET', '/notificaciones');
  const idA = lA.body?.items?.[0]?.id;
  const ajena = await api(adminB, 'PATCH', `/notificaciones/${idA}/leida`);
  const sigueSinLeer = sql(`SELECT leida_en IS NULL FROM notificaciones WHERE id='${idA}'`);
  check('CP-279', 'Admin B no ve ni puede marcar avisos de la empresa A; el trabajador no recibe avisos de límites', 'A: 2 avisos · B: 0 · trabajador: 0 · marcar ajena 404', `A=${lA.body?.items?.length} (no leídas ${lA.body?.noLeidas}) · B=${lB.body?.items?.length} · trabajador=${lT.body?.items?.length} · marcar ajena ${ajena.status} · sigue sin leer=${sigueSinLeer}`, lA.body?.items?.length === 2 && lB.body?.items?.length === 0 && lT.body?.items?.length === 0 && ajena.status === 404 && sigueSinLeer === 't');
  const una = await api(adminA, 'PATCH', `/notificaciones/${idA}/leida`);
  const todas = await api(adminA, 'PATCH', '/notificaciones/leidas');
  const supSigue = (await api(supA, 'GET', '/notificaciones')).body?.noLeidas;
  check('CP-279', 'Marcar una y todas como leídas afecta solo al usuario', 'no leídas 2 → 1 → 0; supervisor sigue con 2', `${lA.body?.noLeidas} → ${una.body?.noLeidas} → ${todas.body?.noLeidas} · supervisor=${supSigue}`, una.body?.noLeidas === 1 && todas.body?.noLeidas === 0 && supSigue === 2);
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

// ── CP-271 / CP-277 · Empresa E (2 de 5): carga masiva que no cabe, concurrencia y carga que sí cabe
{
  const c4 = await cargar(adminE, 4); traza('CP-271', 'carga 4 filas con 2/5', c4);
  check('CP-271', 'Una carga de 4 con 3 cupos se rechaza entera (0 creados) con mensaje del límite', '409 · LIMITE_ALCANZADO · 2 activos', `${c4.status} · ${c4.body?.codigo} · «${c4.body?.message}» · activos=${activos(EMP.E)}`, c4.status === 409 && c4.body?.codigo === 'LIMITE_ALCANZADO' && activos(EMP.E) === 2);
  const rs = await Promise.all(Array.from({ length: 10 }, (_, i) => api(adminE, 'POST', '/usuarios', nuevoUsuario(EMP.E, 100 + i))));
  const ok = rs.filter(r => r.status === 201).length, bloq = rs.filter(r => r.status === 409 && r.body?.codigo === 'LIMITE_ALCANZADO').length;
  check('CP-277', '10 altas simultáneas con 3 cupos: pasan exactamente 3 y nunca se supera el límite', '3 × 201 · 7 × 409 · 5 activos · 1 aviso de 100 %', `${ok} × 201 · ${bloq} × 409 · otros=${rs.filter(r => ![201, 409].includes(r.status)).map(r => r.status).join(',') || 'ninguno'} · activos=${activos(EMP.E)} · avisos 100 %=${avisos(EMP.E, 'USUARIOS', 100)}`, ok === 3 && bloq === 7 && activos(EMP.E) === 5 && avisos(EMP.E, 'USUARIOS', 100) === 1);
  await api(su, 'PATCH', `/empresas/${EMP.E}/limites`, limites(7, null, null));
  const c2 = await cargar(adminE, 2); traza('CP-271', 'carga 2 filas con 5/7', c2);
  check('CP-271', 'Tras ampliar a 7, una carga de 2 que cabe se crea completa', '200 · 2 creados · 7 activos', `${c2.status} · creados=${c2.body?.creados ?? c2.body?.resumen?.creados ?? JSON.stringify(c2.body).slice(0, 80)} · activos=${activos(EMP.E)}`, c2.status === 200 && activos(EMP.E) === 7);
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
  const errorCuenta = sql(`SELECT count(*) FROM materiales_capacitacion m JOIN capacitaciones c ON c.id=m.capacitacion_id WHERE c.empresa_id='${EMP.C}' AND m.estado IN ('INICIANDO','SUBIENDO')`);
  check('CP-272', 'Subidas iniciadas y no completadas siguen reservando espacio (no hay vencimiento ni borrado de materiales)', 'Revisión: se libera solo al cancelar', `${errorCuenta} subida(s) en curso reservan espacio; la API no expone borrar materiales`, 'OBS');
}

// ── Uso por empresa en la lista del superadmin
{
  const uso = (await api(su, 'GET', '/empresas/uso')).body ?? [];
  const fila = (e) => uso.find(x => x.empresaId === e)?.recursos?.map(r => `${r.recurso}=${r.uso}/${r.limite}`).join(' ');
  check('CP-281', 'GET /empresas/uso refleja el uso real por empresa', 'A 11/12 · C 100 MB/100 MB · E 7/7', `A: ${fila(EMP.A)} · C: ${fila(EMP.C)} · E: ${fila(EMP.E)}`, /USUARIOS=11\/12/.test(fila(EMP.A)) && /ALMACENAMIENTO=100000000\/100000000/.test(fila(EMP.C)) && /USUARIOS=7\/7/.test(fila(EMP.E)));
}

writeFileSync(salida, JSON.stringify({ fecha: new Date().toISOString(), base, resultados, trazas }, null, 2));
const f = resultados.filter(r => r.resultado === 'Fallido').length;
console.log(`\n${resultados.length} verificaciones · ${f} fallidas · ${resultados.filter(r => r.resultado === 'Observación').length} observaciones → ${salida}`);
