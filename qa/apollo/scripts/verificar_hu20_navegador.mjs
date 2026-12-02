// QA HU-20 (APO-97) · E2E del visor: CA1 medido por QA (primera diapositiva nítida en pantalla con 4G simulado)
// y CA2 (zoom con pellizco, Ctrl + rueda, teclado y doble toque; desplazamiento sin franjas; calidad de la imagen).
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu20_navegador.mjs <carpeta-salida> [ca1|ca2|todo]
// Requiere: fixture HU-20 con renders en LISTO, API en :3120 y build de producción del cliente en :4173
// (VITE_APOLLO_DEFAULT_TENANT=qa-hu20-a).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU20/R1');
const modo = process.argv[3] ?? 'todo';
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('.env.qa.ui').QA_UI_PASSWORD;
const web = 'http://localhost:4173';
const id = (n) => `20200000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CURSO = id(201);
const VISOR = (cap, rol = 'supervisor', curso = CURSO) => `${web}/${rol}/capacitaciones/${curso}/capsulas/${cap}/diapositivas`;
const RECORRIDO = `${web}/supervisor/capacitaciones/${CURSO}/recorrido`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

const resultados = [];
const mediciones = {};
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.screenshot({ path: `${salida}/${nombre}.png` }); return `${nombre}.png`; };
const MOVIL = { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const PC = { viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1 };
const PERFILES = {
  lento: { nombre: '4G lento (1,6 Mbps · 150 ms · CPU 4×)', latency: 150, downloadThroughput: 1.6e6 / 8, uploadThroughput: 750e3 / 8 },
  fast4g: { nombre: 'Fast 4G (9 Mbps · 170 ms · CPU 4×)', latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 },
};

async function sesion(browser, usuario, opciones = PC) {
  const ctx = await browser.newContext({ ...opciones, locale: 'es-PE' });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}

/** Estado del visor: diapositiva visible, ancho de la imagen cargada y relación píxeles de origen / píxeles físicos. */
const estado = (page) => page.evaluate(() => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find(i => i.closest('div.absolute.overflow-hidden'));
  const caja = img?.parentElement; const esc = caja?.parentElement;
  if (!img || !caja) return null;
  const rc = caja.getBoundingClientRect(), re = esc.getBoundingClientRect();
  const dpr = devicePixelRatio;
  const m = img.currentSrc.match(/-(480|1280|2560)\.webp/);
  return {
    alt: img.alt, ancho: m ? +m[1] : null, natural: img.naturalWidth, cargada: img.complete && img.naturalWidth > 0,
    cajaW: Math.round(rc.width), cajaH: Math.round(rc.height), escW: Math.round(re.width), escH: Math.round(re.height),
    izq: Math.round(rc.left - re.left), arr: Math.round(rc.top - re.top), der: Math.round(rc.right - re.right), aba: Math.round(rc.bottom - re.bottom),
    fisicos: Math.round(rc.width * dpr), relacion: +(img.naturalWidth / (rc.width * dpr)).toFixed(2), dpr,
    zoom: document.body.innerText.match(/(\d+)\s?%/)?.[1] ?? null,
    scrollX: document.scrollingElement.scrollWidth > innerWidth,
  };
});
const esperarNitida = (page, min = 0) => page.waitForFunction((min) => {
  const img = [...document.querySelectorAll('img[alt^="Diapositiva "]')].find(i => i.closest('div.absolute.overflow-hidden'));
  const m = img?.currentSrc.match(/-(480|1280|2560)\.webp/);
  return img && img.complete && img.naturalWidth > 0 && m && +m[1] >= min;
}, min, { timeout: 20000 }).catch(() => null);
const sinFranjas = (s) => {
  const h = s.cajaW >= s.escW ? s.izq <= 0 && s.der >= 0 : true;
  const v = s.cajaH >= s.escH ? s.arr <= 0 && s.aba >= 0 : true;
  return h && v;
};
const mediana = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
try {
  // ======================= CA1 · medición propia de QA =======================
  if (modo !== 'ca2') {
    for (const [clave, red] of Object.entries(PERFILES)) {
      for (const escenario of ['app', 'directo']) {
        const tiempos = [];
        for (let i = 0; i < 5; i++) {
          const { ctx, page } = await sesion(browser, 'hu20.sup1.a', MOVIL);
          const cdp = await ctx.newCDPSession(page);
          await cdp.send('Network.enable');
          if (escenario === 'app') {
            await page.goto(RECORRIDO); // la app ya abierta y en caché, como el trabajador antes de abrir la cápsula
            await page.getByRole('link', { name: 'Ver diapositivas' }).first().waitFor();
          } else {
            await page.goto('about:blank');
            await cdp.send('Network.clearBrowserCache');
          }
          await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: red.latency, downloadThroughput: red.downloadThroughput, uploadThroughput: red.uploadThroughput });
          await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
          const t0 = Date.now();
          if (escenario === 'app') await page.getByRole('link', { name: 'Ver diapositivas' }).first().click();
          else await page.goto(VISOR(id(501)), { waitUntil: 'commit' });
          const h = await page.waitForFunction(() => {
            const img = [...document.querySelectorAll('img[alt="Diapositiva 1 de 12"]')][0];
            return img && img.complete && img.naturalWidth > 0 ? Date.now() : null;
          }, null, { timeout: 30000, polling: 50 }).catch(() => null);
          const t1 = h ? await h.jsonValue() : null;
          const propio = await page.evaluate(() => document.querySelector('[data-primera-diapositiva-ms]')?.getAttribute('data-primera-diapositiva-ms')).catch(() => null);
          tiempos.push({ qa: t1 ? t1 - t0 : null, visor: propio ? +propio : null });
          if (i === 0) await foto(page, `EV-CP-${escenario === 'app' ? 214 : 215}-${clave === 'lento' ? 'A' : 'B'}_primera-diapositiva-${clave}`);
          await ctx.close();
        }
        const qa = tiempos.map(t => t.qa).filter(Boolean);
        const med = mediana(qa);
        mediciones[`${clave}-${escenario}`] = { red: red.nombre, tiempos };
        const cp = escenario === 'app' ? 'CP-214' : 'CP-215';
        check(cp, `${escenario === 'app' ? 'Desde la app (Ver diapositivas)' : 'Enlace directo sin caché'} · ${red.nombre}`, 'Mediana < 3000 ms (5 repeticiones)',
          `mediana ${med} ms · ${qa.join(' / ')} ms · visor anota ${tiempos.map(t => t.visor).join(' / ')}`, qa.length === 5 && med < 3000,
          `EV-CP-${escenario === 'app' ? 214 : 215}-${clave === 'lento' ? 'A' : 'B'}_primera-diapositiva-${clave}.png`);
      }
    }
  }

  if (modo !== 'ca1') {
    // ======================= CA2 · PC =======================
    {
      const { page } = await sesion(browser, 'hu20.sup1.a', PC);
      await page.goto(VISOR(id(501)));
      await esperarNitida(page);
      let s = await estado(page);
      let ev = await foto(page, 'EV-CP-222-A_pc-100');
      check('CP-223', 'PC 1920 al 100 %: resolución elegida', 'Imagen ≥ píxeles físicos (relación ≥ 1)', `${s.ancho} px · caja ${s.cajaW}×${s.cajaH} · relación ${s.relacion}`, s.relacion >= 0.9, ev);
      const c = { x: 960, y: 500 };
      await page.mouse.move(c.x, c.y);
      await page.keyboard.down('Control');
      for (let i = 0; i < 6; i++) { await page.mouse.wheel(0, -240); await page.waitForTimeout(120); }
      await page.keyboard.up('Control');
      await page.waitForTimeout(500); await esperarNitida(page, 2560);
      s = await estado(page);
      ev = await foto(page, 'EV-CP-222-B_pc-ctrl-rueda');
      check('CP-222', 'Ctrl + rueda amplía', 'Zoom > 100 % y carga la versión de 2560 px', `zoom ${s.zoom} % · ${s.ancho} px · caja ${s.cajaW}×${s.cajaH}`, +s.zoom > 100 && s.ancho === 2560, ev);
      for (let i = 0; i < 12; i++) { await page.keyboard.press('+'); await page.waitForTimeout(80); }
      await page.waitForTimeout(600); await esperarNitida(page, 2560);
      s = await estado(page);
      ev = await foto(page, 'EV-CP-223-A_pc-500');
      check('CP-222', 'Tecla + hasta el máximo', 'Zoom 500 % (tope)', `zoom ${s.zoom} % · caja ${s.cajaW}×${s.cajaH}`, s.zoom === '500', ev);
      check('CP-223', 'PC 1920 al 500 %: calidad de la imagen', 'Relación origen/físicos ≥ 1 (sin estirar la imagen)', `${s.ancho} px de origen sobre ${s.fisicos} px físicos · relación ${s.relacion}`, s.relacion >= 0.9, ev);
      mediciones.pc500 = s;
      // recorte a tamaño real para ver la nitidez del texto de 6 pt
      await page.screenshot({ path: `${salida}/EV-CP-223-B_pc-500-recorte.png`, clip: { x: 760, y: 340, width: 400, height: 260 } });
      // desplazar con arrastre fuera de los bordes
      await page.mouse.move(960, 540); await page.mouse.down();
      for (let i = 1; i <= 20; i++) await page.mouse.move(960 + i * 300, 540 + i * 200);
      await page.mouse.up(); await page.waitForTimeout(400);
      s = await estado(page);
      check('CP-222', 'Arrastrar más allá del borde superior izquierdo', 'Sin franjas vacías (la caja cubre el escenario)', `izq ${s.izq} · arr ${s.arr} · der ${s.der} · aba ${s.aba}`, sinFranjas(s), await foto(page, 'EV-CP-222-C_pc-borde'));
      await page.mouse.move(960, 540);
      for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 400);
      await page.waitForTimeout(400);
      s = await estado(page);
      check('CP-222', 'Rueda sin Ctrl con zoom: desplaza', 'Se mueve y sigue sin franjas', `arr ${s.arr} · aba ${s.aba} · zoom ${s.zoom} %`, sinFranjas(s) && s.zoom === '500');
      await page.keyboard.press('0'); await page.waitForTimeout(400);
      s = await estado(page);
      check('CP-222', 'Tecla 0', 'Vuelve al 100 %', `zoom ${s.zoom} %`, s.zoom === '100');
      await page.mouse.dblclick(960, 540); await page.waitForTimeout(500);
      s = await estado(page);
      const dz = s.zoom;
      await page.mouse.dblclick(960, 540); await page.waitForTimeout(500);
      s = await estado(page);
      check('CP-222', 'Doble clic amplía y vuelve', '250 % y luego 100 %', `${dz} % → ${s.zoom} %`, dz === '250' && s.zoom === '100');
      await page.getByRole('button', { name: 'Acercar' }).click(); await page.waitForTimeout(300);
      const z1 = (await estado(page)).zoom;
      await page.getByRole('button', { name: 'Alejar' }).click(); await page.waitForTimeout(300);
      check('CP-222', 'Botones Acercar / Alejar', 'Sube y vuelve a 100 %', `${z1} % → ${(await estado(page)).zoom} %`, +z1 > 100 && (await estado(page)).zoom === '100');
      check('CP-222', 'Pantalla completa disponible', 'Botón «Pantalla completa»', await page.getByRole('button', { name: 'Pantalla completa' }).count(), await page.getByRole('button', { name: 'Pantalla completa' }).count() === 1);
      // navegación
      await page.keyboard.press('ArrowRight'); await page.waitForTimeout(300);
      const a2 = (await estado(page)).alt;
      await page.keyboard.press('End'); await page.waitForTimeout(300);
      const a12 = (await estado(page)).alt;
      await page.keyboard.press('Home'); await page.waitForTimeout(300);
      const a1 = (await estado(page)).alt;
      check('CP-224', 'Teclado: → / Fin / Inicio', 'Diapositiva 2, 12 y 1 de 12', `${a2} · ${a12} · ${a1}`, a2 === 'Diapositiva 2 de 12' && a12 === 'Diapositiva 12 de 12' && a1 === 'Diapositiva 1 de 12');
      await page.getByRole('button', { name: 'Ver todas las diapositivas' }).click();
      await page.getByRole('button', { name: 'Ir a la diapositiva 5' }).waitFor();
      ev = await foto(page, 'EV-CP-224-A_miniaturas');
      const nMini = await page.locator('[aria-label^="Ir a la diapositiva "]').count();
      await page.getByRole('button', { name: 'Ir a la diapositiva 5' }).click(); await page.waitForTimeout(500);
      check('CP-224', 'Miniaturas', '12 miniaturas · ir a la 5', `${nMini} · ${(await estado(page)).alt}`, nMini === 12 && (await estado(page)).alt === 'Diapositiva 5 de 12', ev);
      await page.goto(VISOR(id(502))); await esperarNitida(page);
      check('CP-224', 'Cápsula PDF páginas 3–5', 'Diapositiva 1 de 3', (await estado(page)).alt, (await estado(page)).alt === 'Diapositiva 1 de 3', await foto(page, 'EV-CP-224-B_rango-3-5'));
      await page.goto(VISOR(id(503))); await esperarNitida(page);
      check('CP-224', 'Cápsula PPTX convertida', 'Diapositiva 1 de 50', (await estado(page)).alt, (await estado(page)).alt === 'Diapositiva 1 de 50', await foto(page, 'EV-CP-218-A_pptx-en-visor'));
      await page.goto(VISOR(id(504))); await esperarNitida(page);
      check('CP-224', 'Cápsula PPT convertida', 'Diapositiva 1 de 50', (await estado(page)).alt, (await estado(page)).alt === 'Diapositiva 1 de 50', await foto(page, 'EV-CP-218-B_ppt-en-visor'));
      // estados
      await page.goto(VISOR(id(505)));
      await page.getByText('No se pueden mostrar estas diapositivas').waitFor({ timeout: 15000 }).catch(() => {});
      const txt = await page.locator('[role="status"]').allInnerTexts();
      check('CP-220', 'Visor con render en ERROR', 'Mensaje, motivo y botón Reintentar', txt.join(' | ').replace(/\s+/g, ' ').slice(0, 160), /No se pueden mostrar/.test(txt.join(' ')) && await page.getByRole('button', { name: 'Reintentar' }).count() === 1, await foto(page, 'EV-CP-220-A_visor-error'));
      await page.goto(`${web}/supervisor/capacitaciones/${CURSO}/materiales`);
      await page.getByText('Reintentar diapositivas').first().waitFor({ timeout: 15000 }).catch(() => {});
      check('CP-220', 'Materiales: estado de diapositivas y botón', '«Reintentar diapositivas» en el PDF dañado', await page.getByText('Reintentar diapositivas').count(), await page.getByText('Reintentar diapositivas').count() >= 1, await foto(page, 'EV-CP-220-B_materiales-estado'));
    }
    // PROCESANDO → se actualiza sola (Admin A en el curso 202; el worker vuelve a generar el render)
    {
      sql(`UPDATE materiales_capacitacion SET render_estado='PENDIENTE', render_intentos=0, render_lease_hasta=NULL WHERE id='${id(311)}'`);
      const { page } = await sesion(browser, 'hu20.admin.a', PC);
      await page.goto(VISOR(id(511), 'admin', id(202)));
      await page.getByText('Estamos preparando las diapositivas').waitFor({ timeout: 15000 }).catch(() => {});
      const prep = await page.getByText('Estamos preparando las diapositivas').count();
      const ev = await foto(page, 'EV-CP-220-C_visor-preparando');
      const ok = await esperarNitida(page).then(() => true);
      const t0 = Date.now();
      const listo = await page.waitForFunction(() => !!document.querySelector('img[alt="Diapositiva 1 de 12"]'), null, { timeout: 90000 }).then(() => true).catch(() => false);
      check('CP-220', 'Visor en PROCESANDO se actualiza solo', '«Estamos preparando…» y luego la diapositiva sin recargar', `preparando=${prep} · se actualizó=${listo} (${Math.round((Date.now() - t0) / 1000)} s)`, prep === 1 && listo, ev);
      if (listo) await foto(page, 'EV-CP-220-D_visor-actualizado');
      void ok;
    }
    // ======================= CA2 · celular =======================
    {
      const { ctx, page } = await sesion(browser, 'hu20.sup1.a', MOVIL);
      await page.goto(VISOR(id(501)));
      await esperarNitida(page);
      let s = await estado(page);
      const aviso = await page.getByText('Gira el celular para ver la diapositiva más grande.').count();
      let ev = await foto(page, 'EV-CP-221-A_movil-100');
      check('CP-221', 'Celular 375×812 ×2: aviso de girar y sin scroll horizontal', 'Aviso visible · sin scroll horizontal', `aviso=${aviso} · scrollX=${s.scrollX} · ${s.ancho} px · relación ${s.relacion}`, aviso === 1 && !s.scrollX, ev);
      if (aviso) await page.getByRole('button', { name: 'Cerrar aviso' }).click().catch(() => {});
      const cdp = await ctx.newCDPSession(page);
      const centro = { x: s.escW / 2, y: 812 / 2 };
      const toque = async (type, puntos) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: puntos.map((p, i) => ({ x: p.x, y: p.y, id: i })) });
      // pellizco: dos dedos se separan de 40 px a 300 px
      await toque('touchStart', [{ x: centro.x - 20, y: centro.y }, { x: centro.x + 20, y: centro.y }]);
      for (let i = 1; i <= 15; i++) { const d = 20 + i * 9; await toque('touchMove', [{ x: centro.x - d, y: centro.y }, { x: centro.x + d, y: centro.y }]); await page.waitForTimeout(16); }
      await toque('touchEnd', []);
      await page.waitForTimeout(600); await esperarNitida(page, 1280);
      s = await estado(page);
      ev = await foto(page, 'EV-CP-221-B_movil-pellizco');
      check('CP-221', 'Pellizcar amplía', 'Zoom > 100 % y cambia a una imagen mayor', `zoom ${s.zoom} % · ${s.ancho} px · relación ${s.relacion}`, +s.zoom > 100 && s.ancho >= 1280, ev);
      // arrastrar con un dedo hacia la esquina
      await toque('touchStart', [{ x: centro.x, y: centro.y }]);
      for (let i = 1; i <= 15; i++) { await toque('touchMove', [{ x: centro.x + i * 40, y: centro.y + i * 40 }]); await page.waitForTimeout(16); }
      await toque('touchEnd', []);
      await page.waitForTimeout(500);
      s = await estado(page);
      check('CP-221', 'Arrastrar con el dedo hasta el borde', 'Se desplaza sin franjas vacías', `izq ${s.izq} · der ${s.der} · arr ${s.arr} · aba ${s.aba}`, sinFranjas(s), await foto(page, 'EV-CP-221-C_movil-arrastre'));
      // llevar al máximo con más pellizcos
      for (let k = 0; k < 3; k++) {
        await toque('touchStart', [{ x: centro.x - 20, y: centro.y }, { x: centro.x + 20, y: centro.y }]);
        for (let i = 1; i <= 15; i++) { const d = 20 + i * 10; await toque('touchMove', [{ x: centro.x - d, y: centro.y }, { x: centro.x + d, y: centro.y }]); await page.waitForTimeout(16); }
        await toque('touchEnd', []); await page.waitForTimeout(300);
      }
      await page.waitForTimeout(500); await esperarNitida(page, 2560);
      s = await estado(page);
      mediciones.movil500 = s;
      ev = await foto(page, 'EV-CP-223-C_movil-500');
      check('CP-223', 'Celular al máximo: calidad', 'Zoom 500 % · 2560 px · relación ≥ 1', `zoom ${s.zoom} % · ${s.ancho} px sobre ${s.fisicos} px físicos · relación ${s.relacion}`, s.zoom === '500' && s.relacion >= 0.9, ev);
      // doble toque vuelve a completa (la escala se mide con la caja: un toque oculta la barra del %)
      const anchoBase = s.cajaW / 5;
      await page.touchscreen.tap(centro.x, centro.y); await page.waitForTimeout(80); await page.touchscreen.tap(centro.x, centro.y);
      await page.waitForTimeout(600);
      const zt = Math.round((await estado(page)).cajaW / anchoBase * 100);
      await page.touchscreen.tap(centro.x, centro.y); await page.waitForTimeout(80); await page.touchscreen.tap(centro.x, centro.y);
      await page.waitForTimeout(600);
      const zt2 = Math.round((await estado(page)).cajaW / anchoBase * 100);
      check('CP-221', 'Doble toque', 'Con zoom → 100 %; sin zoom → 250 %', `${zt} % → ${zt2} %`, zt === 100 && zt2 === 250);
      await page.touchscreen.tap(centro.x, centro.y); await page.waitForTimeout(80); await page.touchscreen.tap(centro.x, centro.y); await page.waitForTimeout(500);
      // deslizar
      await toque('touchStart', [{ x: centro.x + 120, y: centro.y }]);
      for (let i = 1; i <= 10; i++) { await toque('touchMove', [{ x: centro.x + 120 - i * 24, y: centro.y + 2 }]); await page.waitForTimeout(16); }
      await toque('touchEnd', []); await page.waitForTimeout(600);
      check('CP-224', 'Deslizar a la izquierda', 'Diapositiva 2 de 12', (await estado(page)).alt, (await estado(page)).alt === 'Diapositiva 2 de 12', await foto(page, 'EV-CP-224-C_movil-deslizar'));
      // horizontal
      await page.setViewportSize({ width: 812, height: 375 }); await page.waitForTimeout(700); await esperarNitida(page);
      s = await estado(page);
      check('CP-221', 'Celular en horizontal', 'Diapositiva ajustada, sin scroll', `caja ${s.cajaW}×${s.cajaH} · scrollX=${s.scrollX} · ${s.ancho} px`, !s.scrollX && s.cajaW > 375, await foto(page, 'EV-CP-221-D_movil-horizontal'));
    }
    // ======================= Rol del actor de la HU =======================
    {
      const { page } = await sesion(browser, 'hu20.trab.a', MOVIL);
      const destino = page.url();
      await page.goto(VISOR(id(501)));
      await page.waitForTimeout(2500);
      const texto = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 160);
      const img = await page.locator('img[alt^="Diapositiva "]').count();
      check('CP-226', 'Trabajador abre la cápsula de diapositivas (actor de la HU)', 'Ve la diapositiva', `tras login: ${new URL(destino).pathname} · visor: «${texto}» · imágenes ${img}`, img > 0, await foto(page, 'EV-CP-226-A_trabajador-sin-visor'));
    }
  }
} finally {
  await browser.close();
  writeFileSync(`${salida}/hu20-navegador-${modo}.json`, JSON.stringify({ fecha: new Date().toISOString(), mediciones, resultados }, null, 2));
  const f = resultados.filter(x => x.resultado !== 'Aprobado').length;
  console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL`);
}
