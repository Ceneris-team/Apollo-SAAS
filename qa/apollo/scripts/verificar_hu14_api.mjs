// QA HU-14 (APO-68) · API de sedes: alta y validaciones (CA1), nombres duplicados (CA2), sedes que no admiten
// usuarios nuevos por alta, carga Excel y cambio de sede (CA3), edición parcial, desactivación, aislamiento y roles.
// Uso: node qa/apollo/scripts/verificar_hu14_api.mjs <baseUrl> <salida.json>   (fixture preparar_hu14_fixture.sql recién cargado)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [base = 'http://127.0.0.1:3120', salida = 'hu14-api.json'] = process.argv.slice(2);
const BD = process.env.QA_BD ?? 'apo68_hu14';
const require = createRequire(resolve('apps/api/package.json'));
const ExcelJS = require('exceljs');
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const id = (n) => `68680000-0000-4000-8000-${String(n).padStart(12, '0')}`;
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
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const msj = (r) => `${r.status} ${[].concat(r.body?.message ?? '').join(' | ')}`.trim();

const a = await login('hu14.admin.a', 'qa-hu14-a');
const b = await login('hu14.admin.b', 'qa-hu14-b');
const sup = await login('hu14.sup.a', 'qa-hu14-a');
const trab = await login('hu14.trab.a', 'qa-hu14-a');
const crear = (body, c = a) => api(c, 'POST', '/sedes', body);
const lista = async (c = a) => (await api(c, 'GET', '/sedes')).body;
const sede = async (nombre) => (await lista()).find((s) => s.nombre === nombre);
const cuantas = (nombreSql) => sql(`SELECT count(*) FROM sedes WHERE empresa_id='${id(1)}' AND ${nombreSql}`);

let dni = 68000000;
const nuevo = (sedeId, extra = {}) => ({ nombres: 'Nuevo', apellidos: 'QA', tipoDocumento: 'DNI', numeroDocumento: String(++dni), usuario: `hu14.n${dni}`, rol: 'TRABAJADOR', sedeId, areaId: id(11), puestoId: id(21), ...extra });

// CP-297 · CA1
let r = await crear({ nombre: 'Planta Lurín', ubicacion: 'Antigua Panamericana Sur km 40', vigenciaDesde: '2026-01-01', vigenciaHasta: '2027-12-31' });
check('CP-297', 'Crear con nombre, ubicación y vigencia', '201 · estado ACTIVA', `${r.status} · ${r.body.estado}`, r.status === 201 && r.body.estado === 'ACTIVA');
const lurin = r.body;
let l = await sede('Planta Lurín');
check('CP-297', 'La sede se muestra en el listado con sus datos', 'ubicación y fechas iguales a lo enviado', `${l?.ubicacion} · ${l?.vigenciaDesde} a ${l?.vigenciaHasta}`, l?.vigenciaDesde === '2026-01-01' && l?.vigenciaHasta === '2027-12-31' && !!l?.ubicacion);

// CP-298 · opcionales
r = await crear({ nombre: 'Solo Nombre', ubicacion: '   ', vigenciaDesde: '', vigenciaHasta: '' });
check('CP-298', 'Solo el nombre; vacíos quedan null', '201 · null/null/null', `${r.status} · ${r.body.ubicacion}/${r.body.vigenciaDesde}/${r.body.vigenciaHasta}`, r.status === 201 && r.body.ubicacion === null && r.body.vigenciaDesde === null && r.body.vigenciaHasta === null);
r = await crear({ nombre: '  Espacios    de    más  ' });
check('CP-298', 'Se recortan los espacios del nombre', '«Espacios de más»', `${r.status} «${r.body.nombre}»`, r.body.nombre === 'Espacios de más');

