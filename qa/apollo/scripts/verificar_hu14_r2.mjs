// QA HU-14 (APO-68) ronda 2 · re-testing de DEF-29 en la carga Excel y CP-407 (edición, renombrado, concurrencia,
// aislamiento del nombre por empresa) + regresión de áreas (HU-15). Fixture preparar_hu14_fixture.sql recién cargado.
// Uso: QA_BD=apo68_hu14_r2 node qa/apollo/scripts/verificar_hu14_r2.mjs <baseUrl> <salida.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const [base = 'http://127.0.0.1:3120', salida = 'hu14-r2.json'] = process.argv.slice(2);
const BD = process.env.QA_BD ?? 'apo68_hu14_r2';
const ExcelJS = createRequire(resolve('apps/api/package.json'))('exceljs');
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const id = (n) => `68680000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', BD, '-At', '-c', q], { encoding: 'utf8' }).trim();
async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, subdominio }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const esForm = body instanceof FormData;
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie && { Cookie: cookie }), ...(body && !esForm && { 'Content-Type': 'application/json' }) }, body: body && (esForm ? body : JSON.stringify(body)) });
  const t = await r.text(); let json; try { json = JSON.parse(t); } catch { json = t; }
  return { status: r.status, body: json };
}
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const msj = (r) => `${r.status} ${[].concat(r.body?.message ?? '').join(' | ')}`.trim();
const a = await login('hu14.admin.a', 'qa-hu14-a');
const b = await login('hu14.admin.b', 'qa-hu14-b');
const crear = (body, c = a) => api(c, 'POST', '/sedes', body);
let dni = 68500000;
async function cargar(filas) {
  const libro = new ExcelJS.Workbook(); const h = libro.addWorksheet('Usuarios');
  h.addRow(['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', 'Rol', 'Sede', 'Área', 'Puesto']);
  for (const s of filas) h.addRow(['CargaR2', 'QA', 'DNI', String(++dni), 'Trabajador', s, 'Operaciones', 'Operario']);
  const f = new FormData(); f.set('archivo', new Blob([await libro.xlsx.writeBuffer()]), 'usuarios.xlsx');
  return api(a, 'POST', '/usuarios/carga', f);
}
const sedeDe = (doc) => sql(`SELECT coalesce((SELECT s.nombre FROM usuarios u JOIN sedes s ON s.id=u.sede_id WHERE u.numero_documento='${doc}'),'(no creado)')`);

// CP-301 · re-testing con los mismos datos de R1
let r = await crear({ nombre: 'Planta Lurín', ubicacion: 'Antigua Panamericana Sur km 40' });
check('CP-301', 'Crear «Planta Lurín»', '201', r.status, r.status === 201);
const lurin = r.body;
for (const n of ['Planta Lurin', 'PLANTA LURIN', 'planta  lurín ', 'Planta Lurín']) {
  r = await crear({ nombre: n });
  check('CP-301', `Duplicado «${JSON.stringify(n).slice(1, -1)}»`, '409 con mensaje', msj(r), r.status === 409);
}
check('CP-301', 'En la base queda una sola sede «planta lurin»', '1', sql(`SELECT count(*) FROM sedes WHERE empresa_id='${id(1)}' AND clave_catalogo(nombre)='planta lurin'`), sql(`SELECT count(*) FROM sedes WHERE empresa_id='${id(1)}' AND clave_catalogo(nombre)='planta lurin'`) === '1');
r = await cargar(['planta lurin', 'PLANTA LURÍN', 'Almacen Inactivo']);
check('CP-301', 'Carga Excel «planta lurin» → asigna a «Planta Lurín»', 'Planta Lurín', sedeDe(dni - 2), sedeDe(dni - 2) === 'Planta Lurín');
check('CP-301', 'Carga Excel «PLANTA LURÍN» → asigna a «Planta Lurín»', 'Planta Lurín', sedeDe(dni - 1), sedeDe(dni - 1) === 'Planta Lurín');
check('CP-301', 'Carga Excel «Almacen Inactivo» (sin tilde, inactiva) → fila rechazada', '(no creado)', sedeDe(dni), sedeDe(dni) === '(no creado)');

// CP-407 · edición y renombrado
r = await api(a, 'PATCH', `/sedes/${lurin.id}`, { nombre: 'Planta Lurín', ubicacion: 'Km 40' });
check('CP-407', 'Editar la sede conservando su propio nombre', '200', msj(r), r.status === 200);
r = await api(a, 'PATCH', `/sedes/${lurin.id}`, { nombre: 'PLANTA LURIN' });
check('CP-407', 'Renombrar la sede a su propia variante (mayúsculas/sin tilde)', '200', `${msj(r)} «${r.body?.nombre}»`, r.status === 200);
await api(a, 'PATCH', `/sedes/${lurin.id}`, { nombre: 'Planta Lurín' });
r = await api(a, 'PATCH', `/sedes/${id(201)}`, { nombre: 'planta lurin' });
check('CP-407', 'Renombrar otra sede («Sede Central») a «planta lurin»', '409', msj(r), r.status === 409);
r = await crear({ nombre: 'Sede 100%' }); const r2 = await crear({ nombre: 'Sede 1000' });
check('CP-407', '«%» ya no es comodín: «Sede 100%» y «Sede 1000» conviven', '201 · 201', `${r.status} · ${r2.status}`, r.status === 201 && r2.status === 201);
r = await crear({ nombre: 'Ab_1' }); const r3 = await crear({ nombre: 'Abc1' });
check('CP-407', '«_» ya no es comodín: «Ab_1» y «Abc1» conviven', '201 · 201', `${r.status} · ${r3.status}`, r.status === 201 && r3.status === 201);
r = await crear({ nombre: 'Ñaña' }); const r4 = await crear({ nombre: 'Nana' });
check('CP-407', 'La ñ se compara como n: «Nana» tras «Ñaña»', '201 · 409', `${r.status} · ${msj(r4)}`, r.status === 201 && r4.status === 409);
// Concurrencia: 8 altas a la vez con variantes del mismo nombre
const vars = ['Sede Paralela', 'Sede Parálela', 'SEDE PARALELA', 'sede paralela', 'Sede  Paralela', 'Sédé Paralela', 'Sede Paralelá', 'SEDE PARALELÁ'];
const rs = await Promise.all(vars.map((n) => crear({ nombre: n })));
const cuenta = (s) => rs.filter((x) => x.status === s).length;
check('CP-407', '8 altas simultáneas con variantes del mismo nombre', '1×201 · 7×409 · 0×500', rs.map((x) => x.status).join(','), cuenta(201) === 1 && cuenta(409) === 7);
check('CP-407', 'En la base queda una sola «sede paralela»', '1', sql(`SELECT count(*) FROM sedes WHERE empresa_id='${id(1)}' AND clave_catalogo(nombre)='sede paralela'`), sql(`SELECT count(*) FROM sedes WHERE empresa_id='${id(1)}' AND clave_catalogo(nombre)='sede paralela'`) === '1');
// Aislamiento: el nombre es único por empresa
r = await crear({ nombre: 'Planta Lurin' }, b);
check('CP-310', 'Empresa B puede usar «Planta Lurin» aunque A tenga «Planta Lurín»', '201', msj(r), r.status === 201);
r = await crear({ nombre: 'PLANTA LURÍN' }, b);
check('CP-310', 'Empresa B: su propio duplicado sí se rechaza', '409', msj(r), r.status === 409);
// Regresión HU-15 (OBS-50 → DEF-30): áreas
r = await api(a, 'POST', '/areas', { nombre: 'Producción' }); const r5 = await api(a, 'POST', '/areas', { nombre: 'Produccion' });
check('REG-HU15', 'Áreas: «Produccion» tras «Producción»', '201 · 409', `${r.status} · ${msj(r5)}`, r.status === 201 && r5.status === 409);

const ok = resultados.filter((x) => x.resultado === 'Aprobado').length;
console.log(`\n${ok}/${resultados.length} verificaciones aprobadas`);
writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), resultados }, null, 2));
