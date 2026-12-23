import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium, webkit, devices } = require(process.env.PLAYWRIGHT_PATH);
const [mode, output] = process.argv.slice(2);
const password = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const viewer = (cap) => `${web}/supervisor/capacitaciones/${id(201)}/capsulas/${id(cap)}/diapositivas`;
const results = [];

async function login(page, user) {
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(user);
  await page.locator('#subdominio').fill('qa-hu20-a');
  await page.getByLabel('Contraseña', { exact: true }).fill(password);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((url) => url.pathname !== '/login', { timeout: 20000 });
}

const image = (page) => page.locator('div.absolute.overflow-hidden img[alt^="Diapositiva "]').first();
async function loaded(page) {
  await image(page).waitFor();
  await image(page).evaluate((element) => element.decode());
}

async function measurement(page) {
  return image(page).evaluate((img) => {
    const box = img.parentElement.getBoundingClientRect();
    const root = img.closest('.visor-diapositivas');
    const rootBox = root?.getBoundingClientRect();
    const hit = document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2);
    return {
      x: Math.round(box.x), y: Math.round(box.y),
      width: Math.round(box.width), height: Math.round(box.height), visible: hit === img || img.parentElement.contains(hit),
      whole: [[box.x+3,box.y+3],[box.right-3,box.y+3],[box.x+3,box.bottom-3],[box.right-3,box.bottom-3]].filter(([x,y])=>{const h=document.elementFromPoint(x,y);return h&&root?.contains(h)}).length,
      viewport: [innerWidth, innerHeight],
      viewer: rootBox ? [Math.round(rootBox.width), Math.round(rootBox.height)] : null,
      full: root?.dataset.completa,
      natural: img.naturalWidth, dpr: devicePixelRatio,
      ratio: +(img.naturalWidth / (box.width * devicePixelRatio)).toFixed(2),
      alt: img.alt,
    };
  });
}

async function capture(page, filename) {
  await page.screenshot({ path: join(output, filename) });
  return filename;
}

function record(row) {
  results.push(row);
  console.log(JSON.stringify(row));
}

async function course(page) {
  await login(page, 'hu20.trab.a');
  await page.goto(`${web}/trabajador/capacitaciones`);
  const card = page.getByText('HU20 R2 Publicada · mi puesto').first();
  await card.waitFor();
  const open = /^(empezar|continuar)/i;
  await page.getByRole('button', { name: open }).or(page.getByRole('link', { name: open })).first().click();
  const module = /abrir módulo/i;
  await page.getByRole('button', { name: module }).or(page.getByRole('link', { name: module })).first().click();
  await loaded(page);
}

async function mobile(browser, model, options) {
  const context = await browser.newContext({ ...options, locale: 'es-PE' });
  try {
    if (mode === 'edge-fallback') {
      await context.addInitScript(() => {
        Object.defineProperty(Element.prototype, 'requestFullscreen', { value: undefined });
      });
    }
    const page = await context.newPage();
    await course(page);
    await page.waitForTimeout(3500);
    const inline = await measurement(page);
    const inlineCapture = await capture(page, `EV-CP-825-${model}-integrado.png`);
    await page.getByRole('button', { name: 'Pantalla completa', exact: true }).last().click();
    await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor();
    await page.waitForTimeout(1500);
    const full = await measurement(page);
    const fullCapture = await capture(page, `EV-CP-825-${model}-completa.png`);
    if (mode === 'edge-fallback') await page.keyboard.press('Escape');
    else await page.getByRole('button', { name: 'Salir de pantalla completa' }).click();
    await page.getByRole('button', { name: 'Pantalla completa', exact: true }).last().waitFor();
    record({ cp: 'CP-825', model, inline, full, inlineCapture, fullCapture,
      inlinePass: inline.visible && inline.width >= 300,
      fullPass: full.visible && full.width > inline.width && full.viewer?.[0] >= full.viewport[0] - 2 });
  } finally {
    await context.close();
  }
}

