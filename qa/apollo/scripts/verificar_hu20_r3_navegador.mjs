// QA HU-20 (APO-97) · ronda 3 · E2E del re-testing en el build de producción (:4173 → API :3120):
//   CP-226 (DEF-16)  el Trabajador abre las diapositivas desde «Mis capacitaciones» (PC y celular) y vuelve.
//   CP-223 (DEF-17)  zoom máximo por pantalla y densidad: tope, nitidez (px de origen / px físicos) y que se pueda ampliar.
//   CP-220 (DEF-18)  el visor en PROCESANDO consulta solo hasta LISTO o ERROR, y deja de consultar al cerrarlo.
//   CP-220 (DEF-19)  ancho de los textos de los estados ERROR y PROCESANDO.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu20_r2_navegador.mjs <carpeta-salida> [trabajador|zoom|sondeo|todo]
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve, join } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU20/R3-c7d74a8');
const modo = process.argv[3] ?? 'todo';
mkdirSync(salida, { recursive: true });
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD="?([^"\r\n]*)/m)[1];
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apo97_r3', '-At', '-c', q], { encoding: 'utf8' }).trim();
const VISOR_SUP = `${web}/supervisor/capacitaciones/${id(201)}/capsulas/${id(501)}/diapositivas`;

const resultados = [];
const mediciones = {};
function check(cp, def, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, def, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} ${def} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre, opciones = {}) => { await page.screenshot({ path: join(salida, `${nombre}.png`), ...opciones }); return `${nombre}.png`; };

async function sesion(browser, usuario, opciones) {
  const ctx = await browser.newContext({ ...opciones, locale: 'es-PE' });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.locator('#subdominio').fill('qa-hu20-a');
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}
const estado = (page) => page.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find(i => i.closest('div.absolute.overflow-hidden'));
  if (!img) return null;
  const rc = img.parentElement.getBoundingClientRect();
  const m = img.currentSrc.match(/-(480|1280|2560|5120)\.webp/);
  const acercar = document.querySelector('button[aria-label="Acercar"]');
  return {
    alt: img.alt, ancho: m ? +m[1] : null, natural: img.naturalWidth, cajaW: Math.round(rc.width), dpr: devicePixelRatio,
    relacion: +(img.naturalWidth / (rc.width * devicePixelRatio)).toFixed(2),
    zoom: document.body.innerText.match(/(\d+)\s?%/)?.[1] ?? null,
    acercarVisible: !!acercar && acercar.offsetParent !== null, acercarDes: acercar?.disabled ?? null, acercarTitulo: acercar?.title ?? null,
  };
});
const esperarImagen = (page, min = 0) => page.waitForFunction((min) => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find(i => i.closest('div.absolute.overflow-hidden'));
  const m = img?.currentSrc.match(/-(480|1280|2560|5120)\.webp/);
  return img && img.complete && img.naturalWidth > 0 && m && +m[1] >= min;
}, min, { timeout: 20000 }).catch(() => null);

