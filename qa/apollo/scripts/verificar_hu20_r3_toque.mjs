// QA HU-20 R3 · Trabajador en celular por «Abrir módulo»: deslizar, doble toque y aviso de girar (CP-221, CP-224) y primera respuesta de la API (CP-216).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok) { resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`); }
const browser = await chromium.launch({ channel: 'msedge' });
try {
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, locale: 'es-PE' });
  const page = await ctx.newPage(); const cdp = await ctx.newCDPSession(page);
  await page.goto(`${web}/login`);
  await page.locator('#subdominio').fill('qa-hu20-a');
  await page.getByLabel('Usuario', { exact: true }).fill('hu20.trab.a');
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.goto(`${web}/trabajador/capacitaciones`);
  await page.getByText('HU20 R2 Publicada · mi puesto').first().waitFor();
  await page.getByRole('button', { name: /^(empezar|continuar)/i }).or(page.getByRole('link', { name: /^(empezar|continuar)/i })).first().click();
  const respuesta = page.waitForResponse((r) => /\/diapositivas/.test(r.url()) && r.request().resourceType() !== 'document');
  await page.getByRole('button', { name: /abrir módulo/i }).or(page.getByRole('link', { name: /abrir módulo/i })).first().click();
  const cuerpo = await (await respuesta).text(); const j = JSON.parse(cuerpo);
  const conUrl = j.diapositivas.filter((d) => d.urls).length, conPrevia = j.diapositivas.filter((d) => Object.entries(d).some(([k, v]) => /lqip|previa|miniatura/i.test(k) && v)).length;
  check('CP-216', 'Primera respuesta: URLs solo del primer tramo y vista previa de todas', '< 12 URLs de 12 · vista previa en las 12 · respuesta < 100 KB', `${conUrl} con URL · ${conPrevia} con vista previa · ${Math.round(cuerpo.length / 1024)} KB`, conUrl > 0 && conUrl < 12 && conPrevia === 12 && cuerpo.length < 102400);
  await page.waitForTimeout(3000);
  check('CP-221', 'Aviso «Gira el celular» en vertical', 'visible', await page.getByText('Gira el celular').count() ? 'visible' : 'no visible', (await page.getByText('Gira el celular').count()) > 0);
  const est = () => page.evaluate(() => { const i = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((x) => x.closest('div.absolute.overflow-hidden')); const c = i.parentElement.getBoundingClientRect(); return { alt: i.alt, w: c.width, x: c.left + c.width / 2, y: c.top + c.height / 2 }; });
  const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y]) => ({ x, y, id: 0 })) });
  let a = await est();
  await t('touchStart', [[a.x + 120, a.y]]); for (let i = 1; i <= 8; i++) { await t('touchMove', [[a.x + 120 - i * 30, a.y]]); await page.waitForTimeout(16); } await t('touchEnd', []); await page.waitForTimeout(900);
  let b = await est();
  check('CP-224', 'Deslizar hacia la izquierda', 'Diapositiva 2 de 12', b.alt, b.alt === 'Diapositiva 2 de 12');
  for (let k = 0; k < 2; k++) { await t('touchStart', [[b.x, b.y]]); await t('touchEnd', []); await page.waitForTimeout(90); }
  await page.waitForTimeout(1200); const c = await est();
  check('CP-221', 'Doble toque amplía', 'más de 100 %', `${Math.round((c.w / b.w) * 100)} %`, c.w / b.w > 1.05);
  await page.screenshot({ path: join(salida, 'EV-CP-221-R3_doble-toque.png') });
  await ctx.close();
} finally {
  await browser.close();
  writeFileSync(join(salida, 'hu20-r3-toque.json'), JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
}
