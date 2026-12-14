// QA HT-08 R2 · OBS-54: el acento del visor (--accent-on-dark) sigue el tema de la empresa y contrasta sobre el fondo negro del visor.
// Uso: PLAYWRIGHT_PATH=... HT08_WEB=http://localhost:4175 node verificar_ht08_visor.mjs <carpeta-salida>
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = process.argv[2];
const env = readFileSync('.env.qa.ui', 'utf8');
const leer = (k) => env.match(new RegExp(`^${k}=(.*)$`, 'm'))[1].replace(/^"|"\r?$|\r$/g, '');
const web = process.env.HT08_WEB ?? 'http://localhost:4173';
const A = '35135100-0000-4000-8000-000000000001';
const browser = await chromium.launch({ channel: 'msedge' });
const entrar = async (usuario, sub) => { const p = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage(); await p.goto(`${web}/login`); await p.locator('#subdominio').fill(sub ?? ''); await p.getByPlaceholder('Tu nombre de usuario').fill(usuario); await p.getByPlaceholder('Tu contraseña').fill(leer('QA_UI_PASSWORD')); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL((u) => !u.pathname.startsWith('/login')); await p.waitForLoadState('networkidle'); return p; };
const su = await entrar(leer('QA_UI_USUARIO'));
const res = [];
for (const [p, a] of [[null, null], ['#14532d', '#9d174d'], ['#9a3412', '#0f766e']]) {
  await su.evaluate(async ([id, p, a]) => fetch(`/api/empresas/${id}/tema`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ colorPrimario: p, colorAcento: a }) }), [A, p, a]);
  const t = await entrar('ht08.trab.a', 'qa-ht08-a');
  const r = await t.evaluate(() => {
    const el = document.createElement('div'); el.className = 'text-accent-on-dark'; document.body.appendChild(el);
    const c = document.createElement('canvas').getContext('2d'); c.fillStyle = getComputedStyle(el).color; const v = c.fillStyle;
    const lum = (h) => { const x = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((s) => (s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4)); return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2]; };
    return { color: v, contrasteSobreNegro: Math.round(((lum(v) + 0.05) / 0.05) * 100) / 100 };
  });
  res.push({ tema: a ?? 'Apollo', ...r });
  console.log(`${r.contrasteSobreNegro >= 3 ? 'OK  ' : 'FAIL'} OBS-54 · acento ${a ?? 'Apollo'} → --accent-on-dark ${r.color} · ${r.contrasteSobreNegro}:1 sobre #000`);
  await t.context().close();
}
await su.evaluate(async (id) => fetch(`/api/empresas/${id}/tema`, { method: 'PATCH', credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ colorPrimario: null, colorAcento: null }) }), A);
writeFileSync(`${salida}/ht08-visor.json`, JSON.stringify({ fecha: new Date().toISOString(), res }, null, 2));
await browser.close();
