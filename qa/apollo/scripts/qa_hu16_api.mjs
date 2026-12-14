// QA HU-16 · pruebas de API, reglas y BD contra la API local (:3160) y la base apollo_hu16.
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const BASE = 'http://127.0.0.1:3160/api';
const S = process.env.QA_DIR;
const P = (n) => `16160000-0000-4000-8000-0000000000${n}`;
const U = (n) => `16160000-0000-4000-8000-000000000${n}`;
const C = (n) => `16160000-0000-4000-8000-000000000${n}`;
const PASS = 'QaHu16!2026';
const resultados = [];
const registrar = (cp, caso, esperado, observado, ok) => {
  resultados.push({ cp, caso, esperado, observado, ok });
  console.log(`${ok ? 'PASA ' : 'FALLA'} ${cp} · ${caso}\n      esperado: ${esperado}\n      observado: ${observado}`);
};

const psql = (sql) => {
  const r = spawnSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu16', '-tAc', sql], { encoding: 'utf8' });
  if (r.status !== 0) return `ERROR: ${r.stderr.trim()}`;
  return r.stdout.trim();
};
const reset = () => {
  const r = spawnSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu16', '-v', 'ON_ERROR_STOP=1'], {
    input: readFileSync(`${S}/preparar_hu16_fixture.sql`), encoding: 'utf8',
  });
  if (r.status !== 0) throw new Error('fixture: ' + r.stderr);
};

const sesiones = {};
async function login(usuario, sub) {
  const r = await fetch(`${BASE}/auth/login`, {
    method: 'POST', headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ usuario, password: PASS, subdominio: sub }),
  });
  const cookies = r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('='));
  sesiones[usuario] = cookies.join('; ');
  return r.status;
}
async function call(usuario, metodo, ruta, cuerpo) {
  if (usuario && !sesiones[usuario]) await login(usuario, usuario.includes('.b') || usuario === 'hu16.jorge' ? 'qa-hu16-b' : 'qa-hu16-a');
  const t0 = Date.now();
  const r = await fetch(`${BASE}${ruta}`, {
    method: metodo,
    headers: { 'content-type': 'application/json', ...(usuario ? { cookie: sesiones[usuario] } : {}) },
    body: cuerpo ? JSON.stringify(cuerpo) : undefined,
  });
  let json = null;
  const texto = await r.text();
  try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, json, ms: Date.now() - t0 };
}
const ADM = 'hu16.admin.a';
const dest = (sede, area, puesto) => ({ sedeId: `16160000-0000-4000-8000-0000000000${sede}`, areaId: `16160000-0000-4000-8000-0000000000${area}`, puestoId: `16160000-0000-4000-8000-0000000000${puesto}` });
const ELECTRICISTA = dest(31, 12, 22);
const OPERARIO = dest(31, 11, 21);
const caps = async (u) => (await call(u, 'GET', '/mis-capacitaciones')).json;
const porTitulo = (lista, t) => lista.capacitaciones.find((c) => c.titulo === 'HU16 ' + t) ?? lista.capacitaciones.find((c) => c.titulo.includes(t));
const J = (o) => JSON.stringify(o);

reset();
for (const [u, s] of [[ADM, 'qa-hu16-a'], ['hu16.rosa', 'qa-hu16-a'], ['hu16.luis', 'qa-hu16-a'], ['hu16.marta', 'qa-hu16-a'], ['hu16.pedro', 'qa-hu16-a'], ['hu16.sup.a', 'qa-hu16-a'], ['hu16.admin.b', 'qa-hu16-b'], ['hu16.jorge', 'qa-hu16-b']]) {
  const st = await login(u, s);
  if (st !== 200) console.log('LOGIN FALLÓ', u, st);
}

// ---------- CP-418 vista previa ----------
let r = await call(ADM, 'POST', '/usuarios/puesto/impacto', { usuarioIds: [U(103)], puestoId: P(22) });
const esperadoPrev = { usuarios: 1, mismoPuesto: 0, nuevas: 3, continuan: 1, soloConsulta: 2, aprobadas: 3 };
registrar('CP-418', 'Vista previa Rosa Operario→Electricista', J(esperadoPrev), `${r.status} ${J(r.json)}`,
  r.status === 200 && J(r.json) === J(esperadoPrev));