// CP-299 · validaciones
for (const [caso, body] of [
  ['sin nombre', {}], ['nombre en blanco', { nombre: '   ' }], ['nombre de 121', { nombre: 'x'.repeat(121) }],
  ['ubicación de 251', { nombre: 'V1', ubicacion: 'x'.repeat(251) }], ['31 de febrero', { nombre: 'V2', vigenciaDesde: '2026-02-31' }],
  ['año 1899', { nombre: 'V3', vigenciaDesde: '1899-12-31' }], ['año 10000', { nombre: 'V4', vigenciaHasta: '10000-01-01' }],
  ['formato dd/mm/aaaa', { nombre: 'V5', vigenciaDesde: '01/01/2026' }], ['fin anterior al inicio', { nombre: 'V6', vigenciaDesde: '2026-05-02', vigenciaHasta: '2026-05-01' }],
  ['nombre numérico', { nombre: 12345 }], ['campo ajeno empresaId', { nombre: 'V7', empresaId: id(2) }],
]) {
  r = await crear(body);
  const ajeno = caso === 'campo ajeno empresaId';
  const enB = sql(`SELECT count(*) FROM sedes WHERE empresa_id='${id(2)}' AND nombre='V7'`);
  check('CP-299', `Rechaza ${caso}`, ajeno ? '400, o 201 sin escribir en la empresa B' : '400', msj(r), ajeno ? enB === '0' : r.status === 400);
}
r = await crear({ nombre: 'x'.repeat(120), ubicacion: 'y'.repeat(250) });
check('CP-299', 'Acepta los límites exactos 120 y 250', '201', r.status, r.status === 201);
const hoyLima = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date()); // R2: antes fecha fija 2026-12-07 (vencía al día siguiente)
r = await crear({ nombre: 'Un solo día', vigenciaDesde: hoyLima, vigenciaHasta: hoyLima });
check('CP-299', 'Acepta inicio igual a fin', '201 · ACTIVA', `${r.status} · ${r.body.estado}`, r.status === 201 && r.body.estado === 'ACTIVA');

// CP-300 · CA2 mayúsculas y espacios
for (const n of ['Planta Lurín', 'planta lurín', 'PLANTA LURÍN', '  Planta    Lurín ']) {
  r = await crear({ nombre: n });
  check('CP-300', `Duplicado «${n}»`, '409', msj(r), r.status === 409);
}

// CP-307 · CA3 carga Excel (antes de crear pares con/sin tilde)
async function cargar(filas) {
  const libro = new ExcelJS.Workbook();
  const h = libro.addWorksheet('Usuarios');
  h.addRow(['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', 'Rol', 'Sede', 'Área', 'Puesto']);
  for (const s of filas) h.addRow(['Carga', 'QA', 'DNI', String(++dni), 'Trabajador', s, 'Operaciones', 'Operario']);
  const f = new FormData();
  f.set('archivo', new Blob([await libro.xlsx.writeBuffer()]), 'usuarios.xlsx');
  return api(a, 'POST', '/usuarios/carga', f);
}
const creadosCarga = () => sql(`SELECT coalesce(string_agg(s.nombre, ' · ' ORDER BY u.numero_documento), '') FROM usuarios u JOIN sedes s ON s.id=u.sede_id WHERE u.empresa_id='${id(1)}' AND u.nombres='Carga'`);
r = await cargar(['Sede Central', 'Almacén Inactivo', 'Obra Programada', 'Obra Vencida']);
check('CP-307', 'Carga Excel: solo se crea la fila de la sede disponible', 'creados: Sede Central', `${r.status} · creados: ${creadosCarga()}`, r.status === 200 && creadosCarga() === 'Sede Central');
check('CP-307', 'Carga Excel: el reporte dice el motivo', '3 filas «inactiva o fuera de su vigencia»', `${(JSON.stringify(r.body).match(/inactiva o fuera de su vigencia/g) ?? []).length} filas`, (JSON.stringify(r.body).match(/inactiva o fuera de su vigencia/g) ?? []).length >= 3);

// CP-301 · CA2 tildes (el dev afirma: sin distinguir tildes)
for (const n of ['Planta Lurin', 'planta lurin']) {
  r = await crear({ nombre: n });
  check('CP-301', `Duplicado sin tilde «${n}»`, '409', msj(r), r.status === 409);
}
r = await crear({ nombre: 'Almacen Inactivo' });
check('CP-301', 'Duplicado sin tilde contra sede inactiva «Almacén Inactivo»', '409', msj(r), r.status === 409);
const filasTilde = sql(`SELECT string_agg(nombre || CASE WHEN activa THEN ' (activa)' ELSE ' (inactiva)' END, ' · ' ORDER BY creado_en) FROM sedes WHERE empresa_id='${id(1)}' AND translate(lower(nombre),'áéíóú','aeiou') IN ('planta lurin','almacen inactivo')`);
check('CP-301', 'En la base queda una sola sede por nombre', '2 filas: Almacén Inactivo y Planta Lurín', filasTilde, filasTilde.split(' · ').length === 2);

