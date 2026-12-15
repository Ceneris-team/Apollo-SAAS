// QA HU-15 (APO-73) ronda 3 · DEF-31 en el cambio de puesto (individual y masivo): sede, área o puesto destino
// eliminados mientras se guarda → 400 con motivo, nunca 500. Commit dev 394b328 (arreglo 8a711b4).
// Uso: QA_BD=<base> node qa/apollo/scripts/verificar_hu15_r3.mjs <baseUrl> <salida.json>  (fixture preparar_hu15_fixture.sql cargado)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3120', salida = 'hu15-r3.json'] = process.argv.slice(2);
const BD = process.env.QA_BD ?? 'apo73_hu15_r3';
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const id = (n) => `73730000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', BD, '-At', '-c', q], { encoding: 'utf8' }).trim();
const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'hu15.admin.a', password: PASS, subdominio: 'qa-hu15-a' }) });
const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
async function api(method, path, body) {
  const x = await fetch(`${base}/api${path}`, { method, headers: { Cookie: cookie, ...(body && { 'Content-Type': 'application/json' }) }, body: body && JSON.stringify(body) });
  const t = await x.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: x.status, body: j };
}
const resultados = [];
const check = (cp, nombre, esperado, obtenido, ok) => { resultados.push({ cp, nombre, esperado: String(esperado), obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`); };
const msj = (x) => `${x.status} ${[].concat(x.body?.message ?? '').join(' | ')}`.trim();
const OPER = id(11), SEDE = id(201), VIG = id(24);
const s = Date.now().toString(36).slice(-4);
let dni = 75000000 + ((Date.now() / 1000) | 0) % 40000 * 100;
const nuevoUsuario = async () => { ++dni; const x = await api('POST', '/usuarios', { nombres: 'R3', apellidos: `QA ${dni}`, tipoDocumento: 'DNI', numeroDocumento: String(dni), usuario: `hu15.r3.${dni}`, rol: 'TRABAJADOR', sedeId: SEDE, areaId: OPER, puestoId: VIG }); return x.body.usuario.id; };
const trabajadores = [await nuevoUsuario(), await nuevoUsuario(), await nuevoUsuario()];
const crearSede = async (n) => (await api('POST', '/sedes', { nombre: n })).body.id;
// La API no elimina sedes (HU-14 solo desactiva): se borra por SQL para simular la carrera del DEF-31.
const borrarSede = async (sid) => { try { sql(`DELETE FROM sedes WHERE id='${sid}'`); return { status: 204, body: {} }; } catch { return { status: 409, body: {} }; } };
const crearArea = async (n) => (await api('POST', '/areas', { nombre: n })).body.id;
const crearPuesto = async (n, areaId) => (await api('POST', '/puestos', { nombre: n, areaId })).body.id;
const restaurar = () => api('PATCH', '/usuarios/puesto', { usuarioIds: trabajadores, sedeId: SEDE, areaId: OPER, puestoId: VIG });

// Camino feliz (sanity): individual y masivo a un destino vigente
let p = await crearPuesto(`Destino ok ${s}`, OPER);
let x = await api('PATCH', `/usuarios/${trabajadores[0]}/puesto`, { sedeId: SEDE, areaId: OPER, puestoId: p });
check('CP-329', 'Cambio individual a destino vigente', '200', x.status, x.status === 200);
x = await api('PATCH', '/usuarios/puesto', { usuarioIds: trabajadores, sedeId: SEDE, areaId: OPER, puestoId: p });
check('CP-329', 'Cambio masivo (3 usuarios) a destino vigente', '200', x.status, x.status === 200);
await restaurar();