// ---------- CP-417 cambio individual ----------
r = await call(ADM, 'PATCH', `/usuarios/${U(103)}/puesto`, ELECTRICISTA);
registrar('CP-417', 'Cambio individual responde 200 y resume', '200 con cambiados=1, nuevas=3, soloConsulta=2', `${r.status} ${J(r.json)}`,
  r.status === 200 && r.json.cambiados === 1 && r.json.nuevas === 3 && r.json.soloConsulta === 2);
const antesPuesto = psql(`select puesto_id from usuarios where id='${U(103)}'`);
registrar('CP-417', 'El puesto del usuario cambió en la BD', P(22), antesPuesto, antesPuesto === P(22));
let lista = await caps('hu16.rosa');
const nuevas = ['Nueva Electricista vencida', 'Nueva Electricista sin fecha', 'Nueva Electricista en 10 días'].map((t) => porTitulo(lista, t));
registrar('CP-417', 'El trabajador ve al instante las 3 capacitaciones nuevas del puesto', '3 nuevas, obligatorias, estado PENDIENTE',
  nuevas.map((c) => c && `${c.titulo}:${c.estado}:${c.obligatoria}`).join(' | '),
  nuevas.every((c) => c && c.estado === 'PENDIENTE' && c.obligatoria === true));
registrar('CP-417', 'El borrador del puesto nuevo NO se asigna', 'no aparece', String(!!porTitulo(lista, 'Electricista borrador')), !porTitulo(lista, 'Electricista borrador'));

// ---------- CP-419 / CP-420 ----------
const comun = porTitulo(lista, 'Común en curso');
registrar('CP-419', 'Capacitación común conserva su avance y toma la fecha del puesto nuevo (+12 d)', 'estado EN_CURSO, 1/4, diasRestantes=12',
  `${comun?.estado} ${comun?.avance?.completadas}/${comun?.avance?.total} dias=${comun?.diasRestantes}`,
  comun?.estado === 'EN_CURSO' && comun.avance.completadas === 1 && comun.diasRestantes === 12);
const venc = porTitulo(lista, 'vencida');
registrar('CP-420', 'Fecha límite ya pasada del puesto nuevo: aparece vencida (sin plazo de gracia)', 'urgencia VENCIDA, diasRestantes=-5', `${venc?.urgencia} ${venc?.diasRestantes}`,
  venc?.urgencia === 'VENCIDA' && venc.diasRestantes === -5);

// ---------- CP-425 / 427 / 429 ----------
for (const t of ['Solo Operario aprobada', 'Común aprobada']) {
  const c = porTitulo(lista, t);
  registrar('CP-425', `Aprobada conservada con nota y fecha: ${t}`, 'APROBADA con nota y aprobadoEn', `${c?.estado} nota=${c?.nota?.mejor} fecha=${c?.aprobadoEn?.slice(0, 10)}`,
    c?.estado === 'APROBADA' && c.nota.mejor !== null && !!c.aprobadoEn);
}
const sc1 = porTitulo(lista, 'Solo Operario en curso');
const sc2 = porTitulo(lista, 'Solo Operario sin intentos');
registrar('CP-427', 'En curso del puesto anterior: visible, solo consulta, no obligatoria', 'soloConsulta=true, obligatoria=false',
  `${sc1?.estado} soloConsulta=${sc1?.soloConsulta} obligatoria=${sc1?.obligatoria}`, sc1?.soloConsulta === true && sc1.obligatoria === false);
registrar('CP-427', 'Sin intentos del puesto anterior: visible, solo consulta', 'soloConsulta=true', `${sc2?.estado} soloConsulta=${sc2?.soloConsulta}`, sc2?.soloConsulta === true);
registrar('CP-429', 'La que nunca empezó del puesto anterior desaparece', 'no aparece', String(!!porTitulo(lista, 'nunca empezada')), !porTitulo(lista, 'nunca empezada'));
registrar('CP-427', 'El resumen separa las de solo consulta', 'resumen.soloConsulta=2', String(lista.resumen.soloConsulta), lista.resumen.soloConsulta === 2);

