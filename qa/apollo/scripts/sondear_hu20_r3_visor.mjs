// QA HU-20 R3 · mide el área de la diapositiva por rol, pantalla y forma de entrada (enlace directo / «Mis capacitaciones»).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const browser = await chromium.launch({ channel: 'msedge' });
const D = (w, h, f) => ({ viewport: { width: w, height: h }, deviceScaleFactor: f });
const M = (w, h, f) => ({ ...D(w, h, f), isMobile: true, hasTouch: true });
const filas = [];
const medir = (page) => page.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((i) => i.closest('div.absolute.overflow-hidden'));
  if (!img) return null;
  const caja = img.parentElement.getBoundingClientRect(), area = img.closest('div.absolute.overflow-hidden').parentElement.getBoundingClientRect();
  return { slide: `${Math.round(caja.width)}×${Math.round(caja.height)}`, area: `${Math.round(area.width)}×${Math.round(area.height)}`, centroVisible: caja.top < innerHeight && caja.bottom > 0 && caja.height > 0, top: Math.round(caja.top), modal: !!document.querySelector('[role="dialog"]') };
});
for (const [pantalla, o] of [['PC 1920', D(1920, 1080, 1)], ['Laptop 1440 ×2', D(1440, 900, 2)], ['Celular 375', M(375, 812, 3)], ['Celular horizontal', M(812, 375, 3)]]) {
  for (const [rol, usuario, entrada] of [['Trabajador', 'hu20.trab.a', 'directo'], ['Trabajador', 'hu20.trab.a', 'mis capacitaciones'], ['Supervisor', 'hu20.sup1.a', 'directo']]) {
    const ctx = await browser.newContext({ ...o, locale: 'es-PE' }); const page = await ctx.newPage();
    await page.goto(`${web}/login`);
    await page.locator('#subdominio').fill('qa-hu20-a');
    await page.getByLabel('Usuario', { exact: true }).fill(usuario);
    await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
    await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
    await page.waitForURL((u) => !u.pathname.startsWith('/login'));
    const nombre = `EV-HU20-R3-visor_${rol}-${entrada}-${pantalla}`.replace(/[^\w.-]+/g, '-');
    try {
      if (entrada === 'directo') await page.goto(rol === 'Trabajador' ? `${web}/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas` : `${web}/supervisor/capacitaciones/${id(201)}/capsulas/${id(501)}/diapositivas`);
      else {
        await page.goto(`${web}/trabajador/capacitaciones`);
        await page.getByText('HU20 R2 Publicada · mi puesto').first().waitFor({ timeout: 15000 });
        await page.getByRole('button', { name: /^(empezar|continuar)/i }).or(page.getByRole('link', { name: /^(empezar|continuar)/i })).first().click();
        await page.waitForTimeout(2500);
        const ver = page.getByRole('link', { name: /ver diapositivas/i }).or(page.getByRole('button', { name: /ver diapositivas/i })).first();
        if (await ver.count()) await ver.click();
      }
      await page.waitForTimeout(4000);
      const m = await medir(page);
      filas.push({ pantalla, rol, entrada, ruta: new URL(page.url()).pathname.replace(/20200000-0000-4000-8000-000000000/g, ''), ...(m ?? { slide: 'sin diapositiva' }), captura: `${nombre}.png` });
    } catch (e) { filas.push({ pantalla, rol, entrada, error: e.message.split('\n')[0] }); }
    await page.screenshot({ path: join(salida, `${nombre}.png`) });
    await ctx.close();
  }
}
await browser.close();
writeFileSync(join(salida, 'hu20-r3-visor.json'), JSON.stringify(filas, null, 2));
for (const f of filas) console.log([f.pantalla, f.rol, f.entrada, f.ruta, 'slide ' + f.slide, 'area ' + f.area, 'top ' + f.top, 'modal ' + f.modal, f.error ?? ''].join(' | '));
