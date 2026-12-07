// QA HU-19 (APO-93) · RONDA 2 · regresión de impacto de validacion.ts (traducción global de class-validator):
// muestreo de rechazos 400 en otros módulos. Ningún mensaje debe quedar en inglés ni repetido.
// Uso: node qa/apollo/scripts/verificar_hu19_r2_mensajes.mjs <baseUrl> <salida.json>  (fixture HU-19 cargado)
import { readFileSync, writeFileSync } from 'node:fs';
const [base = 'http://127.0.0.1:3000', salida = 'hu19-r2-mensajes.json'] = process.argv.slice(2);
const env = Object.fromEntries(readFileSync('.env.qa.ui', 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const id = (n) => `19190000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function login(usuario, subdominio) {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: env.QA_UI_PASSWORD, ...(subdominio ? { subdominio } : {}) }) });
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
}
async function api(cookie, method, path, body) {
  const r = await fetch(`${base}/api${path}`, { method, headers: { ...(cookie ? { Cookie: cookie } : {}), 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  let j; try { j = await r.json(); } catch { j = null; } return { status: r.status, msgs: [].concat(j?.message ?? []) };
}
const admin = await login('hu19.admin.a', 'qa-hu19-a');
const su = await login(env.QA_UI_USUARIO);
const casos = [
  ['Auth', 'POST /auth/login sin contraseña', null, 'POST', '/auth/login', { usuario: 'x' }],
  ['Auth', 'POST /auth/login con campo extra', null, 'POST', '/auth/login', { usuario: 'x', password: 'y', hack: 1 }],
  ['Usuarios', 'POST /usuarios vacío', admin, 'POST', '/usuarios', {}],
  ['Usuarios', 'POST /usuarios con email inválido y campo extra', admin, 'POST', '/usuarios', { nombres: 'A', apellidos: 'B', email: 'no-es-correo', extra: true }],
  ['Usuarios', 'GET /usuarios?pagina=abc', admin, 'GET', '/usuarios?pagina=abc', undefined],
  ['Sedes', 'POST /sedes vacío', admin, 'POST', '/sedes', {}],
  ['Empresas', 'POST /empresas vacío (superadmin)', su, 'POST', '/empresas', {}],
  ['Empresas', 'PATCH /empresas/:id/tema con color inválido', su, 'PATCH', `/empresas/${id(1)}/tema`, { colorPrimario: 'rojo' }],
  ['Materiales', 'PATCH límite de material con texto', su, 'PATCH', `/empresas/${id(1)}/limite-material`, { maxArchivoBytes: 'mucho' }],
  ['Materiales', 'POST material vacío', admin, 'POST', `/capacitaciones/${id(208)}/materiales`, {}],
  ['Preguntas', 'POST pregunta vacía', admin, 'POST', `/capacitaciones/${id(208)}/preguntas`, {}],
];
const resultados = [];
for (const [modulo, nombre, cookie, m, p, b] of casos) {
  const r = await api(cookie, m, p, b);
  const ingles = r.msgs.filter(x => /\b(should|must|property|is not|each value)\b/i.test(x));
  const repetidos = r.msgs.length !== new Set(r.msgs).size;
  const ok = r.status === 400 && r.msgs.length > 0 && !ingles.length && !repetidos;
  resultados.push({ cp: 'RG-HU19-R2', modulo, nombre, esperado: '400 · mensajes en español sin repetir', obtenido: `${r.status} · ${r.msgs.join(' | ').slice(0, 300)}`, resultado: ok ? 'Aprobado' : 'Fallido' });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${modulo} · ${nombre} → ${r.status} · ${r.msgs.join(' | ').slice(0, 220)}`);
}
const resumen = { aprobados: resultados.filter(x => x.resultado === 'Aprobado').length, fallidos: resultados.filter(x => x.resultado !== 'Aprobado').length, total: resultados.length };
console.log(JSON.stringify(resumen));
writeFileSync(salida, JSON.stringify({ base, fecha: new Date().toISOString(), resumen, resultados }, null, 2));