// ---------- CP-428 no se puede terminar lo de solo consulta ----------
const avAntes = psql(`select intentos_usados||'/'||coalesce(mejor_nota::text,'-') from avances_capacitacion where usuario_id='${U(103)}' and capacitacion_id='${C(201)}'`);
r = await call('hu16.rosa', 'POST', `/mis-capacitaciones/${C(201)}/finalizar`, { version: '1:1', secciones: [], respuestas: {} });
const avDespues = psql(`select intentos_usados||'/'||coalesce(mejor_nota::text,'-') from avances_capacitacion where usuario_id='${U(103)}' and capacitacion_id='${C(201)}'`);
registrar('CP-428', 'Finalizar una capacitación de solo consulta por API', '403/404 y avance sin cambios', `${r.status} avance ${avAntes} → ${avDespues}`,
  [403, 404].includes(r.status) && avAntes === avDespues);
r = await call('hu16.rosa', 'POST', `/mis-capacitaciones/${C(202)}/reintentar`);
registrar('CP-428', 'Reintentar una de solo consulta por API', '403/404', `${r.status} ${J(r.json).slice(0, 120)}`, [403, 404].includes(r.status));
r = await call('hu16.rosa', 'GET', `/mis-capacitaciones/${C(201)}/capsulas`);
registrar('CP-427', 'Las cápsulas de solo consulta se pueden ver (consulta)', '200', `${r.status}`, r.status === 200);

// ---------- aviso (CP-433) ----------
r = await call('hu16.rosa', 'GET', '/notificaciones');
const nots = Array.isArray(r.json) ? r.json : r.json?.items ?? r.json?.notificaciones ?? [];
const n1 = nots.find((n) => n.tipo === 'CAMBIO_PUESTO');
registrar('CP-433', 'Aviso en la campana del trabajador', 'tipo CAMBIO_PUESTO, «Tu puesto cambió a Electricista», 3 nuevas, 2 solo consulta',
  n1 ? `${n1.titulo} · ${n1.mensaje}` : `sin aviso (${r.status} ${J(r.json).slice(0, 150)})`,
  !!n1 && n1.titulo === 'Tu puesto cambió a Electricista' && /3 capacitaciones nuevas/.test(n1.mensaje) && /2 capacitaciones en curso.*solo para consulta/.test(n1.mensaje));
const cntOtros = psql(`select count(*) from notificaciones where tipo='CAMBIO_PUESTO' and usuario_id<>'${U(103)}'`);
registrar('CP-433', 'Nadie más recibe aviso', '0', cntOtros, cntOtros === '0');

// ---------- historial (CP-431, CP-432) ----------
r = await call(ADM, 'GET', `/usuarios/${U(103)}/historial-puesto`);
const h0 = r.json?.[0];
registrar('CP-432', 'Historial del usuario movido', '1 fila: Operario de planta → Electricista, individual, por Admin A',
  r.status === 200 ? J(h0) : `${r.status}`, r.status === 200 && r.json.length === 1 && h0.anterior.puesto === 'Operario de planta' && h0.nuevo.puesto === 'Electricista' && h0.masivo === false && /Admin A/.test(h0.realizadoPor));
r = await call(ADM, 'GET', `/usuarios/${U(106)}/historial-puesto`);
registrar('CP-432', 'Usuario sin cambios: lista vacía', '200 []', `${r.status} ${J(r.json)}`, r.status === 200 && Array.isArray(r.json) && r.json.length === 0);
const hid = psql(`select id from historial_puestos where usuario_id='${U(103)}' limit 1`);
const upd = psql(`update historial_puestos set puesto_nuevo_id=puesto_anterior_id where id='${hid}'`);
const del = psql(`delete from historial_puestos where id='${hid}'`);
registrar('CP-431', 'El historial no se puede editar ni borrar (trigger de solo inserción)', 'ERROR en UPDATE y DELETE',
  `${upd.slice(0, 80)} | ${del.slice(0, 80)}`, /solo inserci/.test(upd) && /solo inserci/.test(del));

// ---------- CP-430 ida y vuelta ----------
r = await call(ADM, 'PATCH', `/usuarios/${U(103)}/puesto`, OPERARIO);
lista = await caps('hu16.rosa');
const sc1b = porTitulo(lista, 'Solo Operario en curso');
registrar('CP-430', 'Vuelve a Operario: lo que estaba en solo consulta vuelve a ser obligatorio', 'soloConsulta=false, obligatoria=true, EN_CURSO',
  `${r.status} ${sc1b?.estado} soloConsulta=${sc1b?.soloConsulta} obligatoria=${sc1b?.obligatoria}`, sc1b?.soloConsulta === false && sc1b.obligatoria === true && sc1b.estado === 'EN_CURSO');