const ULTIMA = Number(process.env.QA_ULTIMA ?? 101);
async function desktop(browser, model, viewport, dpr, cap) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: dpr, locale: 'es-PE' });
  try {
    const page = await context.newPage();
    await login(page, 'hu20.sup1.a');
    await page.goto(viewer(cap));
    await loaded(page);
    await page.getByRole('button', { name: 'Pantalla completa', exact: true }).last().click();
    await page.getByRole('button', { name: 'Salir de pantalla completa' }).waitFor();
    for (const number of cap === 501 ? [1] : [1, ULTIMA]) {
      if (number === ULTIMA) {
        const thumbs = page.getByRole('button', { name: /miniatura|todas|cuadr/i }).first();
        await thumbs.click();
        await page.getByRole('button', { name: `Ir a la diapositiva ${ULTIMA}`, exact: true }).click();
        await page.waitForFunction((u) => document.querySelector(`div.absolute.overflow-hidden img[alt="Diapositiva ${u} de ${u}"]`), ULTIMA);
        await loaded(page);
      }
      await page.keyboard.press('0');
      await page.waitForTimeout(500);
      const before = await measurement(page);
      for (let i = 0; i < 14; i++) {
        await page.keyboard.press('+');
        await page.waitForTimeout(120);
      }
      await page.waitForTimeout(1500);
      await loaded(page);
      const after = await measurement(page);
      const x = viewport.width / 2;
      const y = viewport.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + 160, y + 70, { steps: 12 });
      await page.mouse.up();
      const dragged = await measurement(page);
      const cp = mode === 'largo' ? 'CP-998' : mode === 'legacy' ? 'CP-823' : mode === 'desktop-short' ? 'CP-354' : 'CP-822';
      const file = await capture(page, `EV-${cp}-${model}-pagina-${number}${process.argv[4]??''}.png`);
      record({ cp, model, number, before, after, dragged, file,
        zoom: Math.round(after.width / before.width * 100), sharp: after.ratio >= 0.98,
        pan: after.x !== dragged.x || after.y !== dragged.y });
    }
  } finally {
    await context.close();
  }
}

const browser = await (mode === 'iphone'
  ? webkit.launch({ executablePath: process.env.WK })
  : chromium.launch({ channel: 'msedge' }));
try {
  if (mode === 'smoke' || mode === 'sanity') {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    if (mode === 'smoke') {
      for (const url of [web, `${web}/api/`, 'http://127.0.0.1:3120/api/']) {
        const response = await fetch(url);
        record({ url, status: response.status });
        assert(response.ok);
      }
      await course(page);
      record({ login: 'OK', course: await measurement(page), file: await capture(page, 'EV-HU20-R6-smoke.png') });
    } else {
      await login(page, 'hu20.sup1.a');
      await page.goto(viewer(501));
      await loaded(page);
      record({ happy: await measurement(page) });
      await page.goto(viewer(505));
      await page.getByText('No se pueden mostrar estas diapositivas').waitFor({ timeout: 10000 });
      record({ negative: 'Material no convertible', file: await capture(page, 'EV-HU20-R6-sanity-error.png') });
    }
  } else if (mode === 'iphone') {
    await mobile(browser, 'iphone15-vertical', devices['iPhone 15']);
    await mobile(browser, 'iphone15-horizontal', devices['iPhone 15 landscape']);
  } else if (mode === 'edge-mobile') {
    for (const [width, height] of (process.argv[4]==='v'?[[375, 812], [430, 932]]:[[812, 375], [932, 430]])) {
      await mobile(browser, `edge-${width}x${height}`, { viewport: { width, height }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
    }
  } else if (mode === 'edge-fallback') {
    await mobile(browser, 'edge-fallback-844x390', { viewport: { width: 844, height: 390 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
  } else if (mode === 'desktop' || mode === 'legacy' || mode === 'largo') {
    const capsule = mode === 'largo' ? Number(process.env.QA_CAPSULA) : mode === 'legacy' ? 508 : 507;
    await desktop(browser, 'retina', { width: 1440, height: 900 }, 2, capsule);
    await desktop(browser, 'monitor', { width: 2560, height: 1440 }, 1.5, capsule);
  } else if (mode === 'desktop-short') {
    await desktop(browser, 'monitor-pdf12', { width: 2560, height: 1440 }, 1.5, 501);
  }
} finally {
  writeFileSync(join(output, `hu20-r6-${mode}${process.argv[4]??''}.json`), JSON.stringify(results, null, 2));
  await browser.close();
}
