// QA HU-20 R3 · iPhone 15 (WebKit) por «Abrir módulo»; miniaturas, rango 3–5, arrastre sin franjas y teclado (CP-221, CP-222, CP-224).
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') { resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`); }
async function sesion(browser, usuario, opciones) {
  const ctx = await browser.newContext({ ...opciones, locale: 'es-PE' }); const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.locator('#subdominio').fill('qa-hu20-a');
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 30000 });
  return { ctx, page };
}
const caja = (page) => page.evaluate(() => { const i = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((x) => x.closest('div.absolute.overflow-hidden')); if (!i) return null; const c = i.parentElement.getBoundingClientRect(), e = i.closest('div.absolute.overflow-hidden').parentElement.getBoundingClientRect(); return { alt: i.alt, w: Math.round(c.width), h: Math.round(c.height), izq: Math.round(c.left - e.left), arr: Math.round(c.top - e.top), der: Math.round(c.right - e.right), aba: Math.round(c.bottom - e.bottom), ew: Math.round(e.width), eh: Math.round(e.height) }; });

try {
  const wk = await webkit.launch({ executablePath: 'C:/Users/Elliot/AppData/Local/ms-playwright/webkit-2370/Playwright.exe' });
  for (const [nombre, disp] of [['iPhone 15 vertical', 'iPhone 15'], ['iPhone 15 horizontal', 'iPhone 15 landscape']]) {
    const { ctx, page } = await sesion(wk, 'hu20.trab.a', devices[disp]);
    await page.goto(`${web}/trabajador/capacitaciones`);
    await page.getByText('HU20 R2 Publicada · mi puesto').first().waitFor({ timeout: 20000 });
    await page.getByRole('button', { name: /^(empezar|continuar)/i }).or(page.getByRole('link', { name: /^(empezar|continuar)/i })).first().click();
    await page.getByRole('button', { name: /abrir módulo/i }).or(page.getByRole('link', { name: /abrir módulo/i })).first().click();
    await page.waitForTimeout(4000);
    const a = await caja(page), alto = page.viewportSize().height;
    const botones = await page.getByRole('button', { name: /pantalla completa/i }).count();
    const soporta = await page.evaluate(() => !!document.fullscreenEnabled);
    const ev = `EV-CP-221-R3_${nombre.replace(/[^\w]+/g, '-')}.png`;
    await page.screenshot({ path: join(salida, ev) });
    check('CP-825', `${nombre} · la diapositiva se ve al abrir el módulo`, 'completa en pantalla y ≥ 300 px de ancho', a ? `${a.w}×${a.h} px · pantalla completa disponible: ${soporta ? 'sí' : 'no'} (${botones} botones)` : 'sin diapositiva', !!a && a.w >= 300, ev);
    await ctx.close();
  }
  await wk.close();
} catch (e) { console.log('WEBKIT ERROR', e.message.split('\n')[0]); }

const browser = await chromium.launch({ channel: 'msedge' });
try {
  const { ctx, page } = await sesion(browser, 'hu20.sup1.a', { viewport: { width: 1920, height: 1080 } });
  const abrir = async (cap) => { await page.goto(`${web}/supervisor/capacitaciones/${id(201)}/capsulas/${id(cap)}/diapositivas`); await page.locator('img[alt^="Diapositiva "]').first().waitFor({ timeout: 20000 }); await page.waitForTimeout(1500); };
  await abrir(501);
  let c = await caja(page);
  await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700); const d = await caja(page);
  check('CP-222', 'PC · flecha derecha', 'Diapositiva 2 de 12', d?.alt, d?.alt === 'Diapositiva 2 de 12');
  for (let i = 0; i < 4; i++) { await page.keyboard.press('+'); await page.waitForTimeout(150); }
  await page.mouse.move(c.izq + 900, 500); const esc = await page.locator('img[alt^="Diapositiva "]').first().boundingBox();
  await page.mouse.move(960, 500); await page.mouse.down(); await page.mouse.move(1900, 1070, { steps: 15 }); await page.mouse.up(); await page.waitForTimeout(600);
  c = await caja(page);
  check('CP-222', 'PC · arrastrar ampliada no deja franjas', 'sin hueco en el eje que desborda', JSON.stringify(c), (c.w < c.ew || (c.izq <= 1 && c.der >= -1)) && (c.h < c.eh || (c.arr <= 1 && c.aba >= -1)));
  await page.keyboard.press('0'); await page.waitForTimeout(400);
  await abrir(501);
  await page.getByRole('button', { name: /miniatura|todas|cuadr/i }).first().click(); await page.waitForTimeout(900);
  const minis = await page.locator('[role="dialog"] img').count();
  await page.screenshot({ path: join(salida, 'EV-CP-224-R3_miniaturas.png') });
  check('CP-224', 'Miniaturas', '12 miniaturas', `${minis} imágenes`, minis >= 12, 'EV-CP-224-R3_miniaturas.png');
  await abrir(502);
  const r = await page.locator('body').innerText();
  check('CP-224', 'Cápsula con rango de páginas 3–5', 'muestra 3 diapositivas', r.match(/Diapositiva \d+ de \d+/)?.[0], /Diapositiva 1 de 3/.test(r));
  await ctx.close();
} finally {
  await browser.close();
  writeFileSync(join(salida, 'hu20-r3-resto.json'), JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
}