registrar('CP-430', 'Las nuevas del Electricista desaparecen (sin avance)', 'no aparecen', String(!!porTitulo(lista, 'Nueva Electricista')), !porTitulo(lista, 'Nueva Electricista'));
r = await call(ADM, 'GET', `/usuarios/${U(103)}/historial-puesto`);
registrar('CP-432', 'Historial ordenado del más reciente al más antiguo', '2 filas; la primera va a Operario', `${r.json.length} filas; primera → ${r.json[0]?.nuevo.puesto}`, r.json.length === 2 && r.json[0].nuevo.puesto === 'Operario de planta');

// ---------- CP-426 la aprobada se conserva si luego cambian las asignaciones ----------
await call(ADM, 'PATCH', `/usuarios/${U(103)}/puesto`, ELECTRICISTA);
psql(`delete from asignaciones_capacitacion where capacitacion_id='${C(204)}'`);
lista = await caps('hu16.rosa');
const ap = lista.capacitaciones.find((c) => c.titulo === 'HU16 Solo Operario aprobada');
registrar('CP-426', 'Aprobada conservada aunque el curso se desasigne luego del puesto anterior (CA2: «se conservan en su historial»)', 'sigue visible como APROBADA con su nota',
  ap ? `${ap.estado} nota=${ap.nota.mejor}` : 'NO aparece: la aprobada y su certificado desaparecieron', !!ap && ap.estado === 'APROBADA');
// Y con otro usuario que cambió de puesto sin que se toque nada más (control)
registrar('CP-426b', 'Control: la otra aprobada (común) sigue visible', 'APROBADA', String(porTitulo(lista, 'Común aprobada')?.estado), porTitulo(lista, 'Común aprobada')?.estado === 'APROBADA');

// ---------- CP-423 mismo destino / solo sede ----------
r = await call(ADM, 'PATCH', `/usuarios/${U(106)}/puesto`, dest(31, 11, 23));
registrar('CP-423', 'Mismo destino → 409', '409 «El usuario ya está en esa sede, área y puesto»', `${r.status} ${J(r.json?.message)}`, r.status === 409);
r = await call(ADM, 'PATCH', `/usuarios/${U(104)}/puesto`, dest(32, 11, 21));
const nl = psql(`select titulo||' · '||mensaje from notificaciones where usuario_id='${U(104)}'`);
registrar('CP-423', 'Solo cambia la sede: 200, aviso «Tu ubicación cambió», capacitaciones intactas', '200 y aviso sin hablar de capacitaciones nuevas',
  `${r.status} ${nl}`, r.status === 200 && /Tu ubicación cambió/.test(nl) && /no cambian/.test(nl));
r = await call(ADM, 'POST', '/usuarios/puesto/impacto', { usuarioIds: [U(106)], puestoId: P(23) });
registrar('CP-418', 'Vista previa con quien ya está en ese puesto', 'mismoPuesto=1, todo 0', J(r.json), r.json?.mismoPuesto === 1 && r.json.nuevas === 0);

// ---------- CP-424 validaciones ----------
const casos424 = [
  ['sede de otra empresa', { ...ELECTRICISTA, sedeId: P(33).replace('0000000000' + 33, '000000000033') }],
  ['puesto que no pertenece al área elegida', dest(31, 11, 22)],
  ['puesto inexistente', { ...ELECTRICISTA, puestoId: '99999999-9999-4999-8999-999999999999' }],
  ['uuid inválido', { ...ELECTRICISTA, puestoId: 'abc' }],
  ['sin sede', { areaId: ELECTRICISTA.areaId, puestoId: ELECTRICISTA.puestoId }],
  ['cuerpo vacío', {}],
];
for (const [n, body] of casos424) {
  r = await call(ADM, 'PATCH', `/usuarios/${U(105)}/puesto`, body);
  registrar('CP-424', `Destino inválido: ${n}`, '400 con mensaje claro, sin cambios', `${r.status} ${J(r.json?.message)}`, r.status === 400 && !/stack|prisma|SQL/i.test(J(r.json)));
}
const inte = psql(`select puesto_id from usuarios where id='${U(105)}'`);
registrar('CP-424', 'Ninguno de los intentos inválidos cambió al usuario', P(21), inte, inte === P(21));
r = await call(ADM, 'PATCH', `/usuarios/${U(105)}/puesto`.replace(U(105), 'no-es-uuid'), ELECTRICISTA);
registrar('CP-424', 'Id de usuario inválido en la URL', '400', `${r.status}`, r.status === 400);
r = await call(ADM, 'PATCH', `/usuarios/${U(101)}/puesto`, ELECTRICISTA);
registrar('CP-424', 'El administrador no puede cambiarse a sí mismo', '400', `${r.status} ${J(r.json?.message)}`, r.status === 400);

