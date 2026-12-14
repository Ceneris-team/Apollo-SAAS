// QA HU-19 (APO-93) · RONDA 3 · smoke y sanity por API sobre dev adbada1: inicio de sesión de los 4 roles, /auth/me,
// cápsulas del curso 208 (editor) y sanity de las zonas tocadas (crear válido, título vacío en español, PPT completo).
import { readFileSync } from 'node:fs';
const env = Object.fromEntries(readFileSync('.env.qa.ui', 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const base = process.argv[2] ?? 'http://127.0.0.1:3000/api';
let fallos = 0;
const ok = (n, c, d) => { if (!c) fallos++; console.log(`${c ? 'OK  ' : 'FAIL'} ${n} → ${d}`); };
async function login(usuario, subdominio) {
  const r = await fetch(`${base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password: env.QA_UI_PASSWORD, ...(subdominio ? { subdominio } : {}) }) });
  return { status: r.status, ck: r.headers.getSetCookie().map(c => c.split(';')[0]).filter(c => c.startsWith('apollo_')).join('; ') };
}
const get = async (ck, p) => { const r = await fetch(`${base}${p}`, { headers: { Cookie: ck } }); return { status: r.status, body: await r.json().catch(() => ({})) }; };
const roles = [['superadmin', 'qa.superadmin', undefined], ['administrador', 'hu19.admin.a', 'qa-hu19-a'], ['supervisor', 'hu19.sup1.a', 'qa-hu19-a'], ['trabajador', 'hu19.trab.a', 'qa-hu19-a']];
const sesiones = {};
for (const [rol, u, sub] of roles) {
  const l = await login(u, sub); sesiones[rol] = l.ck;
  const me = await get(l.ck, '/auth/me');
  ok(`Smoke · inicio de sesión ${rol}`, l.status === 200 && me.status === 200, `login ${l.status} · /auth/me ${me.status} · rol ${me.body?.rol ?? me.body?.usuario?.rol ?? '—'}`);
}
const C208 = '19190000-0000-4000-8000-000000000208', C201 = '19190000-0000-4000-8000-000000000201';
const e = await get(sesiones.administrador, `/capacitaciones/${C208}/capsulas`);
ok('Smoke · editor: lista las cápsulas del curso UI', e.status === 200 && e.body.capsulas?.length === 3, `${e.status} · ${(e.body.capsulas ?? []).map(c => c.titulo).join('|')} · versión ${e.body.version}`);
const m = await get(sesiones.administrador, `/capacitaciones/${C208}/recorrido`);
ok('Smoke · recorrido del curso UI', m.status === 200, `${m.status} · ${JSON.stringify(m.body).slice(0, 120)}`);
const post = (ck, cuerpo) => fetch(`${base}/capacitaciones/${C201}/capsulas`, { method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: ck }, body: JSON.stringify(cuerpo) });
const v = await post(sesiones.supervisor, { tipo: 'VIDEO', titulo: 'Sanity R3', materialId: '19190000-0000-4000-8000-000000000301', inicioSeg: 10, finSeg: 70 });
ok('Sanity · POST de cápsula válida (video 10–70 s)', v.status === 201, String(v.status));
const t = await post(sesiones.supervisor, { tipo: 'VIDEO', titulo: '', materialId: '19190000-0000-4000-8000-000000000301', inicioSeg: 10, finSeg: 70 });
const tj = await t.json().catch(() => ({}));
ok('Sanity · título vacío → 400 en español (OBS-26)', t.status === 400 && !/should|must|is not/i.test(JSON.stringify(tj)), `${t.status} · ${JSON.stringify(tj.message)}`);
const p = await post(sesiones.supervisor, { tipo: 'DIAPOSITIVAS', titulo: 'PPT completo R3', materialId: '19190000-0000-4000-8000-000000000305' });
ok('Sanity · PPT sin contar, presentación completa (OBS-27)', p.status === 201, String(p.status));
const pd = await post(sesiones.supervisor, { tipo: 'DIAPOSITIVAS', titulo: 'PPT desde 999', materialId: '19190000-0000-4000-8000-000000000305', desde: 999, hasta: null });
ok('Sanity · PPT sin contar con «desde» 999 → 400 (OBS-27)', pd.status === 400, `${pd.status} · ${(await pd.text()).slice(0, 140)}`);
console.log(JSON.stringify({ fallos }));
process.exit(fallos ? 1 : 0);
