// QA HU-20 R7 · la precarga de 10 s no debe mostrar un avance anterior: enlace directo → completar módulo 1 → cerrar enseguida → pantalla del curso.
import { chromium, login, id, web, cargada, check, guardar, join, out } from './lib.mjs';
const E = process.env.QA_ETI ?? ""; const b = await chromium.launch({ channel: 'msedge' }), c = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a');
const L = []; p.on('response', (r) => { if (/mis-capacitaciones/.test(r.url())) L.push(`${Date.now() - t0} ${r.request().method()} ${r.status()} ${new URL(r.url()).pathname.slice(-30)}`); });
let t0 = Date.now(); await p.goto(`${web}/trabajador/capacitaciones/${id(657)}/capsulas/${id(677)}/diapositivas`); await p.waitForFunction(() => [...document.querySelectorAll('img[alt^="Diapositiva "]')].some((x) => x.naturalWidth > 0));
await p.keyboard.press('ArrowRight'); await p.waitForTimeout(900); await p.screenshot({ path: join(out, "EV-HU20-R7-avance"+E+"-1-visor.png") });
await p.getByRole('button', { name: /cerrar/i }).last().click().catch((e) => console.log('cerrar', e.message.slice(0, 100))); const tc = Date.now() - t0; await p.waitForTimeout(2500);
const ver = () => p.evaluate(() => (document.querySelector('main') ?? document.body).innerText.replace(/\s+/g, ' ').slice(0, 500)); const a = await ver(), ruta = new URL(p.url()).pathname.slice(-14); await p.screenshot({ path: join(out, "EV-HU20-R7-avance"+E+"-2-tras-cerrar.png") });
await p.waitForTimeout(Math.max(0, 11000 - (Date.now() - t0))); await p.reload(); await p.waitForTimeout(2500); const d = await ver(); await p.screenshot({ path: join(out, "EV-HU20-R7-avance"+E+"-3-recargado.png") });
const n = (t) => (t.match(/\d+ de \d+[^.·]{0,20}|\d+ ?%/g) ?? []).join(' | '); console.log('cerrado a', tc, 'ms ·', ruta, '\nA:', a, '\nD:', d, '\n' + L.join('\n'));
check('CP-1034', `Avance al cerrar el visor a los ${tc} ms de abrir el enlace`, `igual que tras recargar (${n(d)})`, n(a), n(a) === n(d)); guardar("cp1034-avance"+E+".json"); await b.close();