// Destino ya eliminado (secuencial): 400 con el motivo exacto
const pE = await crearPuesto(`Puesto elim ${s}`, OPER); await api('DELETE', `/puestos/${pE}`);
const aE = await crearArea(`Area elim ${s}`); const pA = await crearPuesto(`P en area elim ${s}`, aE); await api('DELETE', `/puestos/${pA}`); await api('DELETE', `/areas/${aE}`);
const sE = await crearSede(`Sede elim ${s}`); await borrarSede(sE);
for (const [tipo, dest, re] of [['puesto', { sedeId: SEDE, areaId: OPER, puestoId: pE }, /puesto.*no existe/i], ['área', { sedeId: SEDE, areaId: aE, puestoId: VIG }, /(área|puesto).*no existe/i], ['sede', { sedeId: sE, areaId: OPER, puestoId: VIG }, /sede.*no existe/i]]) {
  x = await api('PATCH', `/usuarios/${trabajadores[0]}/puesto`, dest); check('CP-329', `Individual · ${tipo} destino ya eliminado`, '400 «no existe»', msj(x), x.status === 400 && re.test(msj(x)));
  x = await api('PATCH', '/usuarios/puesto', { usuarioIds: trabajadores, ...dest }); check('CP-329', `Masivo · ${tipo} destino ya eliminado`, '400 «no existe»', msj(x), x.status === 400 && re.test(msj(x)));
}

// Carreras: el destino se elimina a la vez que se guarda el cambio
const N = 12;
async function carreras(etiqueta, masivo, tipo) {
  const cuenta = {}; let c500 = 0, mal = 0;
  for (let i = 0; i < N; i++) {
    let dest, borrar;
    if (tipo === 'puesto') { const pp = await crearPuesto(`C ${tipo} ${s} ${i}`, OPER); dest = { sedeId: SEDE, areaId: OPER, puestoId: pp }; borrar = () => api('DELETE', `/puestos/${pp}`); }
    else if (tipo === 'sede') { const ss = await crearSede(`C sede ${s} ${i}`); dest = { sedeId: ss, areaId: OPER, puestoId: VIG }; borrar = () => borrarSede(ss); }
    else { const aa = await crearArea(`C area ${s} ${i}`); const pp = await crearPuesto(`C pa ${s} ${i}`, aa); dest = { sedeId: SEDE, areaId: aa, puestoId: pp }; borrar = async () => { const d1 = await api('DELETE', `/puestos/${pp}`); const d2 = await api('DELETE', `/areas/${aa}`); return { status: `${d1.status}+${d2.status}`, body: {} }; }; }
    const cambio = masivo ? api('PATCH', '/usuarios/puesto', { usuarioIds: trabajadores, ...dest }) : api('PATCH', `/usuarios/${trabajadores[0]}/puesto`, dest);
    const [a, b] = await Promise.all([cambio, borrar()]);
    const k = `cambio ${a.status} / borrar ${b.status}`; cuenta[k] = (cuenta[k] ?? 0) + 1;
    if (a.status >= 500 || String(b.status).split('+').some((v) => Number(v) >= 500)) c500++;
    if (a.status === 400 && !/no existe/i.test(msj(a))) mal++;
    await restaurar();
  }
  check('CP-329', `${N} carreras · ${etiqueta} · se elimina el ${tipo} destino`, 'sin 500; 400 con motivo', `${JSON.stringify(cuenta)} · con 500: ${c500} · 400 sin motivo: ${mal}`, c500 === 0 && mal === 0);
}
for (const tipo of ['puesto', 'sede', 'área']) { await carreras('individual', false, tipo === 'área' ? 'area' : tipo); await carreras('masivo (3 usuarios)', true, tipo === 'área' ? 'area' : tipo); }
const huer = sql(`SELECT count(*) FROM usuarios u LEFT JOIN puestos p ON p.id=u.puesto_id WHERE u.puesto_id IS NOT NULL AND p.id IS NULL`);
check('CP-329', 'Sin trabajadores con puesto huérfano', '0', huer, huer === '0');
const ok = resultados.filter((z) => z.resultado === 'Aprobado').length;
console.log(`\n${ok}/${resultados.length} verificaciones aprobadas`);
writeFileSync(salida, JSON.stringify({ base, bd: BD, fecha: new Date().toISOString(), resultados }, null, 2));
