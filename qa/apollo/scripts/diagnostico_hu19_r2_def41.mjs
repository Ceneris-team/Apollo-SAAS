// QA HU-19 (APO-93) · RONDA 2 · DEF-41: el arrastre (ratón y teclado) deja la cápsula en otra posición.
// Reproduce el fallo en la app real y lo compara con la misma página sin el backdrop-filter de .rounded-ds-card
// (estilo de a846beb), que vuelve la <section> el bloque contenedor del DragOverlay (position: fixed).
// Uso: PLAYWRIGHT_PATH=... node qa/apollo/scripts/diagnostico_hu19_r2_def41.mjs <carpeta-salida>  (fixture HU-19 R2 recién cargado)
import { readFileSync, writeFileSync } from 'node:fs'; import { createRequire } from 'node:module'; import { resolve } from 'node:path';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const out = resolve(process.argv[2] ?? '.');
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://qa-hu19-a.app.localhost:5173';
const URL_CAPS = `${web}/admin/capacitaciones/19190000-0000-4000-8000-000000000208/capsulas`;
const SIN_BLUR = '.ds-app :is(section,article).rounded-ds-card,.ds-app .rounded-ds-card.border{backdrop-filter:none!important}';
const b = await chromium.launch({ channel: 'msedge' });
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE' }); const p = await ctx.newPage();
await p.goto(`${web}/login`); await p.getByLabel('Usuario', { exact: true }).fill('hu19.admin.a'); await p.getByLabel('Contraseña', { exact: true }).fill(PASS);
await p.getByRole('button', { name: /ingresar|iniciar/i }).click(); await p.waitForURL(u => !u.pathname.startsWith('/login'));
const lineas = [];
const log = (...a) => { const t = a.join(' '); lineas.push(t); console.log(t); };
const orden = async () => (await p.getByRole('button', { name: /^Mover «/ }).evaluateAll(bs => bs.map(x => x.getAttribute('aria-label')))).map(s => s.replace(/^Mover «(.*)», posición.*$/, '$1')).join(' / ');
async function abrir(sinBlur) { await p.goto(URL_CAPS); if (sinBlur) await p.addStyleTag({ content: SIN_BLUR }); await p.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor(); }
const asa = t => p.getByRole('button', { name: new RegExp(`^Mover «${t}`) });
for (const sinBlur of [false, true]) {
  const modo = sinBlur ? 'SIN backdrop-filter (control)' : 'App real (con backdrop-filter)';
  await abrir(sinBlur);
  const sec = await asa('Uso de EPP').evaluate(el => { for (let n = el; n; n = n.parentElement) { const s = getComputedStyle(n); if (s.backdropFilter !== 'none' && n.tagName === 'SECTION') return `${n.tagName} backdrop-filter=${s.backdropFilter} top=${Math.round(n.getBoundingClientRect().top)}`; } return 'ninguna sección con backdrop-filter'; });
  log(`== ${modo} · ${sec}`);
  log(`Inicial: ${await orden()}`);
  // Ratón: arrastrar «Uso de EPP» (3) sobre «Bienvenida» (1).
  const a = await asa('Uso de EPP').boundingBox(), c = await asa('Bienvenida').boundingBox();
  await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await p.mouse.down();
  for (let i = 1; i <= 20; i++) { await p.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + ((c.y - a.y - 8) * i) / 20); await p.waitForTimeout(20); }
  await p.waitForTimeout(250);
  const overlay = await p.evaluate(() => { const el = [...document.querySelectorAll('div')].find(d => getComputedStyle(d).position === 'fixed' && /Uso de EPP/.test(d.textContent) && d.getBoundingClientRect().height < 120); return el ? Math.round(el.getBoundingClientRect().top) : null; });
  await p.screenshot({ path: `${out}/EV-DEF-41-${sinBlur ? 'C_control-sin-blur' : 'A_raton-durante-arrastre'}.png` });
  await p.mouse.up(); await p.waitForTimeout(500);
  log(`Ratón «Uso de EPP» → «Bienvenida»: puntero en y=${Math.round(c.y + c.height / 2)} · tarjeta flotante en y=${overlay} · resultado: ${await orden()} (esperado: Uso de EPP / Bienvenida / Reglamento)`);
  if (!sinBlur) await p.screenshot({ path: `${out}/EV-DEF-41-B_raton-al-soltar.png` });
  // Teclado: Espacio, ↑↑, Espacio sobre «Uso de EPP».
  await abrir(sinBlur);
  await asa('Uso de EPP').focus(); await p.keyboard.press('Space'); await p.waitForTimeout(200);
  for (let k = 0; k < 2; k++) { await p.keyboard.press('ArrowUp'); await p.waitForTimeout(200); }
  await p.keyboard.press('Space'); await p.waitForTimeout(500);
  const anuncio = (await p.locator('[id^="DndLiveRegion"]').innerText().catch(() => '')).trim();
  log(`Teclado «Uso de EPP» ↑↑: resultado: ${await orden()} · anuncio: «${anuncio}» (esperado: posición 1)`);
}
writeFileSync(`${out}/diagnostico-def41.txt`, lineas.join('\n') + '\n');
await b.close();