// CP-302 · CA2 inactiva y renombrado
r = await crear({ nombre: 'ALMACÉN INACTIVO' });
check('CP-302', 'Duplicado de una sede inactiva', '409', msj(r), r.status === 409);
const solo = await sede('Solo Nombre');
r = await api(a, 'PATCH', `/sedes/${solo.id}`, { nombre: 'sede central' });
check('CP-302', 'Renombrar a un nombre existente', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/sedes/${solo.id}`, { nombre: 'SOLO NOMBRE' });
check('CP-302', 'Cambiar solo las mayúsculas de su propio nombre', '200', msj(r), r.status === 200);
r = await crear({ nombre: 'Sede Central' }, b);
check('CP-302', 'Otra empresa sí puede usar el mismo nombre', '201', msj(r), r.status === 201);

// CP-303 · comodines
r = await crear({ nombre: 'Abc1' });
for (const n of ['Ab_1', 'Ab%', 'Sede_Norte', '100% Seguro', 'Ruta\\Sur']) {
  r = await crear({ nombre: n });
  check('CP-303', `«${n}» se crea (no actúa como comodín)`, '201', msj(r), r.status === 201);
  r = await crear({ nombre: n.toUpperCase() });
  check('CP-303', `Duplicado «${n.toUpperCase()}»`, '409', msj(r), r.status === 409);
}

// CP-304 · concurrencia
const rondas = [];
for (let i = 0; i < 5; i++) {
  const rs = await Promise.all(Array.from({ length: 4 }, () => crear({ nombre: `Carrera ${i}` })));
  rondas.push(rs.map((x) => x.status).sort().join(',') + ` filas=${cuantas(`nombre='Carrera ${i}'`)}`);
}
check('CP-304', '4 altas simultáneas ×5', 'cada ronda 201,409,409,409 filas=1', [...new Set(rondas)].join(' ; '), rondas.every((x) => x === '201,409,409,409 filas=1'));

// CP-305 · CA3 alta individual
for (const [n, estado, status, texto] of [
  [201, 'ACTIVA', 201, ''], [202, 'INACTIVA', 400, 'inactiva'], [203, 'PROGRAMADA (empieza mañana)', 400, 'aún no empieza'],
  [204, 'VENCIDA (terminó ayer)', 400, 'ya terminó'], [205, 'con vigencia solo hoy', 201, ''], [206, 'de otra empresa', 400, 'no existe'],
]) {
  r = await api(a, 'POST', '/usuarios', nuevo(id(n)));
  check('CP-305', `Alta de usuario en sede ${estado}`, `${status} ${texto}`, msj(r), r.status === status && msj(r).includes(texto));
}
const enNoDisponibles = sql(`SELECT count(*) FROM usuarios WHERE usuario LIKE 'hu14.n%' AND sede_id IN ('${id(202)}','${id(203)}','${id(204)}','${id(206)}')`);
check('CP-305', 'Ningún usuario nuevo quedó en sedes no disponibles', '0', enNoDisponibles, enNoDisponibles === '0');
const cat = (await api(a, 'GET', '/catalogos/sedes')).body;
const disp = (n) => cat.find((s) => s.id === id(n))?.disponible;
check('CP-305', 'Catálogo marca disponibilidad', '201=true 202..204=false 205=true', [201, 202, 203, 204, 205].map((n) => `${n}=${disp(n)}`).join(' '), disp(201) && !disp(202) && !disp(203) && !disp(204) && disp(205));
r = await api(a, 'POST', '/catalogos/sedes', { nombre: 'Por la puerta de atrás' });
check('CP-305', 'El alta rápida de catálogo ya no crea sedes', '400', msj(r), r.status === 400);

// CP-307 · cambio de sede (HU-16)
for (const n of [202, 203, 204]) {
  r = await api(a, 'PATCH', `/usuarios/${id(103)}/puesto`, { sedeId: id(n), areaId: id(11), puestoId: id(21) });
  check('CP-307', `Cambio individual (HU-16) a sede ${n}`, '400', msj(r), r.status === 400);
  r = await api(a, 'PATCH', '/usuarios/puesto', { usuarioIds: [id(103)], sedeId: id(n), areaId: id(11), puestoId: id(21) });
  check('CP-307', `Cambio masivo (HU-16) a sede ${n}`, '400', msj(r), r.status === 400);
}
const sedeRosa = sql(`SELECT sede_id FROM usuarios WHERE id='${id(103)}'`);
check('CP-307', 'El usuario conserva su sede tras los rechazos', 'Sede Central', sedeRosa === id(201) ? 'Sede Central' : sedeRosa, sedeRosa === id(201));
// Efecto del duplicado por tilde sobre la carga (si CP-301 dejó pasar el par)
const par = cuantas(`translate(lower(nombre),'í','i')='planta lurin'`);
if (Number(par) > 1) {
  r = await cargar(['Planta Lurín']);
  const destino = sql(`SELECT s.nombre FROM usuarios u JOIN sedes s ON s.id=u.sede_id WHERE u.numero_documento='${dni}'`);
  check('CP-301', 'Con el par con/sin tilde, la carga respeta la sede escrita «Planta Lurín»', 'Planta Lurín', destino || msj(r) + ' (no se creó)', destino === 'Planta Lurín');
}

// Efecto del par con/sin tilde sobre la carga (CP-301)
if (Number(cuantas(`translate(lower(nombre),'é','e')='almacen inactivo'`)) > 1) {
  r = await cargar(['Almacén Inactivo']);
  const destino = sql(`SELECT s.nombre || CASE WHEN s.activa THEN ' (activa)' ELSE ' (inactiva)' END FROM usuarios u JOIN sedes s ON s.id=u.sede_id WHERE u.numero_documento='${dni}'`);
  check('CP-301', 'La carga con «Almacén Inactivo» (inactiva) no asigna a otra sede', 'fila rechazada', destino ? 'usuario creado en ' + destino : 'fila rechazada', !destino);
}

// CP-308 · edición parcial
r = await api(a, 'PATCH', `/sedes/${lurin.id}`, { ubicacion: 'Nueva dirección' });
check('CP-308', 'PATCH solo ubicación conserva nombre y vigencia', 'Planta Lurín · 2026-01-01 · 2027-12-31', `${r.status} · ${r.body.nombre} · ${r.body.vigenciaDesde} · ${r.body.vigenciaHasta}`, r.body.nombre === 'Planta Lurín' && r.body.vigenciaDesde === '2026-01-01' && r.body.vigenciaHasta === '2027-12-31');
r = await api(a, 'PATCH', `/sedes/${lurin.id}`, { vigenciaHasta: null });
check('CP-308', 'null vacía solo ese campo', 'hasta=null, desde se conserva', `${r.body.vigenciaDesde} / ${r.body.vigenciaHasta}`, r.body.vigenciaHasta === null && r.body.vigenciaDesde === '2026-01-01');
r = await api(a, 'PATCH', `/sedes/${lurin.id}`, { vigenciaHasta: '2025-12-31' });
check('CP-308', 'Fin anterior al inicio ya guardado', '400', msj(r), r.status === 400);
for (const body of [{ nombre: '' }, { nombre: null }]) {
  r = await api(a, 'PATCH', `/sedes/${lurin.id}`, body);
  check('CP-308', `PATCH ${JSON.stringify(body)}`, '400', msj(r), r.status === 400);
}
r = await api(a, 'PATCH', `/sedes/${id(202)}`, { ubicacion: 'x' });
check('CP-308', 'Editar una sede inactiva', '409', msj(r), r.status === 409);

// CP-309 · desactivar y reactivar
r = await api(a, 'PATCH', `/sedes/${id(201)}/desactivar`);
check('CP-309', 'Desactivar una sede con usuarios', '200 · INACTIVA y conserva usuarios', `${r.status} · ${r.body.estado} · usuarios=${r.body.usuarios}`, r.status === 200 && r.body.estado === 'INACTIVA' && r.body.usuarios >= 3);
r = await api(a, 'POST', '/usuarios', nuevo(id(201)));
check('CP-309', 'Recién desactivada, ya no admite usuarios', '400', msj(r), r.status === 400);
r = await api(a, 'PATCH', `/usuarios/${id(103)}/datos`, { nombres: 'Rosa María' });
check('CP-309', 'Un usuario ya asignado se sigue pudiendo editar', '200', msj(r), r.status === 200);
r = await api(a, 'PATCH', `/sedes/${id(201)}/desactivar`);
check('CP-309', 'Desactivar dos veces', '409', msj(r), r.status === 409);
r = await api(a, 'PATCH', `/sedes/${id(201)}/reactivar`);
check('CP-309', 'Reactivar', '200 · ACTIVA', `${r.status} · ${r.body.estado}`, r.status === 200 && r.body.estado === 'ACTIVA');
r = await api(a, 'PATCH', `/sedes/${id(201)}/reactivar`);
check('CP-309', 'Reactivar dos veces', '409', msj(r), r.status === 409);
r = await api(a, 'DELETE', `/sedes/${id(201)}`);
check('CP-309', 'No existe borrado de sedes', '404', r.status, r.status === 404);

// CP-310 · aislamiento y roles
const deA = await lista(a); const deB = await lista(b);
check('CP-310', 'Cada empresa solo lista sus sedes', 'sin cruces', `A ve la de B: ${deA.some((s) => s.id === id(206))} · B ve la Central de A: ${deB.some((s) => s.id === id(201))}`, !deA.some((s) => s.id === id(206)) && !deB.some((s) => s.id === id(201)));
for (const [m, p, body] of [['PATCH', '', { nombre: 'Robada' }], ['PATCH', '/desactivar'], ['PATCH', '/reactivar']]) {
  r = await api(b, m, `/sedes/${id(201)}${p}`, body);
  check('CP-310', `Admin B → ${m} sede de A${p}`, '404', msj(r), r.status === 404);
}
const intacta = sql(`SELECT nombre || '/' || activa FROM sedes WHERE id='${id(201)}'`);
check('CP-310', 'La sede de A quedó intacta', 'Sede Central/true', intacta, intacta === 'Sede Central/true');
for (const [rol, c, status] of [['sin sesión', null, 401], ['supervisor', sup, 403], ['trabajador', trab, 403]]) {
  for (const [m, p, body] of [['GET', '/sedes'], ['POST', '/sedes', { nombre: 'Intruso' }], ['PATCH', `/sedes/${id(201)}/desactivar`]]) {
    r = await api(c, m, p, body);
    check('CP-310', `${rol}: ${m} ${p.replace(id(201), ':id')}`, status, r.status, r.status === status);
  }
}
r = await api(a, 'PATCH', '/sedes/no-es-uuid', { nombre: 'x' });
check('CP-310', 'Id mal formado', '400', r.status, r.status === 400);

// CP-312 · sin número fijo
const antes = (await lista()).length;
const lote = await Promise.all(Array.from({ length: 60 }, (_, i) => crear({ nombre: `Lote ${String(i + 1).padStart(2, '0')}` })));
const despues = (await lista()).length;
check('CP-312', 'Crear 60 sedes más', '60 × 201 y todas listadas', `${lote.filter((x) => x.status === 201).length} × 201 · listado ${antes}→${despues}`, lote.every((x) => x.status === 201) && despues === antes + 60);

// CP-311 · orden alfabético en español (API)
for (const n of ['Ñaña', 'nuñez', 'Ómicron', 'Zeta']) await crear({ nombre: n });
const orden = (await lista()).map((s) => s.nombre).filter((n) => ['Ñaña', 'nuñez', 'Ómicron', 'Zeta'].includes(n)).join(' < ');
check('CP-311', 'Orden en español', 'nuñez < Ñaña < Ómicron < Zeta', orden, orden === 'nuñez < Ñaña < Ómicron < Zeta');

writeFileSync(salida, JSON.stringify(resultados, null, 2));
console.log(`\n${resultados.filter((x) => x.resultado === 'Aprobado').length}/${resultados.length} verificaciones aprobadas`);
