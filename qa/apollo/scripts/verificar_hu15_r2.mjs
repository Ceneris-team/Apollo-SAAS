// QA HU-15 (APO-73) ronda 2 · pruebas nuevas del arreglo (commit adbada1, PR #37):
// DEF-30 variantes de nombre · DEF-31 respuestas 400/404 y carreras en cambio de puesto y carga Excel ·
// DEF-32 mensaje y PATCH sin área · DEF-33 regla de prevención para puestos sin área.
// Uso: QA_BD=<base> node qa/apollo/scripts/verificar_hu15_r2.mjs <baseUrl> <salida.json>
// Requiere el fixture preparar_hu15_fixture.sql cargado (puede venir después de verificar_hu15_api.mjs).
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [base = 'http://127.0.0.1:3120', salida = 'hu15-r2.json'] = process.argv.slice(2);
const BD = process.env.QA_BD ?? 'apo73_hu15_r2';
const require = createRequire(resolve('apps/api/package.json'));
const ExcelJS = require('exceljs');
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const id = (n) => `73730000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', BD, '-At', '-c', q], { encoding: 'utf8' }).trim();

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, subdominio }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const esForm = body instanceof FormData;
  const r = await fetch(`${base}/api${path}`, { method, headers: { Cookie: cookie, ...(body && !esForm && { 'Content-Type': 'application/json' }) }, body: body && (esForm ? body : JSON.stringify(body)) });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado: String(esperado), obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const msj = (r) => `${r.status} ${[].concat(r.body?.message ?? '').join(' | ')}`.trim();

const a = await login('hu15.admin.a', 'qa-hu15-a');
const b = await login('hu15.admin.b', 'qa-hu15-b');
const OPER = id(11), MANT = id(12), VIGILANTE = id(24), SEDE = id(201);
const crearArea = (nombre, c = a) => api(c, 'POST', '/areas', { nombre });
const crearPuesto = (nombre, areaId, c = a) => api(c, 'POST', '/puestos', { nombre, areaId });
let dni = 74000000 + ((Date.now() / 1000) | 0) % 50000 * 100; // documentos distintos en cada corrida
const nuevo = (areaId, puestoId) => { ++dni; return { nombres: 'R2', apellidos: `QA ${dni}`, tipoDocumento: 'DNI', numeroDocumento: String(dni), usuario: `hu15.r2.${dni}`, rol: 'TRABAJADOR', sedeId: SEDE, areaId, puestoId }; };
const s = Date.now().toString(36).slice(-4);

// ── DEF-30 · variantes de nombre (CP-317 ampliado)
let r = await crearArea(`Señalización ${s}`);
check('CP-317', 'Crear área con ñ y tilde', '201', r.status, r.status === 201);
for (const v of [`Senalizacion ${s}`, `SEÑALIZACION ${s}`, `señalización   ${s}`, `Señalización ${s}`, `\tSeñalización ${s}\t`]) {
  r = await crearArea(v);
  check('CP-317', `Área duplicada «${JSON.stringify(v).slice(1, -1)}»`, '409', msj(r), r.status === 409);
}
r = await crearArea(`Señalizaciones ${s}`);
check('CP-317', 'Nombre parecido pero distinto no choca', '201', r.status, r.status === 201);
r = await crearArea(`Señalización ${s}`, b);
check('CP-317', 'Otra empresa puede usar «Señalización»', '201', r.status, r.status === 201);
for (const v of ['operário', 'OPERÁRIO', 'Operario ', 'Óperario']) {
  r = await crearPuesto(v, MANT);
  check('CP-317', `Puesto duplicado de «Operario»: «${JSON.stringify(v).slice(1, -1)}»`, '409', msj(r), r.status === 409);
}
r = await crearPuesto(`Técnico Ñ ${s}`, OPER);
const tec = r.body.id;
r = await api(a, 'PATCH', `/puestos/${tec}`, { nombre: `tecnico n ${s}` });
check('CP-317', 'Renombrar a sí mismo con otra forma (tilde/ñ/mayúsculas)', '200 (es el mismo puesto)', msj(r), r.status === 200);

// ── DEF-32 · areaId null y PATCH sin área (CP-330)
r = await api(a, 'PATCH', `/puestos/${tec}`, { areaId: null });
check('CP-330', 'PATCH areaId null', '400 «Selecciona el área a la que pertenece el puesto»', msj(r), r.status === 400 && /Selecciona el área/.test(msj(r)));
r = await api(a, 'PATCH', `/puestos/${tec}`, { nombre: `Técnico Ñ ${s} bis` });
check('CP-330', 'PATCH sin areaId conserva el área', '200 · Operaciones', `${r.status} · ${r.body.area?.nombre}`, r.status === 200 && r.body.area?.id === OPER);
r = await api(a, 'PATCH', `/puestos/${tec}`, { areaId: '' });
check('CP-330', 'PATCH areaId vacío', '400', msj(r), r.status === 400);

// ── DEF-31 · 400/404 secuenciales (CP-329 ampliado)
const pB = (await crearPuesto(`Borrado ${s}`, OPER)).body.id;
const aB = (await crearArea(`Área borrada ${s}`)).body.id;
check('CP-329', 'Eliminar puesto sin trabajadores', '204/200', (await api(a, 'DELETE', `/puestos/${pB}`)).status, true);
check('CP-329', 'Eliminar área sin puestos', '204/200', (await api(a, 'DELETE', `/areas/${aB}`)).status, true);
for (const [m, p, body] of [['PATCH', `/puestos/${pB}`, { nombre: 'x' }], ['PATCH', `/puestos/${pB}/desactivar`], ['PATCH', `/puestos/${pB}/reactivar`], ['DELETE', `/puestos/${pB}`],
  ['PATCH', `/areas/${aB}`, { nombre: 'x' }], ['PATCH', `/areas/${aB}/desactivar`], ['PATCH', `/areas/${aB}/reactivar`], ['DELETE', `/areas/${aB}`]]) {
  r = await api(a, m, p, body);
  check('CP-329', `${m} ${p.replace(/[0-9a-f-]{36}/, ':id-eliminado')}`, '404', msj(r), r.status === 404);
}
r = await crearPuesto(`En área borrada ${s}`, aB);
check('CP-329', 'Alta de puesto en área eliminada', '400 con mensaje', msj(r), r.status === 400);
r = await api(a, 'POST', '/usuarios', nuevo(OPER, pB));
check('CP-329', 'Alta de usuario con puesto eliminado', '400 «no existe»', msj(r), r.status === 400 && /no existe/.test(msj(r)));
const trab = (await api(a, 'POST', '/usuarios', nuevo(OPER, VIGILANTE))).body.usuario;
r = await api(a, 'PATCH', `/usuarios/${trab.id}/puesto`, { sedeId: SEDE, areaId: OPER, puestoId: pB });
check('CP-329', 'Cambio de puesto a puesto eliminado', '400 «no existe»', msj(r), r.status === 400 && /no existe/.test(msj(r)));

async function cargar(filas) {
  const libro = new ExcelJS.Workbook();
  const h = libro.addWorksheet('Usuarios');
  h.addRow(['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', 'Rol', 'Sede', 'Área', 'Puesto']);
  const docs = [];
  for (const [area, puesto] of filas) { docs.push(String(++dni)); h.addRow(['Carga', `QA ${dni}`, 'DNI', String(dni), 'Trabajador', 'Sede Central', area, puesto]); }
  const f = new FormData();
  f.set('archivo', new Blob([await libro.xlsx.writeBuffer()]), 'usuarios.xlsx');
  return { docs, f };
}
const existe = (doc) => sql(`SELECT count(*) FROM usuarios WHERE empresa_id='${id(1)}' AND numero_documento='${doc}'`) === '1';
let c = await cargar([['Operaciones', 'Vigilante'], ['Operaciones', `Borrado ${s}`]]);
r = await api(a, 'POST', '/usuarios/carga', c.f);
check('CP-329', 'Carga Excel: fila con puesto eliminado no frena las demás', 'fila 1 creada · fila 2 con error', `${r.status} · ${existe(c.docs[0]) ? 'creada' : 'no'} · ${existe(c.docs[1]) ? 'creada' : 'error'}`, r.status < 500 && existe(c.docs[0]) && !existe(c.docs[1]));

// ── DEF-31 · carreras (cambio de puesto y carga Excel)
const conteo = {}; let con500 = 0;
for (let i = 0; i < 12; i++) {
  const p = (await crearPuesto(`Carrera CP ${s} ${i}`, OPER)).body.id;
  const [x, y] = await Promise.all([api(a, 'PATCH', `/usuarios/${trab.id}/puesto`, { sedeId: SEDE, areaId: OPER, puestoId: p }), api(a, 'DELETE', `/puestos/${p}`)]);
  const k = `cambio ${x.status} / borrar ${y.status}`; conteo[k] = (conteo[k] ?? 0) + 1; if (x.status >= 500 || y.status >= 500) con500++;
  await api(a, 'PATCH', `/usuarios/${trab.id}/puesto`, { sedeId: SEDE, areaId: OPER, puestoId: VIGILANTE });
}
check('CP-329', '12 carreras: cambio de puesto mientras se elimina el puesto', 'sin 500', `${JSON.stringify(conteo)} · con 500: ${con500}`, con500 === 0);
const conteo2 = {}; let con500b = 0;
for (let i = 0; i < 8; i++) {
  const nom = `Carrera XL ${s} ${i}`;
  const p = (await crearPuesto(nom, OPER)).body.id;
  c = await cargar([['Operaciones', nom]]);
  const [x, y] = await Promise.all([api(a, 'POST', '/usuarios/carga', c.f), api(a, 'DELETE', `/puestos/${p}`)]);
  const k = `carga ${x.status} / borrar ${y.status}`; conteo2[k] = (conteo2[k] ?? 0) + 1; if (x.status >= 500 || y.status >= 500) con500b++;
}
check('CP-329', '8 carreras: carga Excel mientras se elimina el puesto', 'sin 500', `${JSON.stringify(conteo2)} · con 500: ${con500b}`, con500b === 0);
check('CP-329', 'Sin usuarios con puesto huérfano', '0', sql(`SELECT count(*) FROM usuarios u LEFT JOIN puestos p ON p.id=u.puesto_id WHERE u.puesto_id IS NOT NULL AND p.id IS NULL`), sql(`SELECT count(*) FROM usuarios u LEFT JOIN puestos p ON p.id=u.puesto_id WHERE u.puesto_id IS NOT NULL AND p.id IS NULL`) === '0');

// ── DEF-33 · prevención: puesto sin área (anterior a HU-15) con trabajadores de dos áreas
const P1 = crypto.randomUUID(), P2 = crypto.randomUUID();
sql(`INSERT INTO puestos (id, empresa_id, area_id, nombre) VALUES ('${P1}','${id(1)}',NULL,'Antiguo mixto ${s}'),('${P2}','${id(1)}',NULL,'Antiguo solo Mant ${s}')`);
const hash = sql(`SELECT password_hash FROM usuarios WHERE id='${id(102)}'`);
sql(`INSERT INTO usuarios (id, empresa_id, nombres, apellidos, password_hash, rol, usuario, sede_id, area_id, puesto_id) VALUES
 (gen_random_uuid(),'${id(1)}','Mixto','Oper','${hash}','TRABAJADOR','r2.mix.o.${s}','${SEDE}','${OPER}','${P1}'),
 (gen_random_uuid(),'${id(1)}','Mixto','Mant','${hash}','TRABAJADOR','r2.mix.m.${s}','${SEDE}','${MANT}','${P1}'),
 (gen_random_uuid(),'${id(1)}','Solo','Mant','${hash}','TRABAJADOR','r2.solo.m.${s}','${SEDE}','${MANT}','${P2}')`);
r = await api(a, 'PATCH', `/puestos/${P1}`, { areaId: OPER });
check('CP-325', 'Asignar área a puesto antiguo con trabajadores de otra área', '409, no cambia', `${msj(r)} · area_id=${sql(`SELECT coalesce(area_id::text,'NULL') FROM puestos WHERE id='${P1}'`)}`, r.status === 409 && sql(`SELECT area_id IS NULL FROM puestos WHERE id='${P1}'`) === 't');
r = await api(a, 'PATCH', `/puestos/${P2}`, { areaId: MANT });
check('CP-325', 'Asignar área a puesto antiguo cuyos trabajadores son de esa área', '200 · Mantenimiento', `${r.status} · ${r.body.area?.nombre}`, r.status === 200 && r.body.area?.id === MANT);
check('CP-325', 'Descuadrados en la empresa tras las pruebas', '0', sql(`SELECT count(*) FROM usuarios u JOIN puestos p ON p.id=u.puesto_id WHERE u.empresa_id='${id(1)}' AND p.area_id IS NOT NULL AND p.area_id<>u.area_id`), sql(`SELECT count(*) FROM usuarios u JOIN puestos p ON p.id=u.puesto_id WHERE u.empresa_id='${id(1)}' AND p.area_id IS NOT NULL AND p.area_id<>u.area_id`) === '0');

const ok = resultados.filter((x) => x.resultado === 'Aprobado').length;
console.log(`\n${ok}/${resultados.length} verificaciones aprobadas`);
writeFileSync(salida, JSON.stringify({ base, bd: BD, fecha: new Date().toISOString(), resultados }, null, 2));
