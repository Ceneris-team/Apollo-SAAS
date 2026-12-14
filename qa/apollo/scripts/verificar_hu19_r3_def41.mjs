// QA HU-19 (APO-93) · RONDA 3 · re-testing de DEF-41 sobre dev adbada1 (arreglo 8327376: portal del DragOverlay + sin backdrop-filter).
// Ratón (con medición de la tarjeta flotante), teclado, táctil (CDP) y vista real del trabajador (CA2).
// Uso: PLAYWRIGHT_PATH=<playwright-core> node def41_r3.mjs <carpeta-salida>   (fixture preparar_hu19_r2_fixture.sql recién cargado)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = resolve(process.argv[2]);
mkdirSync(salida, { recursive: true });
const env = Object.fromEntries(readFileSync('.env.qa.ui', 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = env.QA_UI_PASSWORD;
const web = 'http://qa-hu19-a.app.localhost:5173';
const id = (n) => `19190000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CURSO = id(208);
const URL_CAPS = `${web}/admin/capacitaciones/${CURSO}/capsulas`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre, completa = true) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa }); return `${nombre}.png`; };
const titulo = (s) => s.replace(/^Mover «(.*)», posición.*$/, '$1');
const lista = async (page) => (await page.getByRole('button', { name: /^Mover «/ }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')))).map(titulo);
const vista = (page) => page.locator('aside[aria-labelledby="titulo-vista"] ol li p.text-sm').allInnerTexts();
const asa = (page, t) => page.getByRole('button', { name: new RegExp(`^Mover «${t}»`) });
const ORIGINAL = 'Bienvenida|Reglamento|Uso de EPP';

async function entrar(browser, usuario, opts = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE', ...opts });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 });
  return { ctx, page };
}
async function abrirEditor(page) {
  await page.goto(URL_CAPS);
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
}
async function descartar(page) {
  const d = page.getByRole('button', { name: 'Descartar' });
  if (await d.isVisible()) { await d.click(); await page.waitForTimeout(300); }
}
// Mide la tarjeta flotante (position: fixed con el título arrastrado) frente al puntero.
const tarjeta = (page, t) => page.evaluate((t) => {
  const el = [...document.querySelectorAll('body *')].find(e => getComputedStyle(e).position === 'fixed' && e.textContent.includes(t) && e.getBoundingClientRect().height > 20 && e.getBoundingClientRect().height < 200);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { cy: Math.round(r.y + r.height / 2), top: Math.round(r.y), h: Math.round(r.height), hijoDeBody: el.parentElement === document.body || el.closest('body > div:not(#root)') !== null };
}, t);

const browser = await chromium.launch({ channel: 'msedge' });
try {
  // ================= RATÓN =================
  const { ctx, page } = await entrar(browser, 'hu19.admin.a');
  await abrirEditor(page);
  check('CP-167', 'Estado inicial del curso', ORIGINAL, (await lista(page)).join('|'), (await lista(page)).join('|') === ORIGINAL);

  // 1) camino feliz: 3.ª («Uso de EPP») sobre 1.ª («Bienvenida») con ratón, midiendo la tarjeta flotante durante el arrastre.
  const a = await asa(page, 'Uso de EPP').boundingBox();
  const b = await asa(page, 'Bienvenida').boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  const y0 = a.y + a.height / 2, y1 = b.y + b.height / 2;
  let ultimoY = y0;
  for (let i = 1; i <= 24; i++) { ultimoY = y0 + ((y1 - y0) * i) / 24; await page.mouse.move(a.x + a.width / 2, ultimoY); }
  await page.waitForTimeout(250);
  const t = await tarjeta(page, 'Uso de EPP');
  let ev = await foto(page, 'EV-DEF-41-R3-A_raton-durante-arrastre', false);
  const desfase = t ? Math.abs(t.cy - ultimoY) : null;
  check('CP-167', 'Durante el arrastre la tarjeta flotante sigue al puntero (en R2 iba 130 px por debajo)', '≤ 40 px de desfase vertical', t ? `desfase ${desfase} px · tarjeta en <body>=${t.hijoDeBody}` : 'sin tarjeta flotante', t !== null && desfase <= 40, ev);
  await page.mouse.up();
  await page.waitForTimeout(400);
  let l = await lista(page);
  ev = await foto(page, 'EV-DEF-41-R3-B_raton-al-soltar');
  check('CP-167', '«Uso de EPP» soltada sobre «Bienvenida» queda 1.ª (en R2 seguía 3.ª)', 'Uso de EPP | Bienvenida | Reglamento', l.join('|'), l.join('|') === 'Uso de EPP|Bienvenida|Reglamento', ev);
  const barra = page.getByRole('region', { name: 'Cambios de orden sin guardar' });
  check('CP-167', 'Aparece la barra «Guardar orden / Descartar» y la vista aún muestra el orden guardado', 'barra visible · vista sin cambios', `barra=${await barra.isVisible()} · vista: ${(await vista(page)).join('|')}`, await barra.isVisible() && (await vista(page)).join('|') === ORIGINAL);

  // 2) negativa: soltar fuera de la lista no cambia el orden.
  await descartar(page);
  const c = await asa(page, 'Reglamento').boundingBox();
  await page.mouse.move(c.x + c.width / 2, c.y + c.height / 2); await page.mouse.down();
  for (let i = 1; i <= 12; i++) await page.mouse.move(c.x + c.width / 2 + i * 60, c.y + c.height / 2);
  await page.mouse.up(); await page.waitForTimeout(300);
  l = await lista(page);
  check('CP-167', 'Negativa: soltar fuera de la lista no cambia el orden ni muestra la barra', ORIGINAL, `${l.join('|')} · barra=${await barra.isVisible()}`, l.join('|') === ORIGINAL && !(await barra.isVisible()));

  // 3) otros destinos: 1.ª sobre 3.ª (hacia abajo) y 2.ª sobre 1.ª.
  await arrastrarYComprobar(page, 'Bienvenida', 'Uso de EPP', 'Reglamento|Uso de EPP|Bienvenida', 'EV-DEF-41-R3-C_raton-hacia-abajo');
  await descartar(page);
  await arrastrarYComprobar(page, 'Reglamento', 'Bienvenida', 'Reglamento|Bienvenida|Uso de EPP', 'EV-DEF-41-R3-D_raton-segunda-a-primera');

  // 4) guardar, recargar y ver la vista previa del recorrido (CA2).
  await page.getByRole('button', { name: 'Guardar orden' }).click();
  await barra.waitFor({ state: 'hidden', timeout: 8000 });
  await page.reload();
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  l = await lista(page);
  ev = await foto(page, 'EV-DEF-41-R3-E_guardado-y-recargado');
  check('CP-167', 'Guardar y recargar: el orden persiste en la lista y en la vista del editor', 'Reglamento | Bienvenida | Uso de EPP', `${l.join('|')} · vista: ${(await vista(page)).join('|')}`, l.join('|') === 'Reglamento|Bienvenida|Uso de EPP' && (await vista(page)).join('|') === l.join('|'), ev);
  await page.goto(`${web}/admin/capacitaciones/${CURSO}/recorrido`);
  await page.waitForLoadState('networkidle');
  const texto = await page.locator('main').innerText();
  const pos = ['Reglamento', 'Bienvenida', 'Uso de EPP'].map(x => texto.indexOf(x));
  ev = await foto(page, 'EV-DEF-41-R3-F_vista-previa-recorrido');
  check('CP-167', 'Vista previa /recorrido en el orden guardado', 'Reglamento → Bienvenida → Uso de EPP', pos.join(' < '), pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])), ev);

  // ================= TECLADO =================
  await abrirEditor(page);
  await descartar(page);
  await asa(page, 'Uso de EPP').focus();
  await page.keyboard.press('Space'); await page.waitForTimeout(200);
  const anuncios = [];
  const regionPropia = () => page.locator('[id^="DndLiveRegion"]').filter({ hasText: /«/ }).first().innerText().catch(() => '');
  anuncios.push(await regionPropia());
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200); anuncios.push(await regionPropia());
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(200); anuncios.push(await regionPropia());
  ev = await foto(page, 'EV-DEF-41-R3-G_teclado-durante', false);
  await page.keyboard.press('Space'); await page.waitForTimeout(400);
  const final = await regionPropia();
  l = await lista(page);
  ev = await foto(page, 'EV-DEF-41-R3-H_teclado-al-soltar');
  check('CP-168', 'Teclado: Espacio, ↑, ↑, Espacio sobre «Uso de EPP» (3.ª) la deja 1.ª (en R2 la dejaba 3.ª)', 'Uso de EPP primera · anuncio «quedó en la posición 1»', `${l.join('|')} · «${final.trim()}»`, l[0] === 'Uso de EPP' && /quedó en la posición 1/.test(final), ev);
  check('CP-168', 'Teclado: los anuncios intermedios coinciden con la posición real', 'pasaría a la posición 3 → 2 → 1', anuncios.map(x => x.replace(/.*posición (\d).*/, '$1')).join(' → '), anuncios.map(x => x.replace(/.*posición (\d).*/, '$1')).join('|') === '3|2|1');
  // Escape cancela
  await descartar(page);
  await asa(page, 'Uso de EPP').focus();
  await page.keyboard.press('Space'); await page.waitForTimeout(150);
  await page.keyboard.press('ArrowUp'); await page.waitForTimeout(150);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  l = await lista(page);
  check('CP-168', 'Negativa: Escape cancela el arrastre con teclado', 'Orden sin cambios · sin barra', `${l.join('|')} · barra=${await barra.isVisible()}`, l.join('|') === 'Reglamento|Bienvenida|Uso de EPP' && !(await barra.isVisible()));
  await ctx.close();

  // ================= TÁCTIL (CDP) =================
  for (const [etiqueta, vp] of [['1440', { width: 1440, height: 900 }], ['375', { width: 375, height: 812 }]]) {
    const s = await entrar(browser, 'hu19.admin.a', { viewport: vp, hasTouch: true, isMobile: vp.width < 600 });
    await abrirEditor(s.page);
    await descartar(s.page);
    const cdp = await s.ctx.newCDPSession(s.page);
    const ini = (await lista(s.page));
    const o = await asa(s.page, ini[2]).boundingBox();
    const d = await asa(s.page, ini[0]).boundingBox();
    const ox = o.x + o.width / 2, oy = o.y + o.height / 2, dy = d.y + d.height / 2;
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: ox, y: oy }] });
    await s.page.waitForTimeout(260); // TouchSensor: 150 ms de pulsación
    let ultimo = oy;
    for (let i = 1; i <= 20; i++) { ultimo = oy + ((dy - oy) * i) / 20; await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: ox, y: ultimo }] }); await s.page.waitForTimeout(16); }
    await s.page.waitForTimeout(200);
    const tt = await tarjeta(s.page, ini[2]);
    ev = await foto(s.page, `EV-DEF-41-R3-I_tactil-${etiqueta}-durante`, false);
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await s.page.waitForTimeout(400);
    l = await lista(s.page);
    ev = await foto(s.page, `EV-DEF-41-R3-J_tactil-${etiqueta}-al-soltar`);
    check('CP-167T', `Táctil (${etiqueta} px): «${ini[2]}» (3.ª) mantenida 260 ms y soltada sobre «${ini[0]}»`, `${ini[2]} queda 1.ª · tarjeta ≤ 40 px del dedo`, `${l.join('|')} · tarjeta ${tt ? `desfase ${Math.abs(tt.cy - ultimo)} px` : 'no vista'}`, l[0] === ini[2] && tt !== null && Math.abs(tt.cy - ultimo) <= 40, ev);
    await descartar(s.page);
    // negativa táctil: un toque corto y un desplazamiento rápido (sin mantener) no reordena.
    const p0 = await asa(s.page, ini[1]).boundingBox();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: p0.x + p0.width / 2, y: p0.y + p0.height / 2 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: p0.x + p0.width / 2, y: p0.y + p0.height / 2 + 120 }] });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await s.page.waitForTimeout(300);
    l = await lista(s.page);
    check('CP-167T', `Táctil (${etiqueta} px): un deslizamiento sin pulsación larga no reordena (queda el desplazamiento de la página)`, `orden sin cambios`, l.join('|'), l.join('|') === ini.join('|'));
    await s.ctx.close();
  }

  // ================= VISTA REAL DEL TRABAJADOR (CA2) =================
  // El curso 208 ya quedó guardado como Reglamento | Bienvenida | Uso de EPP. Se publica y se asigna al trabajador por SQL (el flujo de publicación es de otra HU).
  sql(`UPDATE capacitaciones SET estado='PUBLISHED' WHERE id='${CURSO}'`);
  sql(`INSERT INTO asignaciones_trabajador (empresa_id, capacitacion_id, usuario_id) VALUES ('${id(1)}','${CURSO}','${id(104)}') ON CONFLICT DO NOTHING`);
  const w = await entrar(browser, 'hu19.trab.a');
  await w.page.goto(`${web}/trabajador`);
  const r = await w.page.evaluate(async (u) => { const x = await fetch(u, { credentials: 'include' }); return { status: x.status, cuerpo: await x.json().catch(() => ({})) }; }, `${web}/api/mis-capacitaciones/${CURSO}/capsulas`);
  const cuerpo = r.cuerpo;
  const orden = (cuerpo.capsulas ?? []).map(x => x.titulo);
  check('CP-167', 'Vista del trabajador (API real mis-capacitaciones/:id/capsulas) respeta el orden guardado', 'Reglamento | Bienvenida | Uso de EPP', `${r.status} · ${orden.join('|')}`, r.status === 200 && orden.join('|') === 'Reglamento|Bienvenida|Uso de EPP');
  await w.ctx.close();
} catch (e) {
  let k = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${salida}/_error-${k++}.png`, fullPage: true }).catch(() => {});
  check('ERROR', 'Ejecución interrumpida', 'Sin errores', e.message.split('\n')[0], false);
} finally {
  await browser.close();
  const resumen = { aprobados: resultados.filter(x => x.resultado === 'Aprobado').length, fallidos: resultados.filter(x => x.resultado === 'Fallido').length, total: resultados.length };
  writeFileSync(`${salida}/hu19-def41-r3.json`, JSON.stringify({ web, fecha: new Date().toISOString(), resumen, resultados }, null, 2));
  console.log(JSON.stringify(resumen));
}

async function arrastrarYComprobar(page, origen, destino, esperado, nombreEv) {
  const antes = await lista(page);
  const a = await asa(page, origen).boundingBox();
  const b = await asa(page, destino).boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2); await page.mouse.down();
  const y0 = a.y + a.height / 2, y1 = b.y + b.height / 2;
  for (let i = 1; i <= 24; i++) await page.mouse.move(a.x + a.width / 2, y0 + ((y1 - y0) * i) / 24);
  await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(400);
  const l = await lista(page);
  const ev = await foto(page, nombreEv);
  check('CP-167', `Ratón: «${origen}» soltada sobre «${destino}»`, esperado, `${l.join('|')} (antes: ${antes.join('|')})`, l.join('|') === esperado, ev);
}
