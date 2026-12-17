// QA HU-20 R3 · el Trabajador entra por «Mis capacitaciones» → «Abrir módulo»: ¿ve la diapositiva y puede ampliarla?
// Sin desplazar, desplazando hasta ella y en pantalla completa. Celular vertical/horizontal (táctil) y laptop.
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const browser = await chromium.launch({ channel: 'msedge' });
const M = (w, h, f) => ({ viewport: { width: w, height: h }, deviceScaleFactor: f, isMobile: true, hasTouch: true });
const filas = [];
const medir = (page) => page.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((i) => i.closest('div.absolute.overflow-hidden'));
  if (!img) return null;
  const c = img.parentElement.getBoundingClientRect();
  const x = c.left + c.width / 2, y = c.top + c.height / 2;
  const arriba = document.elementFromPoint(x, y);
  return { w: Math.round(c.width), h: Math.round(c.height), x: Math.round(x), y: Math.round(y), visible: !!arriba && !!arriba.closest('div.absolute.overflow-hidden')?.parentElement, pagina: +visualViewport.scale.toFixed(2), completa: !!document.fullscreenElement };
});
async function pellizco(ctx, page, c) {
  const cdp = await ctx.newCDPSession(page);
  const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], i) => ({ x, y, id: i })) });
  for (let k = 0; k < 3; k++) { await t('touchStart', [[c.x - 15, c.y], [c.x + 15, c.y]]); for (let i = 1; i <= 12; i++) { const d = 15 + i * 8; await t('touchMove', [[c.x - d, c.y], [c.x + d, c.y]]); await page.waitForTimeout(16); } await t('touchEnd', []); await page.waitForTimeout(300); }
  await page.waitForTimeout(800);
}
for (const [pantalla, o] of [['Celular 375×812', M(375, 812, 3)], ['Celular horizontal 812×375', M(812, 375, 3)], ['Celular horizontal 932×430', M(932, 430, 3)]]) {
  for (const paso of ['sin desplazar', 'desplazando hasta la diapositiva', 'pantalla completa']) {
    const ctx = await browser.newContext({ ...o, locale: 'es-PE' }); const page = await ctx.newPage();
    await page.goto(`${web}/login`);
    await page.locator('#subdominio').fill('qa-hu20-a');
    await page.getByLabel('Usuario', { exact: true }).fill('hu20.trab.a');
    await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
    await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    await page.goto(`${web}/trabajador/capacitaciones`);
    await page.getByText('HU20 R2 Publicada · mi puesto').first().waitFor({ timeout: 15000 });
    await page.getByRole('button', { name: /^(empezar|continuar)/i }).or(page.getByRole('link', { name: /^(empezar|continuar)/i })).first().click();
    await page.getByRole('button', { name: /abrir módulo/i }).or(page.getByRole('link', { name: /abrir módulo/i })).first().click();
    await page.waitForTimeout(3500);
    const nombre = `EV-HU20-R3-trab-${pantalla}-${paso}`.replace(/[^\w-]+/g, '-');
    const fila = { pantalla, paso, captura: `${nombre}.png` };
    try {
      if (paso === 'desplazando hasta la diapositiva') { await page.locator('img[alt^="Diapositiva "]').first().evaluate((i) => i.closest('div.absolute.overflow-hidden').scrollIntoView({ block: 'center' })); await page.waitForTimeout(800); }
      if (paso === 'pantalla completa') {
        const b = page.getByRole('button', { name: /pantalla completa/i }).last();
        fila.boton = await b.getAttribute('aria-label');
        await b.click({ timeout: 6000 }); await page.waitForTimeout(1500);
      }
      const a = await medir(page); fila.antes = a;
      await page.screenshot({ path: join(salida, `${nombre}.png`) });
      if (a?.visible) { await pellizco(ctx, page, a); const b = await medir(page); fila.zoom = Math.round((b.w / a.w) * 100); fila.paginaTras = b.pagina; await page.screenshot({ path: join(salida, `${nombre}-ampliada.png`) }); }
    } catch (e) { fila.error = e.message.split('\n')[0]; await page.screenshot({ path: join(salida, `${nombre}.png`) }); }
    filas.push(fila); console.log(JSON.stringify(fila));
    await ctx.close();
  }
}
await browser.close();
writeFileSync(join(salida, 'hu20-r3-horizontal.json'), JSON.stringify(filas, null, 2));