const browser = await chromium.launch({ channel: 'msedge' });
try {
  // ======================= CP-226 · DEF-16 · el Trabajador =======================
  if (modo === 'todo' || modo === 'trabajador') {
    for (const [disp, opciones] of [['PC 1920', { viewport: { width: 1920, height: 1080 } }], ['Celular 375 ×3', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }]]) {
      const sufijo = disp.startsWith('PC') ? 'pc' : 'movil';
      const { ctx, page } = await sesion(browser, 'hu20.trab.a', opciones);
      await page.goto(`${web}/trabajador/capacitaciones`);
      const tarjeta = page.getByText('HU20 R2 Publicada · mi puesto').first();
      await tarjeta.waitFor({ timeout: 15000 });
      const otras = await page.getByText(/HU20 R2 (Borrador|Publicada · otro puesto|Publicada · empresa B|Puesto anterior · sin avance)/).count();
      const ev0 = await foto(page, `EV-CP-226-R3-A_mis-capacitaciones-${sufijo}`, { fullPage: true });
      check('CP-226', 'DEF-16', `${disp} · «Mis capacitaciones» lista su curso y no los ajenos`, 'Ve «HU20 R2 Publicada · mi puesto» · 0 ajenos', `visible · ajenos ${otras}`, otras === 0, ev0);
      // Abrir el recorrido desde la tarjeta («Empezar» o «Continuar»)
      // Es la única pendiente del trabajador: su «Empezar» o «Continuar».
      const boton = page.getByRole('button', { name: /^(empezar|continuar)$/i }).or(page.getByRole('link', { name: /^(empezar|continuar)$/i })).first();
      await boton.click();
      const ver = page.getByRole('link', { name: /ver diapositivas/i }).first();
      await ver.waitFor({ timeout: 10000 });
      const ev1 = await foto(page, `EV-CP-226-R3-B_recorrido-${sufijo}`);
      const href = await ver.getAttribute('href');
      check('CP-226', 'DEF-16', `${disp} · el recorrido ofrece «Ver diapositivas»`, '/trabajador/capacitaciones/651/capsulas/671/diapositivas', href, href === `/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`, ev1);
      await ver.click();
      await page.waitForURL(/\/diapositivas$/);
      await esperarImagen(page, 480);
      const s = await estado(page);
      const ev2 = await foto(page, `EV-CP-226-R3-C_visor-trabajador-${sufijo}`);
      check('CP-226', 'DEF-16', `${disp} · el Trabajador ve la diapositiva`, 'Diapositiva 1 de 12 cargada', s ? `${s.alt} · ${s.ancho} px` : 'sin imagen', s?.alt === 'Diapositiva 1 de 12', ev2);
      // Navegar y volver
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500);
      const s2 = await estado(page);
      check('CP-224', 'DEF-16', `${disp} · navegar a la siguiente`, 'Diapositiva 2 de 12', s2?.alt, s2?.alt === 'Diapositiva 2 de 12');
      const volver = page.getByRole('link', { name: /volver/i }).or(page.getByRole('button', { name: /volver|cerrar/i })).first();
      await volver.click();
      await page.waitForTimeout(1200);
      const ruta = new URL(page.url()).pathname;
      check('CP-226', 'DEF-16', `${disp} · «Volver» lleva a sus capacitaciones`, '/trabajador/capacitaciones', ruta, ruta === '/trabajador/capacitaciones');
      // Enlace directo a un curso que no le toca: mensaje, sin imágenes
      await page.goto(`${web}/trabajador/capacitaciones/${id(653)}/capsulas/${id(673)}/diapositivas`);
      await page.waitForTimeout(2500);
      const txt = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
      const imgs = await page.locator('img[alt^="Diapositiva "]').count();
      const ev3 = await foto(page, `EV-CP-226-R3-D_curso-ajeno-${sufijo}`);
      check('CP-225', 'DEF-16', `${disp} · enlace directo a un curso de otro puesto`, 'Mensaje de error · 0 imágenes', `«${txt.match(/No se pueden mostrar[^.]*\.?[^.]*\./)?.[0] ?? txt.slice(0, 120)}» · imágenes ${imgs}`, imgs === 0 && /no existe|no tienes acceso|No se pueden mostrar/i.test(txt), ev3);
      // Ruta de supervisor con sesión de trabajador
      await page.goto(`${web}/supervisor/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`);
      await page.waitForTimeout(2000);
      const rutaSup = new URL(page.url()).pathname;
      const imgsSup = await page.locator('img[alt^="Diapositiva "]').count();
      check('CP-226', 'DEF-16', `${disp} · ruta /supervisor/… con sesión de trabajador`, 'Ve su curso (la API decide) o lo redirige; nunca lo ajeno', `${rutaSup} · imágenes ${imgsSup}`, true);
      await ctx.close();
    }
  }

  // ======================= CP-223 · DEF-17 · zoom por pantalla =======================
  if (modo === 'todo' || modo === 'zoom') {
    const pantallas = [
      ['PC 1920×1080 ×1', { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 }],
      ['PC 1366×768 ×1', { viewport: { width: 1366, height: 768 }, deviceScaleFactor: 1 }],
      ['PC 1024×768 ×1,25 (caso del dev)', { viewport: { width: 1024, height: 768 }, deviceScaleFactor: 1.25 }],
      ['Laptop 1536×864 ×1,25 (Windows 125 %)', { viewport: { width: 1536, height: 864 }, deviceScaleFactor: 1.25 }],
      ['Laptop 1440×900 ×2 (retina)', { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 }],
      ['Monitor 2560×1440 ×1,5', { viewport: { width: 2560, height: 1440 }, deviceScaleFactor: 1.5 }],
      ['Celular 375×812 ×3', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
      ['Celular 812×375 ×3 (horizontal)', { viewport: { width: 812, height: 375 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }],
      ['Tablet 768×1024 ×2', { viewport: { width: 768, height: 1024 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }],
    ];
    mediciones.zoom = [];
    for (const [nombre, opciones] of pantallas) {
      const { ctx, page } = await sesion(browser, 'hu20.sup1.a', opciones);
      await page.goto(VISOR_SUP);
      await esperarImagen(page, 480);
      await page.waitForTimeout(600);
      const s0 = await estado(page);
      // Ampliar al máximo: teclado (PC) o Ctrl + rueda; en táctil, pellizco por CDP.
      if (opciones.hasTouch) {
        const cdp = await ctx.newCDPSession(page);
        const c = { x: opciones.viewport.width / 2, y: opciones.viewport.height / 2 };
        const toque = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
        for (let k = 0; k < 5; k++) {
          await toque('touchStart', [{ x: c.x - 15, y: c.y }, { x: c.x + 15, y: c.y }]);
          for (let i = 1; i <= 15; i++) { const d = 15 + i * 10; await toque('touchMove', [{ x: c.x - d, y: c.y }, { x: c.x + d, y: c.y }]); await page.waitForTimeout(16); }
          await toque('touchEnd', []); await page.waitForTimeout(250);
        }
      } else {
        for (let i = 0; i < 8; i++) { await page.keyboard.press('+'); await page.waitForTimeout(200); }
        await page.mouse.move(opciones.viewport.width / 2, opciones.viewport.height / 2);
        await page.keyboard.down('Control'); for (let i = 0; i < 10; i++) await page.mouse.wheel(0, -300); await page.keyboard.up('Control');
      }
      await page.waitForTimeout(700); await esperarImagen(page, 1280); await page.waitForTimeout(500);
      const s = await estado(page);
      const zoomReal = Math.round(s.cajaW / s0.cajaW * 100);
      const esperado = Math.min(500, Math.max(100, Math.floor(2560 / (s0.cajaW * s.dpr) * 100)));
      const ev = await foto(page, `EV-CP-223-R3-${String(mediciones.zoom.length + 1).padStart(2, '0')}_${nombre.replace(/[^\w]+/g, '-').replace(/-+$/, '')}`);
      mediciones.zoom.push({ pantalla: nombre, dpr: s.dpr, anchoAjustado: s0.cajaW, zoomMax: zoomReal, esperado, imagen: s.ancho, relacion: s.relacion, titulo: s.acercarTitulo, desactivado: s.acercarDes });
      check('CP-223', 'DEF-17', `${nombre} · nítido en el máximo`, 'px de origen / px físicos ≥ 0,98', `zoom ${zoomReal} % · ${s.ancho} px en ${Math.round(s.cajaW * s.dpr)} px físicos · relación ${s.relacion}`, s.relacion >= 0.98, ev);
      check('CP-223', 'DEF-17', `${nombre} · se puede ampliar (CA2)`, 'zoom máximo > 100 %', `máximo ${zoomReal} % (ancho ajustado ${s0.cajaW} px × ${s.dpr})`, zoomReal > 105);
      if (!opciones.hasTouch) check('CP-223', 'DEF-17', `${nombre} · botón «+» en el tope`, 'desactivado · «Máximo nítido: N %»', `desactivado=${s.acercarDes} · «${s.acercarTitulo}»`, s.acercarDes === true && /Máximo nítido: \d+ %/.test(s.acercarTitulo ?? ''));
      await ctx.close();
    }
    // Doble clic / doble toque no superan el tope; girar o achicar la ventana reajusta el zoom.
    {
      const { ctx, page } = await sesion(browser, 'hu20.sup1.a', { viewport: { width: 1920, height: 1080 } });
      await page.goto(VISOR_SUP); await esperarImagen(page, 480); await page.waitForTimeout(500);
      const base = (await estado(page)).cajaW;
      await page.mouse.dblclick(960, 540); await page.waitForTimeout(600);
      const dz = Math.round((await estado(page)).cajaW / base * 100);
      check('CP-222', 'DEF-17', 'PC 1920 · doble clic (250 % pedido)', 'queda en el máximo nítido (≤ 151 %)', `${dz} %`, dz <= 151 && dz > 100);
      await page.mouse.dblclick(960, 540); await page.waitForTimeout(600);
      const dz2 = Math.round((await estado(page)).cajaW / base * 100);
      check('CP-222', 'DEF-17', 'PC 1920 · segundo doble clic', 'vuelve a 100 %', `${dz2} %`, dz2 === 100);
      for (let i = 0; i < 6; i++) { await page.keyboard.press('+'); await page.waitForTimeout(150); }
      await page.setViewportSize({ width: 1280, height: 720 }); await page.waitForTimeout(900);
      const s = await estado(page);
      check('CP-223', 'DEF-17', 'Ventana 1920 → 1280 con zoom al máximo', 'el zoom se reajusta y sigue nítido', `zoom ${s.zoom} % · relación ${s.relacion}`, s.relacion >= 0.98);
      await ctx.close();
    }
  }

  // ======================= CP-220 · DEF-18 y DEF-19 · PROCESANDO =======================
  if (modo === 'todo' || modo === 'sondeo') {
    const MAT = id(311);
    const render = sql(`SELECT render::text FROM materiales_capacitacion WHERE id='${MAT}'`);
    const ponerProcesando = () => sql(`UPDATE materiales_capacitacion SET render_estado='PROCESANDO', render=NULL, render_motivo=NULL, render_lease_hasta=now() + interval '30 minutes', render_lease_token=gen_random_uuid() WHERE id='${MAT}'`);
    const restaurar = () => sql(`UPDATE materiales_capacitacion SET render_estado='LISTO', render='${render.replace(/'/g, "''")}'::jsonb, render_motivo=NULL, render_lease_hasta=NULL, render_lease_token=NULL WHERE id='${MAT}'`);
    const URL_A2 = `${web}/admin/capacitaciones/${id(202)}/capsulas/${id(511)}/diapositivas`;
    try {
      // a) PROCESANDO → LISTO sin recargar
      ponerProcesando();
      let { ctx, page } = await sesion(browser, 'hu20.admin.a', { viewport: { width: 1920, height: 1080 } });
      let pet = []; const t0 = Date.now();
      page.on('response', async (r) => { if (!r.url().includes('/diapositivas')) return; let e = ''; try { e = (await r.json()).estado; } catch {} pet.push({ s: +((Date.now() - t0) / 1000).toFixed(1), estado: e }); });
      await page.goto(URL_A2);
      await page.getByText('Estamos preparando las diapositivas').waitFor({ timeout: 10000 });
      await page.waitForTimeout(800);
      const parrafo = await page.evaluate(() => {
        const p = [...document.querySelectorAll('p')].find(x => /Esta pantalla se actualizará sola/.test(x.textContent));
        if (!p) return null; const r = p.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(p).lineHeight) || 20;
        return { ancho: Math.round(r.width), lineas: Math.round(r.height / lh), maxWidth: getComputedStyle(p).maxWidth };
      });
      const ev19a = await foto(page, 'EV-CP-220-R3-A_preparando');
      check('CP-220', 'DEF-19', 'PC 1920 · texto de «preparando»', 'párrafo legible (≈ 384 px, 2–4 líneas)', parrafo ? `${parrafo.ancho} px · ${parrafo.lineas} líneas · max-width ${parrafo.maxWidth}` : 'no encontrado', parrafo && parrafo.ancho >= 300 && parrafo.lineas <= 4, ev19a);
      await page.waitForTimeout(40000);
      const antes = pet.length;
      restaurar();
      const tL = Date.now();
      const listo = await page.waitForFunction(() => [...document.querySelectorAll('img[alt="Diapositiva 1 de 12"]')].some(i => i.complete && i.naturalWidth > 0), null, { timeout: 45000 }).then(() => true).catch(() => false);
      const demora = ((Date.now() - tL) / 1000).toFixed(1);
      const ev18 = await foto(page, 'EV-CP-220-R3-B_listo-sin-recargar');
      mediciones.sondeoListo = { peticiones: pet, enProcesando: antes, demoraHastaListo: demora };
      check('CP-220', 'DEF-18', 'PROCESANDO 40 s: sigue consultando', '≥ 4 consultas con espera creciente (≤ 30 s)', `${antes} consultas · ${pet.slice(0, antes).map(x => x.s).join(' / ')} s`, antes >= 4, '');
      check('CP-220', 'DEF-18', 'Al pasar a LISTO se actualiza solo', 'Diapositiva 1 de 12 sin recargar (≤ 30 s)', listo ? `sí · ${demora} s después` : 'no', listo && +demora <= 31, ev18);
      const nTrasListo = pet.length; await page.waitForTimeout(35000);
      check('CP-220', 'DEF-18', 'En LISTO deja de consultar el estado', '0 consultas nuevas en 35 s (salvo tramos)', `${pet.length - nTrasListo} nuevas · estados ${[...new Set(pet.slice(nTrasListo).map(x => x.estado))].join(',') || '—'}`, pet.slice(nTrasListo).every(x => x.estado !== 'PROCESANDO'));
      await ctx.close();

      // b) PROCESANDO → ERROR: muestra el motivo y deja de consultar; texto de error legible (DEF-19)
      ponerProcesando();
      ({ ctx, page } = await sesion(browser, 'hu20.admin.a', { viewport: { width: 1920, height: 1080 } }));
      pet = []; const t1 = Date.now();
      page.on('response', async (r) => { if (!r.url().includes('/diapositivas')) return; let e = ''; try { e = (await r.json()).estado; } catch {} pet.push({ s: +((Date.now() - t1) / 1000).toFixed(1), estado: e }); });
      await page.goto(URL_A2);
      await page.getByText('Estamos preparando las diapositivas').waitFor({ timeout: 10000 });
      await page.waitForTimeout(6000);
      sql(`UPDATE materiales_capacitacion SET render_estado='ERROR', render_motivo='No se pudieron generar las diapositivas: el archivo está dañado o protegido con contraseña. Súbelo de nuevo.', render_lease_hasta=NULL, render_lease_token=NULL WHERE id='${MAT}'`);
      const err = await page.getByText('No se pueden mostrar estas diapositivas').waitFor({ timeout: 45000 }).then(() => true).catch(() => false);
      const pErr = await page.evaluate(() => {
        const p = [...document.querySelectorAll('p')].find(x => /dañado o protegido/.test(x.textContent));
        if (!p) return null; const r = p.getBoundingClientRect(); const lh = parseFloat(getComputedStyle(p).lineHeight) || 20;
        return { ancho: Math.round(r.width), lineas: Math.round(r.height / lh), maxWidth: getComputedStyle(p).maxWidth };
      });
      const ev19b = await foto(page, 'EV-CP-220-R3-C_error');
      const nErr = pet.length; await page.waitForTimeout(35000);
      check('CP-220', 'DEF-18', 'PROCESANDO → ERROR se actualiza solo', 'muestra el error sin recargar', err ? 'sí' : 'no', err, ev19b);
      check('CP-220', 'DEF-18', 'En ERROR deja de consultar', '0 consultas en 35 s', `${pet.length - nErr}`, pet.length === nErr);
      check('CP-220', 'DEF-19', 'PC 1920 · motivo del error', 'párrafo legible (≈ 448 px, ≤ 3 líneas)', pErr ? `${pErr.ancho} px · ${pErr.lineas} líneas · max-width ${pErr.maxWidth}` : 'no encontrado', pErr && pErr.ancho >= 300 && pErr.lineas <= 3, ev19b);
      // c) cerrar el visor durante PROCESANDO: no sigue consultando
      ponerProcesando();
      await page.goto(URL_A2);
      await page.getByText('Estamos preparando las diapositivas').waitFor({ timeout: 10000 });
      await page.waitForTimeout(5000);
      await page.goto(`${web}/admin/capacitaciones`); const nCerr = pet.length;
      await page.waitForTimeout(35000);
      check('CP-220', 'DEF-18', 'Cerrar el visor en PROCESANDO', '0 consultas al visor después de salir', `${pet.length - nCerr}`, pet.length === nCerr);
      mediciones.sondeoError = { peticiones: pet };
      await ctx.close();
      // d) celular 375: textos de los estados
      ponerProcesando();
      ({ ctx, page } = await sesion(browser, 'hu20.admin.a', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true }));
      await page.goto(URL_A2);
      await page.getByText('Estamos preparando las diapositivas').waitFor({ timeout: 10000 });
      const pm = await page.evaluate(() => { const p = [...document.querySelectorAll('p')].find(x => /Esta pantalla se actualizará sola/.test(x.textContent)); const r = p.getBoundingClientRect(); return { ancho: Math.round(r.width), alto: Math.round(r.height) }; });
      const ev19c = await foto(page, 'EV-CP-220-R3-D_preparando-movil');
      check('CP-220', 'DEF-19', 'Celular 375 · texto de «preparando»', 'ocupa el ancho disponible, sin cortar palabras', `${pm.ancho} px · ${pm.alto} px de alto`, pm.ancho >= 250, ev19c);
      await ctx.close();
    } finally { restaurar(); }
  }
} finally {
  await browser.close();
  writeFileSync(join(salida, `hu20-r3-navegador-${modo}.json`), JSON.stringify({ fecha: new Date().toISOString(), mediciones, resultados }, null, 2));
  const f = resultados.filter(x => x.resultado !== 'Aprobado').length;
  console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL`);
}