// ---------- CP-421 masivo ----------
const ids = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => U(a + i));
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: [] });
registrar('CP-421', 'Masivo con lista vacía', '400 «Selecciona al menos un usuario»', `${r.status} ${J(r.json?.message)}`, r.status === 400);
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: ids(501, 701) });
registrar('CP-421', 'Masivo con 201 usuarios (uno más que el máximo)', '400 «hasta 200»', `${r.status} ${J(r.json?.message)}`, r.status === 400);
const c201 = psql(`select count(*) from usuarios where puesto_id='${P(22)}'`);
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: [U(501), U(501)] });
registrar('CP-421', 'Masivo con ids duplicados', '400', `${r.status} ${J(r.json?.message)}`, r.status === 400);
r = await call(ADM, 'POST', '/usuarios/puesto/impacto', { usuarioIds: ids(501, 700), puestoId: P(22) });
registrar('CP-421', 'Vista previa de 200 usuarios', '200 y usuarios=200', `${r.status} ${r.ms} ms ${J(r.json)}`, r.status === 200 && r.json.usuarios === 200);
// CP-422 todo o nada (antes del masivo grande)
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: [U(501), U(502), U(109)] });
let movidos = psql(`select count(*) from usuarios where id in ('${U(501)}','${U(502)}') and puesto_id='${P(22)}'`);
registrar('CP-422', 'Lote con un usuario de otra empresa: 404 y no cambia ninguno', '404 y 0 movidos', `${r.status} ${J(r.json?.message)} movidos=${movidos}`, r.status === 404 && movidos === '0');
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: [U(501), U(101)] });
movidos = psql(`select count(*) from usuarios where id='${U(501)}' and puesto_id='${P(22)}'`);
registrar('CP-422', 'Lote que incluye al propio administrador: 400 y no cambia ninguno', '400 y 0 movidos', `${r.status} movidos=${movidos}`, r.status === 400 && movidos === '0');
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: ids(501, 700) });
const cm = psql(`select count(*) from usuarios where puesto_id='${P(22)}' and usuario like 'hu16.masivo%'`);
const hl = psql(`select count(*)||'/'||count(distinct lote_id) from historial_puestos where lote_id is not null`);
registrar('CP-421', 'Masivo de exactamente 200 usuarios', '200 con cambiados=200, un solo lote en el historial', `${r.status} ${r.ms} ms cambiados=${r.json?.cambiados} movidos=${cm} historial(filas/lotes)=${hl}`,
  r.status === 200 && r.json.cambiados === 200 && cm === '200' && hl === '200/1');
