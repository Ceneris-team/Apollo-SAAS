// QA HU-50 R1 · API: alta individual y carga Excel → «Mis capacitaciones» del trabajador nuevo.
// Uso: node verificar_hu50_api.cjs  (API en 3150 con api.cjs y base de preparar.cjs)
const fs = require('fs'), path = require('path');
const apiDir = path.resolve(__dirname, '../../../../apps/api');
const req = require('module').createRequire(path.join(apiDir, 'package.json'));
const ExcelJS = req('exceljs'), officeCrypto = req('officecrypto-tool');
const BASE = process.env.API || 'http://localhost:3150/api';
const EV = path.resolve(__dirname, '../../03_Evidencias/HU50/R2-315c739');
const pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8');
const ids = require('./ids.json');
const NUEVA = 'Hu50!ApiNueva2026x';
const resultados = [], log = [];
const anota = (cp, ok, detalle) => { resultados.push({ cp, ok, detalle }); log.push(`${ok ? 'PASA ' : 'FALLA'} ${cp} · ${detalle}`); };
const enmascara = o => JSON.parse(JSON.stringify(o, (k, v) => /password|clave|archivo|reporte/i.test(k) && typeof v === 'string' ? '***' : v));

async function sesion(usuario, password, subdominio) {
  const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario, password, subdominio }) });
  const cookies = (r.headers.getSetCookie?.() ?? []).map(c => c.split(';')[0]).join('; ');
  const body = await r.json().catch(() => ({}));
  return { status: r.status, body, cookies };
}
async function llamar(s, metodo, ruta, cuerpo, extra = {}) {
  const headers = { cookie: s.cookies, ...(cuerpo && !(cuerpo instanceof FormData) ? { 'content-type': 'application/json' } : {}), ...extra };
  const r = await fetch(`${BASE}${ruta}`, { method: metodo, headers, body: cuerpo instanceof FormData ? cuerpo : cuerpo ? JSON.stringify(cuerpo) : undefined });
  const tipo = r.headers.get('content-type') || '';
  const body = tipo.includes('json') ? await r.json() : Buffer.from(await r.arrayBuffer());
  return { status: r.status, body };
}
// Primer ingreso del trabajador nuevo: temporal → cambio de contraseña → sesión normal.
async function primerIngreso(usuario, temporal, subdominio) {
  let s = await sesion(usuario, temporal, subdominio);
  if (s.status !== 200 && s.status !== 201) return { error: `login ${s.status} ${JSON.stringify(s.body)}` };
  const c = await llamar(s, 'POST', '/auth/cambiar-password', { passwordActual: temporal, passwordNueva: NUEVA });
  if (c.status >= 300) return { error: `cambiar-password ${c.status} ${JSON.stringify(c.body)}` };
  s = await sesion(usuario, NUEVA, subdominio);
  return s;
}
const misCaps = async s => (await llamar(s, 'GET', '/mis-capacitaciones')).body;
const titulos = mc => (mc.capacitaciones ?? []).map(i => i.titulo).sort();
const igual = (a, b) => JSON.stringify([...a].sort()) === JSON.stringify([...b].sort());
let dni = 50500000 + (Date.now() % 90000);
const alta = (admin, extra) => llamar(admin, 'POST', '/usuarios', { nombres: 'Trabajador', apellidos: 'Nuevo QA', tipoDocumento: 'DNI', numeroDocumento: String(++dni), rol: 'TRABAJADOR', sedeId: ids.sede.A, areaId: ids.area.A, ...extra });

