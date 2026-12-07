// QA HU-15 (APO-73) · API de áreas y puestos: alta dentro del área (CA1), no eliminar con trabajadores (CA2),
// una sola área por puesto, duplicados, inactivos en alta/carga/cambio de puesto, aislamiento, roles y concurrencia.
// Uso: node qa/apollo/scripts/verificar_hu15_api.mjs <baseUrl> <salida.json>   (fixture preparar_hu15_fixture.sql recién cargado)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [base = 'http://127.0.0.1:3120', salida = 'hu15-api.json'] = process.argv.slice(2);
const BD = process.env.QA_BD ?? 'apo73_hu15';
const require = createRequire(resolve('apps/api/package.json'));
const ExcelJS = require('exceljs');
const env = readFileSync('.env.qa.ui', 'utf8');
const leer = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))[1].replace(/^"|"\r?$|\r$/g, '');
const PASS = leer('QA_UI_PASSWORD');
const id = (n) => `73730000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', BD, '-At', '-c', q], { encoding: 'utf8' }).trim();

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, subdominio }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const esForm = body instanceof FormData;
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie && { Cookie: cookie }), ...(body && !esForm && { 'Content-Type': 'application/json' }) }, body: body && (esForm ? body : JSON.stringify(body)) });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  const resultado = ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado: String(esperado), obtenido: String(obtenido), resultado });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const msj = (r) => `${r.status} ${[].concat(r.body?.message ?? '').join(' | ')}`.trim();

const a = await login('hu15.admin.a', 'qa-hu15-a');
const b = await login('hu15.admin.b', 'qa-hu15-b');
const sup = await login('hu15.sup.a', 'qa-hu15-a');
const trab = await login('hu15.trab.a', 'qa-hu15-a');
let superadmin = null;
try { superadmin = await login(leer('QA_UI_USUARIO'), undefined); } catch (e) { console.log('sin login superadmin:', e.message); }

const puestos = async (c = a) => (await api(c, 'GET', '/puestos')).body;
const areas = async (c = a) => (await api(c, 'GET', '/areas')).body;
const crearArea = (nombre, c = a) => api(c, 'POST', '/areas', { nombre });
const crearPuesto = (nombre, areaId, c = a) => api(c, 'POST', '/puestos', { nombre, areaId });
let dni = 73000000;
const nuevo = (areaId, puestoId) => { ++dni; return { nombres: 'Nuevo', apellidos: `QA ${dni}`, tipoDocumento: 'DNI', numeroDocumento: String(dni), usuario: `hu15.n${dni}`, rol: 'TRABAJADOR', sedeId: id(201), areaId, puestoId }; };
const OPER = id(11), MANT = id(12), ARCH = id(13), OPERARIO = id(21), SOLDADOR = id(22), ANTIGUO = id(23), VIGILANTE = id(24);

// CP-313 · CA1
let r = await crearPuesto('Montacarguista', MANT);
check('CP-313', 'Crear puesto eligiendo el área', '201 · área Mantenimiento · disponible', `${r.status} · ${r.body.area?.nombre} · ${r.body.disponible}`, r.status === 201 && r.body.area?.id === MANT && r.body.disponible === true);
const monta = r.body.id;
let p = (await puestos()).find((x) => x.id === monta);
check('CP-313', 'El listado lo muestra dentro del área', 'Mantenimiento', p?.area?.nombre, p?.area?.id === MANT);
check('CP-313', 'Queda guardado en la base con esa área', 'area_id de Mantenimiento', sql(`SELECT a.nombre FROM puestos p JOIN areas a ON a.id=p.area_id WHERE p.id='${monta}'`), sql(`SELECT area_id FROM puestos WHERE id='${monta}'`) === MANT);
const am = (await areas()).find((x) => x.id === MANT);
check('CP-313', 'El área cuenta el puesto', '2 puestos', am.puestos, am.puestos === 2);
r = await crearPuesto('   Jefe    de   Turno  ', MANT);
check('CP-313', 'Recorta espacios del nombre', '«Jefe de Turno»', `${r.status} «${r.body.nombre}»`, r.body.nombre === 'Jefe de Turno');

// CP-315 · validaciones
for (const [caso, body] of [
  ['sin área', { nombre: 'V1' }], ['área vacía', { nombre: 'V2', areaId: '' }], ['área con id inválido', { nombre: 'V3', areaId: 'abc' }],
  ['área inexistente', { nombre: 'V4', areaId: id(999) }], ['área de otra empresa', { nombre: 'V5', areaId: id(31) }], ['área inactiva', { nombre: 'V6', areaId: ARCH }],
  ['sin nombre', { areaId: OPER }], ['nombre en blanco', { nombre: '   ', areaId: OPER }], ['nombre de 121', { nombre: 'x'.repeat(121), areaId: OPER }],
  ['nombre numérico', { nombre: 123, areaId: OPER }], ['campo ajeno empresaId', { nombre: 'V7', areaId: OPER, empresaId: id(2) }],
]) {
  r = await api(a, 'POST', '/puestos', body);
  const ajeno = caso.startsWith('campo');
  const enB = sql(`SELECT count(*) FROM puestos WHERE empresa_id='${id(2)}' AND nombre='V7'`);
  check('CP-315', `Puesto ${caso}`, ajeno ? '400, o 201 sin escribir en B' : '400', msj(r), ajeno ? enB === '0' : r.status === 400);
}
r = await crearPuesto('p'.repeat(120), OPER);
check('CP-315', 'Acepta 120 caracteres', '201', r.status, r.status === 201);
for (const body of [{}, { nombre: '  ' }, { nombre: 'x'.repeat(121) }]) {
  r = await api(a, 'POST', '/areas', body);
  check('CP-315', `Área ${JSON.stringify(body).slice(0, 30)}`, '400', msj(r), r.status === 400);
}

// CP-316 · una sola área por puesto
r = await api(a, 'PATCH', `/puestos/${monta}`, { areaId: OPER });
check('CP-316', 'Puesto sin trabajadores se mueve de área y queda en una sola', '200 · Operaciones', `${r.status} · ${r.body.area?.nombre}`, r.status === 200 && r.body.area?.id === OPER && r.body.nombre === 'Montacarguista');
r = await api(a, 'PATCH', `/puestos/${OPERARIO}`, { areaId: MANT });
check('CP-316', 'Puesto con trabajadores no cambia de área', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/puestos/${OPERARIO}`, { nombre: 'Operario', areaId: OPER });
check('CP-316', 'Guardar sin cambiar el área sí se permite', '200', msj(r), r.status === 200);
r = await api(a, 'PATCH', `/puestos/${monta}`, { areaId: ARCH });
check('CP-316', 'No se mueve a un área inactiva', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/puestos/${monta}`, { areaId: id(31) });
check('CP-316', 'No se mueve a un área de otra empresa', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/puestos/${monta}`, { areaId: null });
const areaMonta = sql(`SELECT area_id FROM puestos WHERE id='${monta}'`);
check('CP-330', 'Editar con areaId null se rechaza sin error interno', '400 o 200, nunca 500', `${r.status} · ${areaMonta === OPER ? 'conserva Operaciones' : 'cambió'}`, r.status < 500 && areaMonta === OPER);
r = await api(a, 'POST', '/usuarios', nuevo(OPER, ANTIGUO));
check('CP-316', 'Puesto «Sin área» no admite trabajadores', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/puestos/${ANTIGUO}`, { areaId: MANT });
check('CP-316', 'Puesto «Sin área» puede recibir su área', '200 · disponible', `${r.status} · ${r.body.disponible}`, r.status === 200 && r.body.disponible === true);

// CP-318 · CA2 puesto con trabajadores
for (const [n, pid, nombre] of [['activos', OPERARIO, 'Operario'], ['solo inactivos', VIGILANTE, 'Vigilante']]) {
  r = await api(a, 'DELETE', `/puestos/${pid}`);
  check('CP-318', `DELETE de «${nombre}» (trabajadores ${n})`, '409 con la cantidad', msj(r), r.status === 409 && /trabajador(es)? asignado/.test(msj(r)));
  const quedan = sql(`SELECT count(*) FROM puestos WHERE id='${pid}'`);
  check('CP-318', `«${nombre}» sigue existiendo`, '1 puesto', quedan, quedan === '1');
}
r = await api(a, 'PATCH', `/puestos/${OPERARIO}/desactivar`);
check('CP-318', 'La salida es desactivar', '200 · inactivo · conserva 2 trabajadores', `${r.status} · activo=${r.body.activo} · usuarios=${r.body.usuarios}`, r.status === 200 && r.body.activo === false && r.body.usuarios === 2);
r = await api(a, 'DELETE', `/puestos/${OPERARIO}`);
check('CP-318', 'Ya inactivo, tampoco se elimina', '409', msj(r), r.status === 409);

// CP-322 · puesto inactivo en alta, carga, alta rápida y cambio de puesto
async function cargar(filas) {
  const libro = new ExcelJS.Workbook();
  const h = libro.addWorksheet('Usuarios');
  h.addRow(['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', 'Rol', 'Sede', 'Área', 'Puesto']);
  const docs = [];
  for (const [area, puesto] of filas) { docs.push(String(++dni)); h.addRow(['Carga', `QA ${dni}`, 'DNI', String(dni), 'Trabajador', 'Sede Central', area, puesto]); }
  const f = new FormData();
  f.set('archivo', new Blob([await libro.xlsx.writeBuffer()]), 'usuarios.xlsx');
  return { docs, r: await api(a, 'POST', '/usuarios/carga', f) };
}
const destino = (doc) => sql(`SELECT a.nombre || ' / ' || p.nombre FROM usuarios u JOIN areas a ON a.id=u.area_id JOIN puestos p ON p.id=u.puesto_id WHERE u.empresa_id='${id(1)}' AND u.numero_documento='${doc}'`);

r = await api(a, 'POST', '/usuarios', nuevo(OPER, OPERARIO));
check('CP-322', 'Alta en puesto inactivo', '400', msj(r), r.status === 400);
let c = await cargar([['Operaciones', 'Operario']]);
check('CP-322', 'Carga Excel en puesto inactivo', 'fila rechazada «inactivo»', `${c.r.status} · creado: ${destino(c.docs[0]) || 'ninguno'}`, !destino(c.docs[0]) && /inactivo/.test(JSON.stringify(c.r.body)));
r = await api(a, 'POST', '/catalogos/puestos', { nombre: 'En área inactiva', areaId: ARCH });
check('CP-322', 'Alta rápida de puesto en área inactiva', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/usuarios/${id(102)}/puesto`, { sedeId: id(201), areaId: MANT, puestoId: SOLDADOR });
check('CP-322', 'Cambio de puesto (HU-16) a un puesto disponible', '200', msj(r), r.status === 200);
r = await api(a, 'PATCH', `/usuarios/${id(102)}/puesto`, { sedeId: id(201), areaId: OPER, puestoId: OPERARIO });
check('CP-322', 'Cambio individual a puesto inactivo', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', '/usuarios/puesto', { usuarioIds: [id(102)], sedeId: id(201), areaId: OPER, puestoId: OPERARIO });
check('CP-322', 'Cambio masivo a puesto inactivo', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/usuarios/${id(103)}/datos`, { nombres: 'Rosa María' });
const puestoRosa = sql(`SELECT puesto_id FROM usuarios WHERE id='${id(103)}'`);
check('CP-322', 'El trabajador ya asignado conserva su puesto y se puede editar', '200 · sigue en Operario', `${r.status} · ${puestoRosa === OPERARIO ? 'sigue en Operario' : 'cambió'}`, r.status === 200 && puestoRosa === OPERARIO);
r = await api(a, 'GET', `/usuarios/${id(102)}/historial-puesto`);
check('CP-322', 'El historial conserva el puesto anterior', 'contiene Operario', `${r.status} · ${JSON.stringify(r.body).includes('Operario')}`, r.status === 200 && JSON.stringify(r.body).includes('Operario'));
r = await api(a, 'PATCH', `/puestos/${OPERARIO}`, { nombre: 'Otro' });
check('CP-322', 'Editar un puesto inactivo', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/puestos/${OPERARIO}/desactivar`);
check('CP-322', 'Desactivar dos veces', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/puestos/${OPERARIO}/reactivar`);
check('CP-322', 'Reactivar', '200 · disponible', `${r.status} · ${r.body.disponible}`, r.status === 200 && r.body.disponible);
r = await api(a, 'PATCH', `/puestos/${OPERARIO}/reactivar`);
check('CP-322', 'Reactivar dos veces', '409', msj(r), r.status === 409);

// CP-320 · puesto sin trabajadores
r = await api(a, 'DELETE', `/puestos/${monta}`);
const filasMonta = sql(`SELECT count(*) FROM puestos WHERE id='${monta}'`);
check('CP-320', 'DELETE de un puesto sin trabajadores', '204 y desaparece', `${r.status} · filas=${filasMonta}`, r.status === 204 && filasMonta === '0');
r = await api(a, 'DELETE', `/puestos/${monta}`);
check('CP-320', 'Eliminar dos veces', '404', msj(r), r.status === 404);

// CP-323 · el puesto debe pertenecer al área
r = await api(a, 'POST', '/usuarios', nuevo(OPER, SOLDADOR));
check('CP-323', 'Alta con puesto de otra área', '400 «no pertenece»', msj(r), r.status === 400 && /no pertenece/.test(msj(r)));
r = await api(a, 'POST', '/usuarios', nuevo(MANT, SOLDADOR));
check('CP-323', 'Alta con puesto del área elegida', '201', msj(r), r.status === 201);
r = await api(a, 'PATCH', `/usuarios/${id(103)}/puesto`, { sedeId: id(201), areaId: OPER, puestoId: SOLDADOR });
check('CP-323', 'Cambio de puesto con puesto de otra área', '400', msj(r), r.status === 400);
c = await cargar([['Operaciones', 'Soldador'], ['Mantenimiento', 'Soldador']]);
check('CP-323', 'Carga Excel: solo crea la fila con puesto de su área', 'solo la segunda', `${destino(c.docs[0]) || 'ninguno'} · ${destino(c.docs[1]) || 'ninguno'}`, !destino(c.docs[0]) && destino(c.docs[1]) === 'Mantenimiento / Soldador');
const cat = (await api(a, 'GET', '/catalogos/puestos')).body;
check('CP-323', 'El catálogo informa el área de cada puesto', 'Soldador → Mantenimiento', cat.find((x) => x.id === SOLDADOR)?.areaId === MANT, cat.find((x) => x.id === SOLDADOR)?.areaId === MANT);

// CP-324 · alta rápida
r = await api(a, 'POST', '/catalogos/puestos', { nombre: 'Rápido', areaId: MANT });
check('CP-324', 'Alta rápida crea el puesto dentro del área', '201 · Mantenimiento', `${r.status} · ${sql(`SELECT a.nombre FROM puestos p JOIN areas a ON a.id=p.area_id WHERE p.nombre='Rápido' AND p.empresa_id='${id(1)}'`)}`, r.status === 201 && r.body.areaId === MANT);
r = await api(a, 'POST', '/catalogos/puestos', { nombre: 'Sin área rápida' });
check('CP-324', 'Alta rápida sin área', '400', msj(r), r.status === 400);

// CP-321 · áreas
r = await crearArea('Logística');
check('CP-321', 'Crear área', '201 · activa', `${r.status} · ${r.body.activa}`, r.status === 201 && r.body.activa);
const logi = r.body.id;
r = await api(a, 'PATCH', `/areas/${logi}`, { nombre: 'Logística y Almacén' });
check('CP-321', 'Renombrar área', '200', `${r.status} · ${r.body.nombre}`, r.status === 200);
r = await api(a, 'DELETE', `/areas/${logi}`);
check('CP-321', 'Eliminar área vacía', '204', r.status, r.status === 204);
r = await api(a, 'DELETE', `/areas/${OPER}`);
check('CP-321', 'Eliminar área con puestos y trabajadores', '409', msj(r), r.status === 409);
const soloPuesto = (await crearArea('Solo Puesto')).body.id;
await crearPuesto('Hijo Unico', soloPuesto);
r = await api(a, 'DELETE', `/areas/${soloPuesto}`);
check('CP-321', 'Eliminar área con puesto y sin trabajadores', '409', msj(r), r.status === 409);
const soloGente = (await crearArea('Solo Gente')).body.id;
sql(`UPDATE usuarios SET area_id='${soloGente}' WHERE id='${id(104)}'`);
r = await api(a, 'DELETE', `/areas/${soloGente}`);
check('CP-321', 'Eliminar área con trabajadores y sin puestos', '409 «trabajadores»', msj(r), r.status === 409 && /trabajadores/.test(msj(r)));
sql(`UPDATE usuarios SET area_id='${OPER}' WHERE id='${id(104)}'`);
r = await api(a, 'PATCH', `/areas/${MANT}/desactivar`);
check('CP-321', 'Desactivar área con trabajadores', '200 · inactiva y conserva datos', `${r.status} · activa=${r.body.activa} · puestos=${r.body.puestos} · usuarios=${r.body.usuarios}`, r.status === 200 && !r.body.activa && r.body.usuarios > 0 && r.body.puestos > 0);
p = (await puestos()).find((x) => x.id === SOLDADOR);
check('CP-321', 'Sus puestos dejan de admitir trabajadores sin desactivarse', 'activo=true · disponible=false', `activo=${p.activo} · disponible=${p.disponible}`, p.activo && !p.disponible);
r = await api(a, 'POST', '/usuarios', nuevo(MANT, SOLDADOR));
check('CP-322', 'Alta en área inactiva', '400', msj(r), r.status === 400);
c = await cargar([['Mantenimiento', 'Soldador']]);
check('CP-322', 'Carga Excel en área inactiva', 'fila rechazada', destino(c.docs[0]) || 'fila rechazada', !destino(c.docs[0]));
r = await api(a, 'PATCH', `/usuarios/${id(103)}/puesto`, { sedeId: id(201), areaId: MANT, puestoId: SOLDADOR });
check('CP-322', 'Cambio de puesto hacia un área inactiva', '400', msj(r), r.status === 400);
r = await crearPuesto('Nuevo en inactiva', MANT);
check('CP-321', 'Crear puesto en área desactivada', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/areas/${MANT}`, { nombre: 'Mantto' });
check('CP-321', 'Editar área inactiva', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/areas/${MANT}/desactivar`);
check('CP-321', 'Desactivar área dos veces', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/areas/${MANT}/reactivar`);
p = (await puestos()).find((x) => x.id === SOLDADOR);
check('CP-321', 'Reactivar área devuelve la disponibilidad', '200 · puesto disponible', `${r.status} · ${p.disponible}`, r.status === 200 && p.disponible);

// CP-317 · duplicados: mayúsculas, espacios, comodines, otra empresa
for (const n of ['operaciones', 'OPERACIONES', '  Operaciones  ']) { r = await crearArea(n); check('CP-317', `Área duplicada «${n}»`, '409', msj(r), r.status === 409); }
for (const n of ['operario', ' OPERARIO ']) { r = await crearPuesto(n, MANT); check('CP-317', `Puesto duplicado «${n}» (aun en otra área)`, '409', msj(r), r.status === 409); }
r = await crearArea('archivo inactivo');
check('CP-317', 'Área duplicada contra una inactiva', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/areas/${MANT}`, { nombre: 'operaciones' });
check('CP-317', 'Renombrar área a un nombre usado', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/puestos/${SOLDADOR}`, { nombre: 'vigilante' });
check('CP-317', 'Renombrar puesto a un nombre usado', '409', msj(r), r.status === 409);
r = await crearArea('Operaciones', b);
check('CP-317', 'Otra empresa puede usar el mismo nombre de área', '201', msj(r), r.status === 201);
for (const n of ['Zona_1', '100% Calidad', 'Ruta\\Sur']) {
  r = await crearArea(n); check('CP-317', `Área «${n}» no actúa como comodín`, '201', msj(r), r.status === 201);
  r = await crearArea(n.toUpperCase()); check('CP-317', `Su duplicado «${n.toUpperCase()}»`, '409', msj(r), r.status === 409);
}

// CP-317 · tildes
const prod = (await crearArea('Producción')).body.id;
await crearPuesto('Técnico', prod);
r = await crearArea('Produccion');
check('CP-317', 'Área «Produccion» existiendo «Producción»', '409', msj(r), r.status === 409);
const prodSin = r.body.id;
r = await crearPuesto('Tecnico', prodSin ?? MANT);
check('CP-317', 'Puesto «Tecnico» existiendo «Técnico»', '409', msj(r), r.status === 409);
console.log('PARES EN BD:', sql(`SELECT 'áreas: ' || (SELECT string_agg(nombre, ' · ' ORDER BY creado_en) FROM areas WHERE empresa_id='${id(1)}' AND nombre ~* '^producci.n$') || ' | puestos: ' || (SELECT string_agg(nombre, ' · ' ORDER BY creado_en) FROM puestos WHERE empresa_id='${id(1)}' AND nombre ~* '^t.cnico$')`));
c = await cargar([['Producción', 'Técnico']]);
check('CP-317', 'Carga Excel «Producción / Técnico» respeta lo escrito', 'usuario en Producción / Técnico', destino(c.docs[0]) || `fila rechazada: ${JSON.stringify(c.r.body).slice(0, 300)}`, destino(c.docs[0]) === 'Producción / Técnico');

// CP-317 · concurrencia de nombres
for (const [tipo, hacer, tabla] of [['áreas', (n) => crearArea(n), 'areas'], ['puestos', (n) => crearPuesto(n, OPER), 'puestos']]) {
  const rondas = [];
  for (let i = 0; i < 5; i++) {
    const rs = await Promise.all(Array.from({ length: 4 }, () => hacer(`Carrera ${tabla} ${i}`)));
    rondas.push(rs.map((x) => x.status).sort().join(',') + ` filas=${sql(`SELECT count(*) FROM ${tabla} WHERE empresa_id='${id(1)}' AND nombre='Carrera ${tabla} ${i}'`)}`);
  }
  check('CP-317', `4 altas simultáneas de ${tipo} ×5`, '201,409,409,409 filas=1', [...new Set(rondas)].join(' ; '), rondas.every((x) => x === '201,409,409,409 filas=1'));
}

// CP-327 · aislamiento
const [aa, ab, pa, pb] = [await areas(a), await areas(b), await puestos(a), await puestos(b)];
const aVeB = aa.some((x) => x.id === id(31)) || pa.some((x) => x.id === id(32));
const bVeA = ab.some((x) => x.id === OPER) || pb.some((x) => x.id === OPERARIO);
check('CP-327', 'Cada empresa solo lista lo suyo', 'sin cruces', `A ve B: ${aVeB} · B ve A: ${bVeA}`, !aVeB && !bVeA);
for (const [tipo, rid] of [['areas', OPER], ['puestos', OPERARIO]]) {
  for (const [m, suf, body] of [['PATCH', '', { nombre: 'Robado' }], ['PATCH', '/desactivar'], ['PATCH', '/reactivar'], ['DELETE', '']]) {
    r = await api(b, m, `/${tipo}/${rid}${suf}`, body);
    check('CP-327', `Admin B → ${m} /${tipo}/:idA${suf}`, '404', msj(r), r.status === 404);
  }
}
r = await crearPuesto('Colado', OPER, b);
check('CP-327', 'Admin B crea puesto en área de A', '400', msj(r), r.status === 400);
r = await api(a, 'POST', '/usuarios', nuevo(id(31), id(32)));
check('CP-327', 'Alta con área y puesto de otra empresa', '400', msj(r), r.status === 400);
const intacto = sql(`SELECT nombre || '/' || activo FROM puestos WHERE id='${OPERARIO}'`);
check('CP-327', 'El puesto de A quedó intacto', 'Operario/true', intacto, intacto === 'Operario/true');
r = await api(a, 'PATCH', '/puestos/no-es-uuid', { nombre: 'x' });
check('CP-327', 'Id mal formado', '400', r.status, r.status === 400);

// CP-328 · roles
for (const [rol, cookie, status] of [['sin sesión', null, 401], ['supervisor', sup, 403], ['trabajador', trab, 403], ['superadmin', superadmin, 403]]) {
  if (rol === 'superadmin' && !cookie) continue;
  for (const [m, ruta, body] of [['GET', '/areas'], ['GET', '/puestos'], ['POST', '/areas', { nombre: 'Intruso' }], ['POST', '/puestos', { nombre: 'Intruso', areaId: OPER }], ['DELETE', `/puestos/${SOLDADOR}`], ['PATCH', `/areas/${OPER}/desactivar`]]) {
    r = await api(cookie, m, ruta, body);
    check('CP-328', `${rol}: ${m} ${ruta.replace(SOLDADOR, ':id').replace(OPER, ':id')}`, status, r.status, r.status === status);
  }
}

// CP-329 · concurrencia eliminar vs asignar
const carreras = [
  ['eliminar puesto mientras se le asigna un trabajador', async (i) => {
    const pid = (await crearPuesto(`Disputado ${i}`, OPER)).body.id;
    const alta = api(a, 'POST', '/usuarios', nuevo(OPER, pid));
    await new Promise((s) => setTimeout(s, i * 4));
    return Promise.all([alta, api(a, 'DELETE', `/puestos/${pid}`)]);
  }],
  ['eliminar área mientras se le crea un puesto', async (i) => {
    const aid = (await crearArea(`Área disputada ${i}`)).body.id;
    const borrar = api(a, 'DELETE', `/areas/${aid}`);
    await new Promise((s) => setTimeout(s, i % 4));
    const [x, y] = await Promise.all([crearPuesto(`Puesto disputado ${i}`, aid), borrar]);
    return [x, y];
  }],
];
for (const [nombre, correr] of carreras) {
  const vistos = {};
  let con500 = 0;
  for (let i = 0; i < 24; i++) {
    const [x, y] = await correr(i);
    const k = `alta ${x.status} / borrar ${y.status}`;
    vistos[k] = (vistos[k] ?? 0) + 1;
    if (x.status >= 500 || y.status >= 500) con500++;
  }
  check('CP-329', `24 carreras: ${nombre}`, 'sin 500', `${JSON.stringify(vistos)} · con 500: ${con500}`, con500 === 0);
}
const huerfanos = sql(`SELECT count(*) FROM usuarios u LEFT JOIN puestos p ON p.id=u.puesto_id WHERE u.puesto_id IS NOT NULL AND p.id IS NULL`);
check('CP-329', 'Sin trabajadores huérfanos', '0', huerfanos, huerfanos === '0');

writeFileSync(salida, JSON.stringify(resultados, null, 2));
console.log(`\n${resultados.filter((x) => x.resultado === 'Aprobado').length}/${resultados.length} verificaciones aprobadas`);
