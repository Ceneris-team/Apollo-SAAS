// QA HU-20 (APO-97) · ronda 3 · DEF-42 (CP-354), CA2 en 9 pantallas, OBS-58, >100 páginas (CP-822) y material anterior (CP-823).
// Uso: PLAYWRIGHT_PATH=<playwright-core> node qa/apollo/scripts/verificar_hu20_r3_zoom.mjs <carpeta-salida>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = resolve(process.argv[2]); mkdirSync(salida, { recursive: true });
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apo97_r3', '-At', '-c', q], { encoding: 'utf8' }).trim();
const visor = (rol, curso, cap) => `${web}/${rol}/capacitaciones/${id(curso)}/capsulas/${id(cap)}/diapositivas`;
const resultados = [], mediciones = [];
function check(cp, def, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, def, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const estado = (page) => page.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((i) => i.closest('div.absolute.overflow-hidden'));
  if (!img) return null;
  const rc = img.parentElement.getBoundingClientRect(), b = document.querySelector('button[aria-label="Acercar"]');
  const et = [...document.querySelectorAll('span[aria-live="polite"]')].find((s) => /%/.test(s.textContent));
  return { alt: img.alt, ancho: +(img.currentSrc.match(/-(480|1280|2560|5120)\.webp/)?.[1] ?? 0), natural: img.naturalWidth, cajaW: rc.width, dpr: devicePixelRatio,
    relacion: +(img.naturalWidth / (rc.width * devicePixelRatio)).toFixed(2), titulo: b?.title ?? null, des: b?.disabled ?? null,
    etiqueta: et && et.offsetParent !== null ? et.textContent : null };
});
const lista = (page) => page.waitForFunction(() => { const i = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((x) => x.closest('div.absolute.overflow-hidden')); return i && i.complete && i.naturalWidth > 0; }, null, { timeout: 30000 });
const browser = await chromium.launch({ channel: 'msedge' });
async function abrir(opciones, usuario, url, fallos) {
  const ctx = await browser.newContext({ ...opciones, locale: 'es-PE' }); const page = await ctx.newPage();
  page.on('response', (r) => { if (/\.webp/.test(r.url()) && r.status() >= 400) fallos.push(`${r.status()} ${r.url().split('?')[0].slice(-40)}`); });
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.locator('#subdominio').fill('qa-hu20-a');
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.goto(url); await lista(page); await page.waitForTimeout(1200);
  return { ctx, page };
}
async function ampliar(ctx, page, vp, modo) {
  const c = { x: vp.width / 2, y: vp.height / 2 };
  if (modo === 'pellizco') {
    const cdp = await ctx.newCDPSession(page);
    const t = (type, p) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: p.map(([x, y], i) => ({ x, y, id: i })) });
    for (let k = 0; k < 5; k++) { await t('touchStart', [[c.x - 15, c.y], [c.x + 15, c.y]]); for (let i = 1; i <= 15; i++) { const d = 15 + i * 10; await t('touchMove', [[c.x - d, c.y], [c.x + d, c.y]]); await page.waitForTimeout(16); } await t('touchEnd', []); await page.waitForTimeout(250); }
  } else if (modo === 'tecla +') { for (let i = 0; i < 14; i++) { await page.keyboard.press('+'); await page.waitForTimeout(120); } }
  else if (modo === 'Ctrl + rueda') { await page.mouse.move(c.x, c.y); await page.keyboard.down('Control'); for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, -300); await page.waitForTimeout(60); } await page.keyboard.up('Control'); }
  else if (modo === 'doble clic') await page.mouse.dblclick(c.x, c.y);
  await page.waitForTimeout(1000); await lista(page); await page.waitForTimeout(1500);
}
const D = (w, h, f) => ({ viewport: { width: w, height: h }, deviceScaleFactor: f });
const M = (w, h, f) => ({ ...D(w, h, f), isMobile: true, hasTouch: true });
const pantallas = [
  ['PC 1920×1080 ×1', D(1920, 1080, 1)], ['PC 1366×768 ×1', D(1366, 768, 1)], ['PC 1024×768 ×1,25', D(1024, 768, 1.25)], ['Laptop 1536×864 ×1,25', D(1536, 864, 1.25)],
  ['Laptop 1440×900 ×2 retina', D(1440, 900, 2)], ['Monitor 2560×1440 ×1,5', D(2560, 1440, 1.5)],
  ['Celular 375×812 ×3', M(375, 812, 3)], ['Celular horizontal 812×375 ×3', M(812, 375, 3)], ['Tablet 768×1024 ×2', M(768, 1024, 2)],
];
const densas = pantallas.slice(4, 6);
let n = 0;
async function medir(cp, def, pantalla, opciones, modo, url, material, usuario = 'hu20.sup1.a') {
  const fallos = [];
  const { ctx, page } = await abrir(opciones, usuario, url, fallos);
  const a = await estado(page);
  await ampliar(ctx, page, opciones.viewport, modo);
  const b = await estado(page);
  const zoom = Math.round((b.cajaW / a.cajaW) * 100);
  const ev = `EV-CP-${cp.slice(3)}-R3-${String(++n).padStart(2, '0')}_${`${pantalla}-${material}-${modo}`.replace(/[^\w]+/g, '-').replace(/-+$/, '')}.png`;
  await page.screenshot({ path: join(salida, ev) });
  mediciones.push({ cp, pantalla, material, modo, zoom, imagen: b.ancho, natural: b.natural, relacion: b.relacion, titulo: b.titulo, etiqueta: b.etiqueta, fallos });
  await ctx.close();
  const min = zoom <= 201 ? 0.9 : 0.98;
  check(cp, def, `${pantalla} · ${material} · ${modo} · amplía`, 'más de 100 % (≥ 200 % en pantalla densa)', `${zoom} %`, /densa|retina|×1,5|×2$/.test(pantalla) && modo !== 'doble clic' ? zoom >= 199 : zoom > 105, ev);
  check(cp, def, `${pantalla} · ${material} · ${modo} · nítido`, `px imagen / px físicos ≥ ${min}`, `${b.ancho} px · relación ${b.relacion} · fallos de imagen ${fallos.length}`, b.relacion >= min && !fallos.length, ev);
  return b;
}
try {
  for (const [p, o] of pantallas) {
    const tactil = !!o.hasTouch;
    const b = await medir('CP-223', 'DEF-42', p, o, tactil ? 'pellizco' : 'tecla +', visor('supervisor', 201, 501), 'PDF 12');
    if (tactil) check('CP-824', 'OBS-58', `${p} · el tope se ve en pantalla`, '«N % · máx.» visible', b.etiqueta ?? 'no visible', /\d+%.*máx/.test(b.etiqueta ?? ''));
  }
  for (const [p, o] of densas) {
    for (const modo of ['tecla +', 'Ctrl + rueda', 'doble clic']) await medir('CP-354', 'DEF-42', p, o, modo, visor('supervisor', 201, 501), 'PDF 12');
    await medir('CP-354', 'DEF-42', p, o, 'tecla +', visor('supervisor', 201, 503), 'PPTX 50');
    await medir('CP-822', 'DEF-42', p, o, 'tecla +', visor('supervisor', 201, 507), 'PDF 101');
  }
  // Material renderizado antes del arreglo: mismo manifiesto sin la versión de 5120 px.
  const previo = sql(`SELECT render::text FROM materiales_capacitacion WHERE id='${id(311)}'`);
  try {
    sql(`UPDATE materiales_capacitacion SET render = jsonb_set(render,'{anchos}','[480,1280,2560]') WHERE id='${id(311)}'`);
    for (const [p, o] of densas) await medir('CP-823', '—', p, o, 'tecla +', visor('admin', 202, 511), 'render anterior', 'hu20.admin.a');
  } finally { sql(`UPDATE materiales_capacitacion SET render='${previo.replace(/'/g, "''")}'::jsonb WHERE id='${id(311)}'`); }
} finally {
  await browser.close();
  writeFileSync(join(salida, 'hu20-r3-zoom.json'), JSON.stringify({ fecha: new Date().toISOString(), mediciones, resultados }, null, 2));
  const f = resultados.filter((x) => x.resultado !== 'Aprobado').length;
  console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL`);
}