const nm = psql(`select count(*) from notificaciones where tipo='CAMBIO_PUESTO' and usuario_id::text like '16160000-0000-4000-8000-000000000_%' and titulo like 'Tu puesto cambió a Electricista'`);
registrar('CP-433', 'Aviso a cada usuario movido en el masivo', '≥200 avisos de Electricista', nm, Number(nm) >= 200);
r = await call(ADM, 'PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: ids(501, 700) });
registrar('CP-423', 'Masivo repetido al mismo destino → 409 (nada que cambiar)', '409', `${r.status} ${J(r.json?.message)}`, r.status === 409);
// Inactivo: se mueve pero no recibe aviso
r = await call(ADM, 'PATCH', `/usuarios/${U(107)}/puesto`, ELECTRICISTA);
const ni = psql(`select count(*) from notificaciones where usuario_id='${U(107)}'`);
const hi = psql(`select count(*) from historial_puestos where usuario_id='${U(107)}'`);
registrar('CP-433', 'Usuario inactivo: se mueve y queda en el historial, sin aviso', '200, historial=1, avisos=0', `${r.status} historial=${hi} avisos=${ni}`, r.status === 200 && hi === '1' && ni === '0');

// ---------- CP-434 roles ----------
const llamadas = [
  ['POST', '/usuarios/puesto/impacto', { usuarioIds: [U(105)], puestoId: P(22) }],
  ['PATCH', '/usuarios/puesto', { ...ELECTRICISTA, usuarioIds: [U(105)] }],
  ['PATCH', `/usuarios/${U(105)}/puesto`, ELECTRICISTA],
  ['GET', `/usuarios/${U(105)}/historial-puesto`],
];
for (const [rol, usuario] of [['Supervisor', 'hu16.sup.a'], ['Trabajador', 'hu16.pedro'], ['Sin sesión', null]]) {
  const res = [];
  for (const [m, ruta, b] of llamadas) res.push((await call(usuario, m, ruta, b)).status);
  const esperado = usuario ? [403] : [401];
  registrar('CP-434', `${rol}: los 4 endpoints de HU-16`, `todos ${esperado[0]}`, res.join(', '), res.every((s) => s === esperado[0]));
}
const mov105 = psql(`select puesto_id from usuarios where id='${U(105)}'`);
registrar('CP-434', 'Los intentos sin permiso no cambiaron nada', P(21), mov105, mov105 === P(21));

// ---------- CP-435 aislamiento entre empresas (API) ----------
const aisl = [
  ['impacto con usuario de A', await call('hu16.admin.b', 'POST', '/usuarios/puesto/impacto', { usuarioIds: [U(105)], puestoId: P(25) })],
  ['cambio individual de usuario de A', await call('hu16.admin.b', 'PATCH', `/usuarios/${U(105)}/puesto`, dest(33, 13, 25))],
  ['cambio masivo con usuario de A', await call('hu16.admin.b', 'PATCH', '/usuarios/puesto', { ...dest(33, 13, 25), usuarioIds: [U(105)] })],
  ['historial de usuario de A', await call('hu16.admin.b', 'GET', `/usuarios/${U(103)}/historial-puesto`)],
];
for (const [n, x] of aisl) registrar('CP-435', `Admin B: ${n}`, '404 sin revelar datos', `${x.status} ${J(x.json?.message)}`, x.status === 404 && !/Rosa|Electricista|Operario de planta/.test(J(x.json)));
r = await call(ADM, 'PATCH', `/usuarios/${U(105)}/puesto`, dest(33, 13, 25));
registrar('CP-435', 'Admin A con catálogos de la empresa B', '400/404 y sin cambios', `${r.status} ${J(r.json?.message)}`, [400, 404].includes(r.status) && psql(`select puesto_id from usuarios where id='${U(105)}'`) === P(21));
const fuga = JSON.stringify(await Promise.all([call(ADM, 'GET', `/usuarios/${U(103)}/historial-puesto`), call(ADM, 'PATCH', `/usuarios/${U(105)}/puesto`, ELECTRICISTA)]).then((x) => x.map((y) => y.json)));
registrar('CP-435', 'Las respuestas no filtran hash de contraseña ni campos internos', 'sin password/hash', /password|hash/i.test(fuga) ? 'FILTRA' : 'sin campos sensibles', !/password|hash/i.test(fuga));

// ---------- CP-436 concurrencia ----------
const [a, b] = await Promise.all([
  call(ADM, 'PATCH', `/usuarios/${U(104)}/puesto`, dest(31, 12, 22)),
  call(ADM, 'PATCH', `/usuarios/${U(104)}/puesto`, dest(31, 11, 23)),
]);
const cadena = psql(`select string_agg(coalesce(p1.nombre,'∅')||'→'||p2.nombre, ' | ' order by h.realizado_en) from historial_puestos h left join puestos p1 on p1.id=h.puesto_anterior_id join puestos p2 on p2.id=h.puesto_nuevo_id where h.usuario_id='${U(104)}'`);
const filas = cadena.split(' | ');
const coherente = filas.every((f, i) => i === 0 || f.split('→')[0] === filas[i - 1].split('→')[1]);
registrar('CP-436', 'Dos cambios simultáneos sobre el mismo usuario', 'ambos 200 y la cadena del historial es coherente (cada «anterior» = «nuevo» previo)', `${a.status}/${b.status} · ${cadena}`, a.status === 200 && b.status === 200 && coherente);

writeFileSync(`${S}/resultados_api.json`, JSON.stringify(resultados, null, 2));
const fallas = resultados.filter((x) => !x.ok);
console.log(`\nTOTAL ${resultados.length} · pasan ${resultados.length - fallas.length} · fallan ${fallas.length}`);
