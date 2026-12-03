// QA HU-06 (APO-28) · Ronda 2 · Control HTTP de autorización por rol tras la corrección de DEF-07.
// El trabajador de dos empresas recibe 403 en las rutas administrativas y 200 en las suyas; sin sesión, 401.
// Uso: node qa/apollo/scripts/verificar_hu06_r2_api.mjs <baseUrl> <salida.json>
// Requiere: fixture HU-44 cargado y API en :3120.
import { readFileSync, writeFileSync } from 'node:fs';
const [base = 'http://127.0.0.1:3120', salida = 'hu06-r2-api.json'] = process.argv.slice(2);
const env = Object.fromEntries(readFileSync('.env.qa.ui', 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: env.QA_UI_PASSWORD, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status}`);
  const cuerpo = await r.json();
  return { cookie: r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; '), cuerpo };
}
const get = async (cookie, ruta) => (await fetch(`${base}/api${ruta}`, { headers: cookie ? { Cookie: cookie } : {} })).status;
const perfiles = {
  'trabajador A': await login('hu44.t1.operario', 'qa-hu44-a'),
  'trabajador B': await login('hu44.tb.operario', 'qa-hu44-b'),
  administrador: await login('hu44.admin.a', 'qa-hu44-a'),
  supervisor: await login('hu44.sup.a', 'qa-hu44-a'),
  superadministrador: await login(env.QA_UI_USUARIO),
};
const resultados = [];
const check = (cp, nombre, esperado, obtenido) => { const ok = esperado === obtenido; resultados.push({ cp, nombre, esperado, obtenido, resultado: ok ? 'Aprobado' : 'Fallido' }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → esperado ${esperado}, obtenido ${obtenido}`); };
// el login devuelve el rol y la empresa correctos
for (const [n, p] of Object.entries(perfiles)) {
  const u = p.cuerpo.usuario ?? p.cuerpo.user ?? {};
  resultados.push({ cp: 'CP-089', nombre: `login ${n}`, rol: u.role ?? u.rol, empresa: u.companySubdomain ?? u.empresa?.razonSocial ?? null, resultado: 'Informativo' });
  console.log(`INFO login ${n} → rol ${u.role ?? u.rol} · empresa ${u.companySubdomain ?? u.empresa?.razonSocial ?? 'sin empresa'}`);
}
const rutasAdmin = ['/usuarios', '/empresas', '/areas', '/puestos', '/sedes', '/trabajos/errores', '/planes'];
for (const n of ['trabajador A', 'trabajador B'])
  for (const r of rutasAdmin) check('CP-nuevo-2', `${n} · GET ${r}`, 403, await get(perfiles[n].cookie, r));
for (const n of ['trabajador A', 'trabajador B']) {
  check('CP-nuevo-2', `${n} · GET /mis-capacitaciones`, 200, await get(perfiles[n].cookie, '/mis-capacitaciones'));
  check('CP-nuevo-2', `${n} · GET /perfil`, 200, await get(perfiles[n].cookie, '/perfil'));
}
check('CP-nuevo-2', 'administrador · GET /mis-capacitaciones (ruta del trabajador)', 403, await get(perfiles.administrador.cookie, '/mis-capacitaciones'));
check('CP-nuevo-2', 'supervisor · GET /empresas (ruta del superadmin)', 403, await get(perfiles.supervisor.cookie, '/empresas'));
check('CP-nuevo-2', 'administrador · GET /empresas (ruta del superadmin)', 403, await get(perfiles.administrador.cookie, '/empresas'));
check('CP-nuevo-2', 'superadministrador · GET /empresas', 200, await get(perfiles.superadministrador.cookie, '/empresas'));
check('CP-nuevo-2', 'sin sesión · GET /mis-capacitaciones', 401, await get(null, '/mis-capacitaciones'));
check('CP-nuevo-2', 'sin sesión · GET /usuarios', 401, await get(null, '/usuarios'));
writeFileSync(salida, JSON.stringify(resultados, null, 2));
const f = resultados.filter(r => r.resultado === 'Fallido').length;
console.log(`\n${resultados.filter(r => r.resultado === 'Aprobado').length} aprobados · ${f} fallidos`);
process.exit(f ? 1 : 0);
