// QA HU-50 R3 · CP-1144 (alcance del supervisor), CP-1145 (bordes de hora y de plazo) y CP-1146 (PDF «Solo vencidas»).
// Usa las altas de retest-plazo.cjs. Hora de ingreso fijada en la base (creado_en, UTC).
const fs = require('fs'), path = require('path'), cp = require('child_process');
const EV = path.resolve(__dirname, '../../03_Evidencias/HU50/R3-e6208538');
const BASE = 'http://localhost:3150/api', pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8'), ids = require('./ids.json');
const NUEVA = 'Hu50!ApiNueva2026x', log = [], res = [];
const psql = sql => cp.execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu50_r3', '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql, encoding: 'utf8' }).trim();
const anota = (cp, ok, d) => { res.push({ cp, ok: !!ok, d }); log.push(`${ok ? 'PASA ' : 'FALLA'} ${cp} · ${d}`); };
async function sesion(usuario, password) { const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario, password, subdominio: 'qa-hu50-a' }) }); if (!r.ok) throw Error(`login ${usuario} ${r.status}`); return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; '); }
async function ll(cookie, m, ruta, b) { const r = await fetch(BASE + ruta, { method: m, headers: { cookie, ...(b && { 'content-type': 'application/json' }) }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json().catch(() => ({})) }; }
const id = n => `50500000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lima = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(d);
const HOY = lima(new Date()), AYER = lima(new Date(Date.now() - 864e5));
let dni = 50800000 + Date.now() % 90000, n = 1100;
(async () => {
  const admin = await sesion('hu50.admin', pass), sup = await sesion('hu50.sup', pass);
  const todas = async (c, estado = '') => { const o = []; for (let p = 1; ; p++) { const r = await ll(c, 'GET', `/espacios/reportes?pagina=${p}${estado}`); if (r.status !== 200) throw Error(`reportes ${r.status}`); o.push(...r.body.items); if (r.body.items.length < 25) return o; } };
  const f = x => `${x?.fechaLimite ?? 'sin fecha'}/${x?.urgencia ?? 'sin urgencia'}`;
  // plazoMatriz / plazoCurso / directa: cómo le llega el curso al trabajador
  async function caso(cp, clave, { plazo, ingreso, via = 'matriz', area = 'A', espera }) {
    const puesto = id(n++), curso = id(n++), t = `QA HU50 R3 ${clave}`;
    psql(`INSERT INTO puestos (id,empresa_id,area_id,nombre,activo) VALUES ('${puesto}','${ids.A}','${ids.area[area]}','QA R3 ${clave}',true);
      INSERT INTO capacitaciones (id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado,publicada_en,publicada_por_id,fecha_limite) VALUES ('${curso}','${ids.A}','${ids.U.admin}','${t}','Curso QA HU-50 ronda 3','Seguridad',20,3,'PUBLISHED',now(),'${ids.U.admin}',${via === 'matriz' ? 'NULL' : `'${plazo}'`});`);
    if (via !== 'directa') psql(`INSERT INTO asignaciones_capacitacion (id,capacitacion_id,puesto_id,fecha_limite,asignado_por_id) VALUES (gen_random_uuid(),'${curso}','${puesto}',${via === 'matriz' ? `'${plazo}'` : 'NULL'},'${ids.U.admin}');`);
    const usuario = `hu50.r3.${clave.toLowerCase().replace(/[^a-z0-9]+/g, '')}`;
    const a = await ll(admin, 'POST', '/usuarios', { nombres: 'Ronda3', apellidos: clave, tipoDocumento: 'DNI', numeroDocumento: String(++dni), usuario, rol: 'TRABAJADOR', sedeId: ids.sede.A, areaId: ids.area[area], puestoId: puesto });
    if (a.status !== 201) throw Error(`alta ${a.status} ${JSON.stringify(a.body)}`);
    if (via === 'directa') psql(`INSERT INTO asignaciones_trabajador (empresa_id,capacitacion_id,usuario_id,creado_en) SELECT empresa_id,'${curso}',id,now() FROM usuarios WHERE usuario='${usuario}'`);
    if (ingreso) psql(`UPDATE usuarios SET creado_en='${ingreso}' WHERE usuario='${usuario}'`);
    const c1 = await sesion(usuario, a.body.passwordTemporal);
    await ll(c1, 'POST', '/auth/cambiar-password', { passwordActual: a.body.passwordTemporal, passwordNueva: NUEVA });
    const m = (await ll(await sesion(usuario, NUEVA), 'GET', '/mis-capacitaciones')).body.capacitaciones.find(x => x.titulo === t);
    const r = (await todas(admin)).find(x => x.capacitacion === t), v = (await todas(admin, '&estado=VENCIDA')).some(x => x.capacitacion === t);
    const vencida = m?.urgencia === 'VENCIDA';
    anota(cp, m && r && m.fechaLimite === r.fechaLimite && m.urgencia === r.urgencia && v === vencida && (m.fechaLimite ?? null) === espera.fecha && vencida === espera.vencida,
      `${clave}: trabajador=${f(m)} · reporte=${f(r)} · «Solo vencidas»=${v ? 'sí' : 'no'} (esperado ${espera.fecha ?? 'sin fecha'}, ${espera.vencida ? 'vencida' : 'no vencida'})`);
  }
  log.push(`Hoy en Perú: ${HOY}`);
  // La hora de alta real se guarda en UTC (base de la conversión del arreglo).
  const dif = Number(psql(`SELECT round(extract(epoch FROM ((now() AT TIME ZONE 'UTC') - max(creado_en)))/60) FROM usuarios WHERE usuario LIKE 'hu50.%'`));
  anota('CP-1145', dif >= 0 && dif < 60, `creado_en del último alta por API está en UTC (hace ${dif} min)`);
  await caso('CP-1145', 'Ingreso 23.59 plazo ese dia', { plazo: AYER, ingreso: `${HOY} 04:59:59`, espera: { fecha: AYER, vencida: true } });
  await caso('CP-1145', 'Ingreso 00.00 dia siguiente', { plazo: AYER, ingreso: `${HOY} 05:00:00`, espera: { fecha: null, vencida: false } });
  await caso('CP-1145', 'Ingreso 00.30 dia siguiente', { plazo: AYER, ingreso: `${HOY} 05:30`, espera: { fecha: null, vencida: false } });
  await caso('CP-1145', 'Plazo del curso ingreso 15.00', { plazo: AYER, ingreso: `${AYER} 20:00`, via: 'curso', espera: { fecha: AYER, vencida: true } });
  await caso('CP-1145', 'Asignacion directa ingreso 20.00', { plazo: AYER, ingreso: `${HOY} 01:00`, via: 'directa', espera: { fecha: AYER, vencida: true } });
  await caso('CP-1145', 'Alta hoy con plazo hoy', { plazo: HOY, espera: { fecha: HOY, vencida: false } });
  // Supervisor de Operaciones: ve a los suyos con el mismo plazo, y no a Mantenimiento.
  await caso('CP-1144', 'Vencido de Mantenimiento', { plazo: AYER, ingreso: `${AYER} 20:00`, area: 'A2', espera: { fecha: AYER, vencida: true } });
  const vs = await todas(sup, '&estado=VENCIDA'), va = await todas(admin, '&estado=VENCIDA');
  const ajenos = (await todas(sup)).filter(x => x.area !== 'Operaciones');
  const clave = x => `${x.id}|${x.fechaLimite}|${x.urgencia}`, deOp = va.filter(x => x.area === 'Operaciones').map(clave).sort();
  anota('CP-1144', !ajenos.length && vs.length > 0 && JSON.stringify(vs.map(clave).sort()) === JSON.stringify(deOp) && !vs.some(x => x.capacitacion.includes('Mantenimiento')), `Supervisor de Operaciones: ${vs.length} vencidas, las mismas que ve el administrador en su área (${deOp.length}); de otras áreas: ${ajenos.length}; el administrador ve ${va.length}`);
  const forz = await ll(sup, 'GET', `/espacios/reportes?pagina=1&areaId=${ids.area.A2}`);
  anota('CP-1144', forz.status >= 400 || forz.body.items.every(x => x.area === 'Operaciones'), `Supervisor pide el área Mantenimiento por la dirección: ${forz.status}, ${forz.body.items?.filter(x => x.area !== 'Operaciones').length ?? 0} filas ajenas`);
  const trab = await ll(await sesion('hu50.r3.altahoyconplazohoy', NUEVA), 'GET', '/espacios/reportes?pagina=1');
  anota('CP-1144', trab.status === 403, `Un trabajador no abre el reporte: ${trab.status}`);
  // PDF de «Solo vencidas»
  const pg1 = (await ll(admin, 'GET', '/espacios/reportes?pagina=1&estado=VENCIDA')).body.items;
  const p = await fetch(BASE + '/espacios/reportes/pdf?pagina=1&estado=VENCIDA', { headers: { cookie: admin } }), pdf = path.join(EV, 'reporte-solo-vencidas.pdf');
  fs.writeFileSync(pdf, Buffer.from(await p.arrayBuffer()));
  const t = cp.execFileSync('pdftotext', ['-layout', '-enc', 'UTF-8', pdf, '-'], { encoding: 'utf8' }); fs.writeFileSync(path.join(EV, 'reporte-solo-vencidas.txt'), t);
  const plano = t.replace(/\s+/g, ' ');
  const [y, mes, d] = AYER.split('-'); const horas = ['10:00', '13:59', '14:00', '15:00', '20:00'].map(h => [h, plano.includes(`Alta ${h}`)]);
  anota('CP-1146', p.status === 200 && horas.every(h => h[1]), `PDF ${p.status}: ${pg1.length} filas en pantalla; altas del día del plazo en el PDF: ${horas.map(h => `${h[0]} ${h[1] ? 'sí' : 'NO'}`).join(', ')}; fecha ${d}/${mes}/${y} aparece ${plano.split(`${d}/${mes}/${y}`).length - 1} veces`);
  fs.writeFileSync(path.join(EV, 'nuevas-resultados.json'), JSON.stringify(res, null, 2));
  const s = `$ node nuevas.cjs   (API ${BASE}, dev e6208538, ${new Date().toISOString()})\n\n${log.join('\n')}\n\nTotal: ${res.filter(r => r.ok).length}/${res.length} pasan`;
  fs.writeFileSync(path.join(EV, 'nuevas-consola.txt'), s); console.log(s);
})().catch(e => { console.log(log.join('\n')); console.error(e); process.exit(1); });
