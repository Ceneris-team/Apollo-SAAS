// QA HU-50 R2 · plazo según el ingreso: «Mis capacitaciones» (trabajador) frente a Reportes de formación (admin).
// Altas por API real; el puesto y la hora de alta (creado_en, UTC) se fijan por SQL para simular la hora de ingreso.
const fs = require('fs'), path = require('path'), cp = require('child_process');
const EV = path.resolve(__dirname, '../../03_Evidencias/HU50/R2-315c739');
const BASE = 'http://localhost:3150/api', pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8'), ids = require('./ids.json');
const NUEVA = 'Hu50!ApiNueva2026x', log = [], res = [];
const psql = sql => cp.execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu50_r2', '-v', 'ON_ERROR_STOP=1', '-At'], { input: sql, encoding: 'utf8' });
const anota = (cp, ok, d) => { res.push({ cp, ok, d }); log.push(`${ok ? 'PASA ' : 'FALLA'} ${cp} · ${d}`); };
async function sesion(usuario, password) { const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ usuario, password, subdominio: 'qa-hu50-a' }) }); if (!r.ok) throw Error(`login ${usuario} ${r.status}`); return r.headers.getSetCookie().map(c => c.split(';')[0]).join('; '); }
async function ll(cookie, m, ruta, b) { const r = await fetch(BASE + ruta, { method: m, headers: { cookie, ...(b && { 'content-type': 'application/json' }) }, body: b && JSON.stringify(b) }); return { status: r.status, body: await r.json().catch(() => ({})) }; }
const id = n => `50500000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const lima = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(d);
const HOY = lima(new Date()), AYER = lima(new Date(Date.now() - 864e5)), MANANA = lima(new Date(Date.now() + 864e5));
let dni = 50700000 + Date.now() % 90000, n = 900;
(async () => {
  const admin = await sesion('hu50.admin', pass);
  const todas = async (estado = '') => { const o = []; for (let p = 1; ; p++) { const r = await ll(admin, 'GET', `/espacios/reportes?pagina=${p}${estado}`); if (r.status !== 200) throw Error(`reportes ${r.status}`); o.push(...r.body.items); if (r.body.items.length < 25) return o; } };
  // Puesto propio por caso, con el mismo curso y su fecha límite.
  async function caso(clave, plazo, ingresoUTC, plazoCurso = false) {
    const puesto = id(n++), curso = id(n++);
    psql(`INSERT INTO puestos (id,empresa_id,area_id,nombre,activo) VALUES ('${puesto}','${ids.A}','${ids.area.A}','QA R2 ${clave}',true);
      INSERT INTO capacitaciones (id,empresa_id,creado_por_id,titulo,descripcion,categoria,duracion_minutos,intentos,estado,publicada_en,publicada_por_id,fecha_limite) VALUES ('${curso}','${ids.A}','${ids.U.admin}','QA HU50 R2 ${clave}','Curso QA HU-50 ronda 2','Seguridad',20,3,'PUBLISHED',now(),'${ids.U.admin}',${plazoCurso ? `'${plazo}'` : 'NULL'});
      INSERT INTO asignaciones_capacitacion (id,capacitacion_id,puesto_id,fecha_limite,asignado_por_id) VALUES (gen_random_uuid(),'${curso}','${puesto}',${plazoCurso ? 'NULL' : `'${plazo}'`},'${ids.U.admin}');`);
    const usuario = `hu50.r2.${clave.toLowerCase().replace(/\W+/g, '')}`;
    const a = await ll(admin, 'POST', '/usuarios', { nombres: 'Ronda2', apellidos: clave, tipoDocumento: 'DNI', numeroDocumento: String(++dni), usuario, rol: 'TRABAJADOR', sedeId: ids.sede.A, areaId: ids.area.A, puestoId: puesto });
    if (a.status !== 201) throw Error(`alta ${a.status} ${JSON.stringify(a.body)}`);
    if (ingresoUTC) psql(`UPDATE usuarios SET creado_en='${ingresoUTC}' WHERE usuario='${usuario}'`);
    const c1 = await sesion(usuario, a.body.passwordTemporal);
    await ll(c1, 'POST', '/auth/cambiar-password', { passwordActual: a.body.passwordTemporal, passwordNueva: NUEVA });
    const c = await sesion(usuario, NUEVA);
    return { clave, usuario, puesto, curso, c, ver: async () => { const m = (await ll(c, 'GET', '/mis-capacitaciones')).body.capacitaciones[0], r = (await todas()).find(x => x.capacitacion === `QA HU50 R2 ${clave}`), v = (await todas('&estado=VENCIDA')).some(x => x.capacitacion === `QA HU50 R2 ${clave}`); return { m, r, v }; } };
  }
  const f = x => `${x?.fechaLimite ?? 'sin fecha'}/${x?.urgencia ?? 'sin urgencia'}`;
  const txt = o => `trabajador=${f(o.m)} · reporte=${f(o.r)} · filtro «Solo vencidas»=${o.v ? 'sí' : 'no'}`;
  const igual = o => o.m && o.r && o.m.fechaLimite === o.r.fechaLimite && o.m.urgencia === o.r.urgencia && o.v === (o.m.urgencia === 'VENCIDA');
  log.push(`Hoy en Perú: ${HOY}`);

  // CP-926 en el reporte: los electricistas creados hoy (alta y Excel) no figuran vencidos.
  const el = (await todas()).filter(x => x.capacitacion === 'QA HU50 Trabajo eléctrico seguro'), elV = (await todas('&estado=VENCIDA')).filter(x => x.capacitacion === 'QA HU50 Trabajo eléctrico seguro');
  anota('CP-926', el.length === 2 && elV.length === 0 && el.every(x => !x.urgencia), `Reporte del admin: ${el.length} electricistas nuevos, ${elV.length} en «Solo vencidas»; ${el.map(f).join(', ')}`);

  // CP-977: quien ya estaba antes del plazo sigue vencido (el arreglo no debe ocultarlo).
  let k = await caso('Antiguo', '2026-12-10', '2026-12-01 15:00'), o = await k.ver();
  anota('CP-977', igual(o) && o.m.urgencia === 'VENCIDA', `Ingreso 01/12, plazo 10/12: ${txt(o)}`);
  // CP-978: plazo del propio curso (sin fecha en la matriz) ya pasado.
  k = await caso('Plazo del curso', '2026-12-10', null, true); o = await k.ver();
  anota('CP-978', igual(o) && !o.m.urgencia, `Alta hoy, plazo del curso 10/12: ${txt(o)}`);
  // CP-979: el admin mueve después el plazo a una fecha futura.
  k = await caso('Plazo movido', '2026-12-10', null);
  const put = await ll(admin, 'PUT', '/capacitaciones/matriz-puestos', { cambios: [{ puestoId: k.puesto, capacitacionId: k.curso, obligatoria: true, fechaLimite: '2027-01-15' }] }); o = await k.ver();
  anota('CP-979', put.status < 300 && igual(o) && o.m.fechaLimite === '2027-01-15', `PUT matriz ${put.status}, plazo nuevo 15/01/2027: ${txt(o)}`);
  // CP-980: el plazo vence el mismo día del ingreso, según la hora de alta (ayer, hora de Perú).
  for (const [h, utc] of [['10:00', `${AYER} 15:00`], ['13:59', `${AYER} 18:59`], ['14:00', `${AYER} 19:00`], ['15:00', `${AYER} 20:00`], ['20:00', `${HOY} 01:00`]]) {
    k = await caso(`Alta ${h}`, AYER, utc); o = await k.ver();
    anota('CP-980', igual(o), `Ingreso ${AYER} ${h} (Perú), plazo ${AYER}: ${txt(o)}`);
  }
  fs.writeFileSync(path.join(EV, 'plazo-resultados.json'), JSON.stringify(res, null, 2));
  const t = `$ node retest-plazo.cjs   (API ${BASE}, fix/def-191-hu50 315c739, ${new Date().toISOString()})\n\n${log.join('\n')}\n\nTotal: ${res.filter(r => r.ok).length}/${res.length} pasan`;
  fs.writeFileSync(path.join(EV, 'plazo-consola.txt'), t); console.log(t);
})().catch(e => { console.error(e); process.exit(1); });
