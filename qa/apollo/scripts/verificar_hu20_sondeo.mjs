// QA HU-20 (APO-97) · CP-220: cuenta las consultas del visor mientras el render está en PROCESANDO.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu20_sondeo.mjs [segundos]
// Antes: dejar el material 311 en PROCESANDO con concesión vigente (el worker no lo toma).
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const segundos = +(process.argv[2] ?? 30);
const b = await chromium.launch({ channel: 'msedge' });
const p = await (await b.newContext()).newPage();
await p.goto('http://localhost:4173/login');
await p.getByLabel('Usuario', { exact: true }).fill('hu20.admin.a');
await p.getByLabel('Contraseña', { exact: true }).fill(PASS);
await p.getByRole('button', { name: /ingresar|iniciar/i }).click();
await p.waitForURL((u) => !u.pathname.startsWith('/login'));
const pet = [];
const t0 = Date.now();
p.on('response', async (r) => {
  if (!r.url().includes('/diapositivas')) return;
  let estado = '';
  try { estado = (await r.json()).estado; } catch {}
  pet.push(`${((Date.now() - t0) / 1000).toFixed(1)} s · ${r.status()} · ${estado}`);
});
await p.goto('http://localhost:4173/admin/capacitaciones/20200000-0000-4000-8000-000000000202/capsulas/20200000-0000-4000-8000-000000000511/diapositivas');
await p.waitForTimeout(segundos * 1000);
console.log(JSON.stringify({ segundos, consultas: pet.length, peticiones: pet, pantalla: (await p.locator('[role=status]').allInnerTexts()).join(' | ').replace(/\s+/g, ' ').slice(0, 140) }, null, 1));
await b.close();
