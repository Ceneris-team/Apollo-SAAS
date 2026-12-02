// QA HU-20 (APO-97) · CP-223: compara el visor ampliado con el mismo recorte del PDF original renderizado a esa escala.
// Uso (desde apps/api, para resolver sharp):
//   PLAYWRIGHT_PATH=<node_modules/playwright> node ../../qa/apollo/scripts/comparar_hu20_zoom.mjs <pdf> <carpeta-salida>
// Requiere API :3120, cliente :4173 y pdftoppm en el PATH. Por cada zoom (150 %, 250 %, 500 %) guarda
// EV-CP-223-D_comparacion-zoom.png: fila = zoom; izquierda = visor, derecha = PDF vectorial a la misma escala.
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { execFileSync } from 'node:child_process';
const req = createRequire(join(process.cwd(), 'package.json'));
const sharp = req('sharp');
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const [pdf, salida] = process.argv.slice(2);
const PASS = readFileSync('../../.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const tmp = mkdtempSync(join(tmpdir(), 'hu20-zoom-'));
const ANCHO_PT = 960; // página 13,333 in × 7,5 in
const W = 360, H = 200; // recorte en px CSS (dpr 1)

const b = await chromium.launch({ channel: 'msedge' });
const p = await (await b.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 })).newPage();
await p.goto('http://localhost:4173/login');
await p.getByLabel('Usuario', { exact: true }).fill('hu20.sup1.a');
await p.getByLabel('Contraseña', { exact: true }).fill(PASS);
await p.getByRole('button', { name: /ingresar|iniciar/i }).click();
await p.waitForURL((u) => !u.pathname.startsWith('/login'));
await p.goto('http://localhost:4173/supervisor/capacitaciones/20200000-0000-4000-8000-000000000201/capsulas/20200000-0000-4000-8000-000000000501/diapositivas');
const caja = () => p.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find((i) => i.closest('div.absolute.overflow-hidden'));
  const r = img.parentElement.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height, src: img.currentSrc.match(/-(\d+)\.webp/)[1], ok: img.complete && img.naturalWidth > 0, zoom: document.body.innerText.match(/(\d+)\s?%/)?.[1] };
});
await p.waitForFunction(() => [...document.querySelectorAll('img[alt="Diapositiva 1 de 12"]')].some((i) => i.complete && i.naturalWidth > 0));
const filas = [];
const datos = [];
for (const objetivo of [150, 250, 500]) {
  await p.keyboard.press('0');
  await p.waitForTimeout(400);
  // Tecla «+» (×1,5 por paso) hasta el zoom objetivo y arrastre para llevar el texto de 6 pt
  // (columna derecha, 60 % del ancho y 36,7 % del alto de la diapositiva) al centro de la pantalla.
  const pasos = { 150: 1, 250: 2, 500: 4 }[objetivo];
  for (let i = 0; i < pasos; i++) { await p.keyboard.press('+'); await p.waitForTimeout(350); }
  await p.waitForTimeout(500);
  let c = await caja();
  const centro = { x: 960, y: 540 };
  const destino = { x: c.x + c.w * 0.6, y: c.y + c.h * 0.367 };
  await p.mouse.move(centro.x, centro.y); await p.mouse.down();
  for (let i = 1; i <= 20; i++) await p.mouse.move(centro.x - ((destino.x - centro.x) * i) / 20, centro.y - ((destino.y - centro.y) * i) / 20);
  await p.mouse.up();
  const punto = centro;
  await p.waitForTimeout(900);
  await p.waitForFunction(() => [...document.querySelectorAll('img[alt^="Diapositiva "]')].some((i) => i.closest('div.absolute.overflow-hidden') && i.complete && /-2560\.webp|-1280\.webp/.test(i.currentSrc)));
  await p.waitForTimeout(700);
  c = await caja();
  const x0 = Math.round(punto.x - W / 2), y0 = Math.round(punto.y - H / 2);
  const visor = join(tmp, `visor-${objetivo}.png`);
  await p.screenshot({ path: visor, clip: { x: x0, y: y0, width: W, height: H } });
  // Referencia: el PDF renderizado con el ancho de la caja y el mismo recorte.
  const dpi = (c.w / ANCHO_PT) * 72;
  const ref = join(tmp, `ref-${objetivo}`);
  execFileSync('pdftoppm', ['-png', '-f', '1', '-l', '1', '-r', dpi.toFixed(4), '-x', String(Math.round(x0 - c.x)), '-y', String(Math.round(y0 - c.y)), '-W', String(W), '-H', String(H), '-singlefile', pdf, ref]);
  datos.push({ zoom: c.zoom, origen: +c.src, cajaW: Math.round(c.w), relacion: +(c.src / c.w).toFixed(2) });
  const etiqueta = (t) => Buffer.from(`<svg width="${W}" height="26"><rect width="100%" height="100%" fill="#0b1220"/><text x="8" y="18" font-family="Arial" font-size="14" fill="#fff">${t}</text></svg>`);
  const col = async (img, t) => sharp({ create: { width: W, height: H + 26, channels: 3, background: '#fff' } }).composite([{ input: etiqueta(t), top: 0, left: 0 }, { input: await sharp(img).resize(W, H).png().toBuffer(), top: 26, left: 0 }]).png().toBuffer();
  const izq = await col(visor, `Visor al ${c.zoom} % · imagen de ${c.src} px en ${Math.round(c.w)} px`);
  const der = await col(`${ref}.png`, `PDF original a la misma escala (referencia)`);
  filas.push(await sharp({ create: { width: W * 2 + 12, height: H + 26, channels: 3, background: '#cbd5e1' } }).composite([{ input: izq, left: 0, top: 0 }, { input: der, left: W + 12, top: 0 }]).png().toBuffer());
}
const alto = filas.length * (H + 26) + (filas.length - 1) * 12;
await sharp({ create: { width: W * 2 + 12, height: alto, channels: 3, background: '#cbd5e1' } })
  .composite(filas.map((f, i) => ({ input: f, left: 0, top: i * (H + 26 + 12) })))
  .png().toFile(join(salida, 'EV-CP-223-D_comparacion-zoom.png'));
writeFileSync(join(salida, 'cp-223-comparacion-zoom.json'), JSON.stringify(datos, null, 1));
console.log(JSON.stringify(datos));
await b.close();
