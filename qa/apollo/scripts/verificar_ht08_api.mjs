// QA HT-08 (APO-351) · API del tema por empresa: validación, normalización, roles, aislamiento y sesión.
// Uso: node qa/apollo/scripts/verificar_ht08_api.mjs <baseUrl> <salida.json>   (fixture preparar_ht08_fixture.sql cargado)
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';

const [base = 'http://127.0.0.1:3120', salida = 'ht08-api.json'] = process.argv.slice(2);
const env = readFileSync('.env.qa.ui', 'utf8');
const leer = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))[1].replace(/^"|"\r?$|\r$/g, '');
const PASS = leer('QA_UI_PASSWORD');
const A = '35135100-0000-4000-8000-000000000001';
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', process.env.HT08_DB ?? 'apo351_ht08', '-At', '-c', q], { encoding: 'utf8' }).trim();
const colores = (id) => sql(`SELECT coalesce(color_primario,'null')||' / '||coalesce(color_acento,'null') FROM empresas WHERE id='${id}'`);

async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: PASS, subdominio }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`);
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie && { Cookie: cookie }), ...(body !== undefined && { 'Content-Type': 'application/json' }) }, body: body === undefined ? undefined : JSON.stringify(body) });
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
const tema = (c, id, body) => api(c, 'PATCH', `/empresas/${id}/tema`, body);

const su = await login(leer('QA_UI_USUARIO'));
const usuarios = {
  admin: await login('ht08.admin.a', 'qa-ht08-a'),
  supervisor: await login('ht08.sup.a', 'qa-ht08-a'),
  trabajador: await login('ht08.trab.a', 'qa-ht08-a'),
};
const adminB = await login('ht08.admin.b', 'qa-ht08-b');
await tema(su, A, { colorPrimario: null, colorAcento: null });
const auditoriaAntes = sql(`SELECT count(*) FROM auditoria_empresas WHERE empresa_id='${A}'`);

let r = await tema(su, A, { colorPrimario: '  #6D28D9 ', colorAcento: '#0E7490' });
check('CP-331', 'Guardar colores válidos en mayúsculas y con espacios', '200 · en minúsculas', `${r.status} · ${colores(A)}`, r.status === 200 && colores(A) === '#6d28d9 / #0e7490');
check('CP-331', 'La respuesta devuelve solo id y colores', 'id, colorPrimario, colorAcento', Object.keys(r.body).join(', '), Object.keys(r.body).sort().join() === 'colorAcento,colorPrimario,id');
const auditoriaDespues = sql(`SELECT count(*) FROM auditoria_empresas WHERE empresa_id='${A}'`);
console.log(`INFO auditoría de la empresa A antes/después: ${auditoriaAntes}/${auditoriaDespues}`);

const antes = colores(A);
for (const v of ['#fff', 'red', '#GGGGGG', '6d28d9', '#6d28d9ff', 'rgb(0,0,0)', '#000000; --x:1', 123, ['#000000'], { a: 1 }, true]) {
  for (const campo of ['colorPrimario', 'colorAcento']) {
    r = await tema(su, A, { [campo]: v });
    check('CP-332', `${campo} = ${JSON.stringify(v)}`, '400', msj(r), r.status === 400);
  }
}
check('CP-332', 'Los rechazos no cambian lo guardado', antes, colores(A), colores(A) === antes);

// R2 (DEF-36): el acento se mide también sobre el lienzo #eef1f6 y su tinte. #767676 ya no pasa como acento (4.0:1 sobre el lienzo); #6e6e6e es el gris límite que sí pasa. El primario #767676 sigue pasando (texto blanco 4.54:1).
for (const [campo, v, esperado] of [['colorPrimario', '#ffe066', 400], ['colorAcento', '#ffe066', 400], ['colorPrimario', '#777777', 400], ['colorAcento', '#777777', 400], ['colorPrimario', '#ffffff', 400], ['colorPrimario', '#767676', 200], ['colorAcento', '#767676', 400], ['colorAcento', '#6e6e6e', 200], ['colorAcento', '#c2410c', 400], ['colorPrimario', '#c2410c', 200], ['colorPrimario', '#000000', 200]]) {
  r = await tema(su, A, { [campo]: v });
  check('CP-333', `${campo} ${v}`, esperado, msj(r), r.status === esperado);
}
await tema(su, A, { colorPrimario: '#6d28d9', colorAcento: '#0e7490' });
r = await tema(su, A, { colorPrimario: '#14532d', colorAcento: '#ffe066' });
check('CP-333', 'Un color válido y otro sin contraste: no se guarda ninguno', '400 · sin cambios', `${r.status} · ${colores(A)}`, r.status === 400 && colores(A) === '#6d28d9 / #0e7490');

r = await tema(su, A, { colorPrimario: '#14532d' });
check('CP-334', 'Campo ausente no cambia', '#14532d / #0e7490', colores(A), colores(A) === '#14532d / #0e7490');
r = await tema(su, A, { colorAcento: null });
check('CP-334', 'null vuelve al color por defecto', '#14532d / null', `${r.status} · ${colores(A)}`, colores(A) === '#14532d / null');
r = await tema(su, A, { colorPrimario: '' });
check('CP-334', "'' vuelve al color por defecto", 'null / null', `${r.status} · ${colores(A)}`, colores(A) === 'null / null');
r = await tema(su, A, {});
check('CP-334', 'Cuerpo vacío no falla ni cambia', '200 · null / null', `${r.status} · ${colores(A)}`, r.status === 200 && colores(A) === 'null / null');
r = await tema(su, A, { colorPrimario: '#6d28d9', razonSocial: 'Hackeada', estado: 'SUSPENDIDA' });
const razon = sql(`SELECT razon_social FROM empresas WHERE id='${A}'`);
check('CP-334', 'Campos ajenos no se escriben', 'razón social intacta', `${msj(r)} · ${razon}`, razon === 'QA HT08 Empresa A SAC');

await tema(su, A, { colorPrimario: '#6d28d9', colorAcento: '#0e7490' });
for (const [rol, c] of [...Object.entries(usuarios), ['admin de otra empresa', adminB]]) {
  r = await tema(c, A, { colorPrimario: '#000000' });
  check('CP-335', `${rol} no puede cambiar el tema`, '403', msj(r), r.status === 403);
}
r = await tema(null, A, { colorPrimario: '#000000' });
check('CP-335', 'Sin sesión', '401', msj(r), r.status === 401);
r = await tema(su, '35135100-0000-4000-8000-00000000ffff', { colorPrimario: '#000000' });
check('CP-335', 'Empresa inexistente', '404', msj(r), r.status === 404);
r = await tema(su, 'abc', { colorPrimario: '#000000' });
check('CP-335', 'Id inválido', '400', msj(r), r.status === 400);
check('CP-335', 'Los intentos denegados no cambian el tema', '#6d28d9 / #0e7490', colores(A), colores(A) === '#6d28d9 / #0e7490');

// La marca viaja en /auth/me
for (const [rol, c] of Object.entries(usuarios)) {
  r = await api(c, 'GET', '/auth/me');
  const e = r.body.empresa;
  check('CP-337', `/auth/me de ${rol} trae la marca de su empresa`, '#6d28d9 / #0e7490', `${r.status} · ${e?.razonSocial} · ${e?.colorPrimario} / ${e?.colorAcento}`, e?.colorPrimario === '#6d28d9' && e?.colorAcento === '#0e7490');
}
r = await api(adminB, 'GET', '/auth/me');
check('CP-339', 'La empresa B no recibe colores de A', 'colores null', `${r.body.empresa?.razonSocial} · ${r.body.empresa?.colorPrimario} / ${r.body.empresa?.colorAcento}`, r.body.empresa?.colorPrimario === null && r.body.empresa?.colorAcento === null);
r = await api(su, 'GET', '/auth/me');
check('CP-339', 'El superadmin no tiene empresa', 'empresa null', JSON.stringify(r.body.empresa ?? null), (r.body.empresa ?? null) === null);

writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), auditoria: { antes: auditoriaAntes, despues: auditoriaDespues }, resultados }, null, 2));
console.log(`\n${resultados.filter((x) => x.resultado === 'Aprobado').length}/${resultados.length} aprobadas`);