(async () => {
  const salida = {};
  const admin = await sesion('hu50.admin', pass, 'qa-hu50-a');
  const adminB = await sesion('hu50.adminb', pass, 'qa-hu50-b');
  log.push(`Login admin A: ${admin.status} · admin B: ${adminB.status}`);

  // Precondición HU-49: la matriz tiene las asignaciones del fixture.
  const matriz = await llamar(admin, 'GET', '/capacitaciones/matriz-puestos');
  salida.matriz = matriz.body;
  const op = matriz.body.puestos?.find(p => p.id === ids.P.operario);
  anota('PRE-HU49', matriz.status === 200 && op && igual(op.obligatorias, [ids.C.bloqueo, ids.C.epp]),
    `GET matriz ${matriz.status}; Operario de planta → ${op?.obligatorias?.length} cursos publicados en la matriz (el borrador no se lista)`);

  // CP-922/923 · CA1: alta individual con puesto Operario de planta.
  const r1 = await alta(admin, { usuario: 'hu50.nuevo.operario', puestoId: ids.P.operario });
  salida.altaOperario = enmascara(r1);
  const s1 = await primerIngreso('hu50.nuevo.operario', r1.body.passwordTemporal, 'qa-hu50-a');
  const mc1 = s1.error ? { error: s1.error } : await misCaps(s1);
  salida.misCapsOperario = mc1;
  const esperados1 = ['QA HU50 Bloqueo y etiquetado', 'QA HU50 Uso de EPP'];
  anota('CP-923', r1.status === 201 && igual(titulos(mc1), esperados1),
    `POST /usuarios ${r1.status} · GET /mis-capacitaciones → ${JSON.stringify(titulos(mc1))} (esperado ${JSON.stringify(esperados1)}) · puesto=${mc1.trabajador?.puesto}`);
  const epp = (mc1.capacitaciones ?? []).find(i => i.titulo === 'QA HU50 Uso de EPP');
  anota('CP-922', epp?.fechaLimite === '2027-03-31' && epp?.estado === 'PENDIENTE',
    `Curso EPP heredado con fechaLimite=${epp?.fechaLimite}, estado=${epp?.estado}, diasRestantes=${epp?.diasRestantes}`);
  anota('CP-925', !titulos(mc1).includes('QA HU50 Curso en borrador') && !titulos(mc1).includes('QA HU50 Curso sin puesto'),
    'El curso en borrador asignado al puesto y el curso sin puesto no aparecen');

  // CP-924 · puesto sin cursos en la matriz.
  const r2 = await alta(admin, { usuario: 'hu50.nuevo.almacen', puestoId: ids.P.almacenero });
  const s2 = await primerIngreso('hu50.nuevo.almacen', r2.body.passwordTemporal, 'qa-hu50-a');
  const mc2 = s2.error ? { error: s2.error } : await misCaps(s2);
  salida.misCapsAlmacenero = mc2;
  anota('CP-924', r2.status === 201 && titulos(mc2).length === 0 && mc2.sinPuesto === false,
    `Almacenero: ${titulos(mc2).length} cursos, sinPuesto=${mc2.sinPuesto}, puesto=${mc2.trabajador?.puesto}`);

  // CP-926 · fecha límite de la matriz ya pasada (10/12/2026) para un trabajador que entra el 21/12/2026.
  const r3 = await alta(admin, { usuario: 'hu50.nuevo.electricista', areaId: ids.area.A2, puestoId: ids.P.electricista });
  const s3 = await primerIngreso('hu50.nuevo.electricista', r3.body.passwordTemporal, 'qa-hu50-a');
  const mc3 = s3.error ? { error: s3.error } : await misCaps(s3);
  salida.misCapsElectricista = mc3;
  const el = (mc3.capacitaciones ?? [])[0];
  const naceVencido = el && el.diasRestantes !== null && el.diasRestantes < 0;
  anota('CP-926', el && !naceVencido,
    `Electricista dado de alta hoy (${mc3.hoy}): curso «${el?.titulo}» fechaLimite=${el?.fechaLimite}, diasRestantes=${el?.diasRestantes}, urgencia=${el?.urgencia}, resumen.proximoVencimiento=${JSON.stringify(mc3.resumen?.proximoVencimiento ?? null)}`);

  // CP-927 · supervisor con puesto (decisión: solo se registra lo que pasa).
  const r4 = await alta(admin, { usuario: 'hu50.nuevo.supervisor', rol: 'SUPERVISOR', areaId: ids.area.A2, puestoId: ids.P.mecanico });
  const s4 = await primerIngreso('hu50.nuevo.supervisor', r4.body.passwordTemporal, 'qa-hu50-a');
  const mc4 = s4.error ? { error: s4.error } : await llamar(s4, 'GET', '/mis-capacitaciones');
  salida.misCapsSupervisor = mc4;
  anota('CP-927', r4.status === 201, `Supervisor con puesto Mecánico: alta ${r4.status}; GET /mis-capacitaciones → ${mc4.status} ${JSON.stringify(mc4.body?.capacitaciones ? titulos(mc4.body) : mc4.body?.message ?? mc4.body)} (solo informativo)`);

  // Bordes de alta: sin puesto, puesto inactivo, puesto de otra empresa.
  const sinPuesto = await alta(admin, { usuario: 'hu50.sin.puesto' });
  const inactivo = await alta(admin, { usuario: 'hu50.puesto.inactivo', puestoId: ids.P.inactivo });
  const ajeno = await alta(admin, { usuario: 'hu50.puesto.ajeno', puestoId: ids.P.operarioB });
  salida.bordesAlta = { sinPuesto, inactivo, ajeno };
  anota('CP-922b', sinPuesto.status === 400 && inactivo.status === 400 && ajeno.status === 400,
    `Sin puesto ${sinPuesto.status} «${[].concat(sinPuesto.body.message)}» · inactivo ${inactivo.status} «${inactivo.body.message}» · de otra empresa ${ajeno.status} «${ajeno.body.message}»`);

  // CA2 · carga Excel desde la plantilla real.
  const plantilla = await llamar(admin, 'GET', '/usuarios/carga/plantilla');
  const libro = new ExcelJS.Workbook(); await libro.xlsx.load(plantilla.body);
  const hoja = libro.getWorksheet('Usuarios') ?? libro.worksheets[0];
  const cab = hoja.getRow(1).values.slice(1).map(String);
  const filaExcel = (o) => { const vals = cab.map(t => ({ 'Nombres': o.n, 'Apellidos': o.a, 'Tipo de documento': 'DNI', 'Número de documento': String(++dni), 'Rol': o.rol ?? 'Trabajador', 'Sede': 'Sede Principal QA', 'Área': o.area, 'Puesto': o.puesto, 'Usuario (opcional)': o.u, 'Correo (opcional)': '' })[t] ?? ''); hoja.addRow(vals); };
  const filasCA2 = [
    { n: 'Excel', a: 'Operario Uno', area: 'Operaciones', puesto: 'Operario de planta', u: 'hu50.xls.op1' },
    { n: 'Excel', a: 'Operario Dos', area: 'operaciones', puesto: 'operario de PLANTA', u: 'hu50.xls.op2' },      // CP-931 mayúsculas
    { n: 'Excel', a: 'Mecanico Uno', area: 'Mantenimiento', puesto: 'MECANICO', u: 'hu50.xls.mec' },               // CP-931 sin tilde
    { n: 'Excel', a: 'Electricista', area: 'Mantenimiento', puesto: 'Electricista', u: 'hu50.xls.ele' },
    { n: 'Excel', a: 'Puesto Inactivo', area: 'Operaciones', puesto: 'Puesto inactivo QA', u: 'hu50.xls.inac' }, // CP-930 error
    { n: 'Excel', a: 'Puesto Inexistente', area: 'Operaciones', puesto: 'Soldador', u: 'hu50.xls.noexiste' },     // CP-930 error
  ];
  filasCA2.forEach(filaExcel);
  const buf = Buffer.from(await libro.xlsx.writeBuffer());
  fs.writeFileSync(path.join(EV, 'api-carga-ca2.xlsx'), buf);
  const fd = new FormData(); fd.append('archivo', new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), 'carga-hu50.xlsx');
  const carga = await llamar(admin, 'POST', '/usuarios/carga', fd);
  salida.cargaCA2 = enmascara(carga);
  const claves = {};
  if (carga.body.contrasenas) {
    const plano = await officeCrypto.decrypt(Buffer.from(carga.body.contrasenas.archivo, 'base64'), { password: carga.body.contrasenas.clave });
    const lb = new ExcelJS.Workbook(); await lb.xlsx.load(plano);
    const h = lb.worksheets[0]; const c = Array.from(h.getRow(1).values, v => String(v ?? "").toLowerCase());
    const iu = c.findIndex(t => t.startsWith('usuario')), ip = c.findIndex(t => t.includes('contrase'));
    h.eachRow((row, n) => { if (n > 1) claves[String(row.getCell(iu).text)] = String(row.getCell(ip).text); });
  }
  anota('CP-929', carga.status === 200 && carga.body.creados === 4 && carga.body.conError === 2,
    `POST /usuarios/carga ${carga.status}: totalFilas=${carga.body.totalFilas}, creados=${carga.body.creados}, conError=${carga.body.conError}; no creadas: ${JSON.stringify((carga.body.noCreadas ?? []).map(f => `fila ${f.fila}: ${f.motivo}`))}`);
  const esperadoPorUsuario = { 'hu50.xls.op1': esperados1, 'hu50.xls.op2': esperados1, 'hu50.xls.mec': ['QA HU50 Izaje de cargas'], 'hu50.xls.ele': ['QA HU50 Trabajo eléctrico seguro'] };
  salida.misCapsExcel = {};
  for (const [u, esp] of Object.entries(esperadoPorUsuario)) {
    const s = claves[u] ? await primerIngreso(u, claves[u], 'qa-hu50-a') : { error: 'sin contraseña en el Excel cifrado' };
    const mc = s.error ? { error: s.error } : await misCaps(s);
    salida.misCapsExcel[u] = { puesto: mc.trabajador?.puesto, titulos: titulos(mc), error: mc.error };
    const cp = u === 'hu50.xls.op1' ? 'CP-928' : u === 'hu50.xls.op2' || u === 'hu50.xls.mec' ? 'CP-931' : 'CP-928';
    anota(cp, igual(titulos(mc), esp), `${u} (puesto ${mc.trabajador?.puesto ?? '—'}) → ${JSON.stringify(titulos(mc))} (esperado ${JSON.stringify(esp)})${mc.error ? ' · ' + mc.error : ''}`);
  }
  { const s = await sesion('hu50.xls.ele', NUEVA, 'qa-hu50-a'); const mc = await misCaps(s); salida.misCapsExcelElectricista = mc; const c = (mc.capacitaciones ?? [])[0];
    anota('CP-926', !!c && c.urgencia !== 'VENCIDA' && !(c.diasRestantes < 0), `Electricista importado por Excel hoy (${mc.hoy}): curso «${c?.titulo}» fechaLimite=${c?.fechaLimite}, diasRestantes=${c?.diasRestantes}, urgencia=${c?.urgencia}`); }
  anota('CP-930', !Object.keys(claves).includes('hu50.xls.inac') && !Object.keys(claves).includes('hu50.xls.noexiste'),
    'Las filas rechazadas (puesto inactivo y puesto inexistente) no crean usuario ni contraseña');

  // CP-932 · Excel de 200 filas con el mismo puesto.
  const libro2 = new ExcelJS.Workbook(); await libro2.xlsx.load(plantilla.body);
  const h2 = libro2.getWorksheet('Usuarios') ?? libro2.worksheets[0];
  for (let i = 1; i <= 200; i++) h2.addRow(cab.map(t => ({ 'Nombres': 'Masivo', 'Apellidos': `Operario ${i}`, 'Tipo de documento': 'DNI', 'Número de documento': String(++dni), 'Rol': 'Trabajador', 'Sede': 'Sede Principal QA', 'Área': 'Operaciones', 'Puesto': 'Operario de planta', 'Usuario (opcional)': `hu50.masivo.${i}` })[t] ?? ''));
  const buf2 = Buffer.from(await libro2.xlsx.writeBuffer());
  const fd2 = new FormData(); fd2.append('archivo', new Blob([buf2]), 'masivo-hu50.xlsx');
  const t0 = Date.now(); const masivo = await llamar(admin, 'POST', '/usuarios/carga', fd2); const ms = Date.now() - t0;
  const claves2 = {};
  if (masivo.body.contrasenas) {
    const plano = await officeCrypto.decrypt(Buffer.from(masivo.body.contrasenas.archivo, 'base64'), { password: masivo.body.contrasenas.clave });
    const lb = new ExcelJS.Workbook(); await lb.xlsx.load(plano); const h = lb.worksheets[0]; const c = Array.from(h.getRow(1).values, v => String(v ?? "").toLowerCase());
    const iu = c.findIndex(t => t.startsWith('usuario')), ip = c.findIndex(t => t.includes('contrase'));
    h.eachRow((row, n) => { if (n > 1) claves2[String(row.getCell(iu).text)] = String(row.getCell(ip).text); });
  }
  const muestra = ['hu50.masivo.1', 'hu50.masivo.100', 'hu50.masivo.200'];
  const okMuestra = [];
  for (const u of muestra) { const s = await primerIngreso(u, claves2[u], 'qa-hu50-a'); const mc = s.error ? {} : await misCaps(s); okMuestra.push(`${u}: ${JSON.stringify(titulos(mc))}`); if (!igual(titulos(mc), esperados1)) okMuestra.ok = false; }
  anota('CP-932', masivo.status === 200 && masivo.body.creados === 200 && okMuestra.ok !== false,
    `200 filas en ${ms} ms: creados=${masivo.body.creados}; muestra → ${okMuestra.join(' | ')}`);

  // CP-933 · asignación dinámica: se agrega un curso al puesto Almacenero DESPUÉS del alta.
  const put = await llamar(admin, 'PUT', '/capacitaciones/matriz-puestos', { cambios: [{ puestoId: ids.P.almacenero, capacitacionId: ids.C.sinPuesto, obligatoria: true }] });
  const s2b = await sesion('hu50.nuevo.almacen', NUEVA, 'qa-hu50-a');
  const mc2b = await misCaps(s2b);
  anota('CP-933', put.status < 300 && igual(titulos(mc2b), ['QA HU50 Curso sin puesto']),
    `PUT matriz ${put.status}; el almacenero creado antes ahora ve ${JSON.stringify(titulos(mc2b))}`);

  // CP-934 · aislamiento: puesto homónimo en la empresa B.
  const rb = await llamar(adminB, 'POST', '/usuarios', { nombres: 'Trabajador', apellidos: 'Empresa B', tipoDocumento: 'DNI', numeroDocumento: String(++dni), usuario: 'hu50.nuevo.b', rol: 'TRABAJADOR', sedeId: ids.sede.B, areaId: ids.area.B, puestoId: ids.P.operarioB });
  const sb = await primerIngreso('hu50.nuevo.b', rb.body.passwordTemporal, 'qa-hu50-b');
  const mcb = sb.error ? { error: sb.error } : await misCaps(sb);
  salida.misCapsEmpresaB = mcb;
  anota('CP-934', rb.status === 201 && igual(titulos(mcb), ['QA HU50 Curso solo empresa B']) && !titulos(mc1).includes('QA HU50 Curso solo empresa B'),
    `Empresa B, puesto homónimo «Operario de planta» → ${JSON.stringify(titulos(mcb))}; el operario de A no ve el curso de B`);

  fs.writeFileSync(path.join(EV, 'api-respuestas.json'), JSON.stringify(salida, null, 2));
  fs.writeFileSync(path.join(EV, 'api-resultados.json'), JSON.stringify(resultados, null, 2));
  const txt = `$ node qa/apollo/scripts/hu50-r2/verificar_hu50_api.cjs   (API ${BASE}, fix/def-191-hu50 315c739, ${new Date().toISOString()})\n\n` + log.join('\n') + `\n\nTotal: ${resultados.filter(r => r.ok).length}/${resultados.length} pasan`;
  fs.writeFileSync(path.join(EV, 'api-consola.txt'), txt);
  console.log(txt);
})().catch(e => { console.error(e); process.exit(1); });
