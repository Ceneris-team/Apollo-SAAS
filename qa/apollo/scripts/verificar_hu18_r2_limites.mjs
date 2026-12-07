// QA HU-18 (APO-88) ronda 2 · CP-347: bordes del límite de 5 GB y mensajes en GB/MB. API con S3 sin configurar.
// Uso (desde la raíz): node qa/apollo/scripts/verificar_hu18_r2_limites.mjs <baseUrl> <salida.json>
import { readFileSync, writeFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
const [base, salida] = process.argv.slice(2);
const env = Object.fromEntries(readFileSync('.env.qa.ui', 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const id = n => `18180000-0000-4000-8000-000000000${n}`;
const H = 'A'.repeat(43) + '=', PARTE = 16 * 1024 * 1024;
const login = async (usuario, subdominio) => {
  const r = await fetch(`${base}/api/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: env.QA_UI_PASSWORD, ...(subdominio ? { subdominio } : {}) }) });
  if (r.status !== 200) throw new Error(`login ${usuario}: ${r.status}`);
  return r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ');
};
const api = async (cookie, method, path, body) => {
  const r = await fetch(`${base}/api${path}`, { method, headers: { Cookie: cookie, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; }
  return { status: r.status, body: j };
};
const ini = (nombre, bytes) => ({ clienteId: randomUUID(), nombre, bytes, hashes: Array(Math.ceil(bytes / PARTE)).fill(H) });
const resultados = [];
const caso = (idc, descripcion, esperado, r, ok) => {
  const fila = { cp: 'CP-347', id: idc, descripcion, esperado, status: r.status, respuesta: r.body, resultado: ok ? 'Aprobado' : 'Fallido' };
  resultados.push(fila);
  console.log(`${ok ? 'PASA ' : 'FALLA'} CP-347 ${idc} · ${descripcion} → ${r.status} ${JSON.stringify(r.body).slice(0, 150)}`);
};
const msg = r => [].concat(r.body?.message ?? '').join(' ');
const sinS3 = r => r.status === 503 && r.body?.code === 'ALMACEN_NO_CONFIGURADO';
const su = await login(env.QA_UI_USUARIO), b = await login('hu18.admin.b', 'qa-hu18-b');
const lim = `/empresas/${id('002')}/limite-material`, mat = `/capacitaciones/${id('204')}/materiales`;
let r = await api(su, 'PATCH', lim, { maxArchivoBytes: 5_000_000_000 });
caso('a', 'Configurar exactamente 5 GB', '200 · 5000000000', r, r.status === 200 && r.body?.maxArchivoBytes === 5_000_000_000);
r = await api(su, 'PATCH', lim, { maxArchivoBytes: 5_000_000_001 });
caso('b', 'Configurar 5 GB + 1 byte', '400 en español con el máximo', r, r.status === 400 && /El límite máximo por archivo es 5 GB/.test(msg(r)));
r = await api(b, 'POST', mat, ini('exacto-5gb.mp4', 5_000_000_000));
caso('c', 'Archivo de 5 GB exactos', 'Pasa la validación (503 sin S3)', r, sinS3(r));
r = await api(b, 'POST', mat, ini('mas-uno.mp4', 5_000_000_001));
caso('d', 'Archivo de 5 GB + 1 byte', '413 «… es 5 GB.»', r, r.status === 413 && /es 5 GB\./.test(msg(r)));
r = await api(b, 'POST', mat, ini('sobre-int32.mp4', 2_200_000_000));
caso('e', 'Archivo de 2,2 GB (supera el antiguo INTEGER)', 'Pasa la validación (503)', r, sinS3(r));
await api(su, 'PATCH', lim, { maxArchivoBytes: 750_000_000 });
r = await api(b, 'POST', mat, ini('sobre-750.mp4', 800_000_000));
caso('f', 'Límite 750 MB y archivo de 800 MB', '413 «… es 750 MB.»', r, r.status === 413 && /es 750 MB\./.test(msg(r)));
r = await api(su, 'PATCH', lim, { maxArchivoBytes: 0 });
caso('g', 'Límite 0', '400 en español', r, r.status === 400 && /mayor que cero/.test(msg(r)));
await api(su, 'PATCH', lim, { maxArchivoBytes: 5_000_000_000 });
writeFileSync(salida, JSON.stringify({ resumen: { fecha: new Date().toISOString(), total: resultados.length, aprobados: resultados.filter(x => x.resultado === 'Aprobado').length }, resultados }, null, 2));
