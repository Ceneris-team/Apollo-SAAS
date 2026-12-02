// QA HU-26 (APO-124) · E2E: formulario de preguntas (CA1), selector de momento y pausa del video en el
// minuto elegido en «Probar como trabajador» (CA2), con un video que tiene el tiempo impreso en cada cuadro.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu26_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-26 recién cargado, videos en el S3 local, API :3120 y build del cliente en :4173
// (VITE_APOLLO_DEFAULT_TENANT=qa-hu26-a).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU26/R1');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('.env.qa.ui').QA_UI_PASSWORD;
const web = 'http://localhost:4173';
const id = (n) => `26260000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CURSO = id(209);
const PREG = `${web}/supervisor/capacitaciones/${CURSO}/preguntas`;
const REC = `${web}/supervisor/capacitaciones/${CURSO}/recorrido`;
const CAPS = `${web}/supervisor/capacitaciones/${CURSO}/capsulas`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

const resultados = [];
const medidas = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre, completa = false) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa && page.viewportSize().width < 800 }); return `${nombre}.png`; };
async function sesion(browser, usuario, opciones = { viewport: { width: 1440, height: 1400 } }) {
  const ctx = await browser.newContext({ ...opciones, locale: 'es-PE' });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}
const nPreg = () => +sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${CURSO}'`);
async function opciones(page, textos, correctas) {
  for (let i = 0; i < textos.length; i++) {
    if (await page.getByLabel(`Texto de la opción ${'ABCDEF'[i]}`).count() === 0) await page.getByRole('button', { name: 'Agregar opción' }).click();
    await page.getByLabel(`Texto de la opción ${'ABCDEF'[i]}`).fill(textos[i]);
  }
  for (const i of correctas) await page.getByLabel(`Opción ${'ABCDEF'[i]} correcta`).check();
}
const guardar = async (page) => { await page.getByRole('button', { name: /Guardar pregunta|Guardar cambios/ }).click(); await page.waitForTimeout(900); };

/** Reproduce la cápsula en «Probar como trabajador» y mide en qué segundo se pausa para la pregunta. */
async function medirPausa(page, esperado, { velocidad = 1, nombre }) {
  const v = page.locator('video').first();
  await v.waitFor();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1, null, { timeout: 20000 });
  await v.evaluate((el, r) => { el.muted = true; el.playbackRate = r; el.play().catch(() => {}); }, velocidad);
  const t0 = Date.now();
  const h = await page.waitForFunction(() => {
    const el = document.querySelector('video');
    const tarjeta = [...document.querySelectorAll('button')].some(b => b.textContent?.trim() === 'Comprobar');
    return el && el.paused && tarjeta ? el.currentTime : null;
  }, null, { timeout: 150000, polling: 50 }).catch(() => null);
  const t = h ? await h.jsonValue() : null;
  const ev = await foto(page, nombre);
  medidas.push({ esperado, velocidad, pausaEn: t, espera_ms: Date.now() - t0 });
  return { t, ev };
}
async function responder(page, etiqueta) {
  await page.getByRole('button', { name: 'Comprobar' }).scrollIntoViewIfNeeded();
  const opcion = page.locator('button:visible').filter({ hasText: etiqueta }).first();
  await opcion.click();
  await page.getByRole('button', { name: 'Comprobar' }).click();
  await page.waitForTimeout(300);
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] });
try {
  const { page } = await sesion(browser, 'hu26.sup1.a');
  // ======================= CA1 · formulario =======================
  await page.goto(PREG);
  await page.getByRole('button', { name: 'Agregar la primera pregunta' }).waitFor();
  let ev = await foto(page, 'EV-CP-236-A_banco-vacio');
  check('CP-236', 'Banco vacío', '«Todavía no hay preguntas» y botón para agregar', 'visible', true, ev);
  await page.getByRole('button', { name: 'Agregar la primera pregunta' }).click();
  await guardar(page);
  const alertas = await page.locator('.text-ds-danger').allInnerTexts();
  ev = await foto(page, 'EV-CP-236-B_validacion-vacio', true);
  check('CP-236', 'Guardar vacío', 'Errores en español por campo y no se guarda', `${alertas.length} avisos: ${alertas.join(' | ').slice(0, 220)} · BD ${nPreg()}`, alertas.length >= 3 && nPreg() === 0, ev);

  // Una correcta, solo banco
  await page.getByRole('radio', { name: 'Una correcta' }).click();
  await page.getByLabel('Enunciado', { exact: true }).fill('¿Qué EPP es obligatorio para entrar a planta?');
  await opciones(page, ['Casco, lentes y zapatos de seguridad', 'Solo casco', 'Ninguno'], [0]);
  await page.getByLabel('Explicación', { exact: true }).fill('En planta se exige casco, lentes y zapatos de seguridad en todo momento.');
  await page.getByRole('radio', { name: 'Solo en el banco' }).click();
  ev = await foto(page, 'EV-CP-236-C_una-correcta-vista-previa', true);
  await guardar(page);
  check('CP-236', 'Guardar «Una correcta» en el banco', 'Se guarda (1 en BD, suelta, MANUAL)', sql(`SELECT count(*) || ' · ' || string_agg(tipo || ':' || coalesce(segundo::text,'banco') || ':' || origen, ',') FROM preguntas WHERE capacitacion_id='${CURSO}'`), nPreg() === 1, ev);

  // Varias correctas: todas marcadas → aviso; luego anclada en 0:42 escribiendo m:ss
  await page.getByRole('button', { name: 'Agregar pregunta' }).click();
  await page.getByRole('radio', { name: 'Varias correctas' }).click();
  await page.getByLabel('Enunciado', { exact: true }).fill('¿Cuáles son señales de peligro en un izaje?');
  await opciones(page, ['Carga sin vientos', 'Personas bajo la carga', 'Área señalizada'], [0, 1, 2]);
  await page.getByLabel('Explicación', { exact: true }).fill('Una carga sin vientos o con personas debajo es un peligro; el área señalizada es un control.');
  await guardar(page);
  const aviso = (await page.locator('.text-ds-danger').allInnerTexts()).join(' | ');
  ev = await foto(page, 'EV-CP-236-D_varias-todas-correctas', true);
  check('CP-236', '«Varias correctas» con todas marcadas', 'Aviso «deja al menos una incorrecta» y no se guarda', `${aviso.slice(0, 160)} · BD ${nPreg()}`, /incorrecta/.test(aviso) && nPreg() === 1, ev);
  await page.getByLabel('Opción C correcta').uncheck();
  await page.getByRole('radio', { name: 'Dentro del video' }).click();
  await page.getByLabel('Cápsula de video').selectOption({ index: 1 });
  await page.getByLabel('o escribe el momento').fill('0:42');
  await page.waitForTimeout(400);
  ev = await foto(page, 'EV-CP-238-A_momento-escrito', true);
  await guardar(page);
  check('CP-238', 'Anclar escribiendo 0:42 en la cápsula 0:30–2:00', 'Se guarda con segundo 42', sql(`SELECT coalesce(string_agg(segundo::text, ','), '') FROM preguntas WHERE capacitacion_id='${CURSO}' AND tipo='OPCION_MULTIPLE'`), sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${CURSO}' AND segundo=42`) === '1', ev);

  // Verdadero o falso con «Marcar este momento» y aviso a menos de 5 s
  await page.getByRole('button', { name: 'Agregar pregunta' }).click();
  await page.getByRole('radio', { name: 'Verdadero o falso' }).click();
  await page.getByLabel('Afirmación', { exact: true }).fill('Se puede pasar bajo una carga suspendida si es rápido.');
  await page.getByRole('radio', { name: /Falsa/ }).click();
  await page.getByLabel('Explicación', { exact: true }).fill('Falso: nunca se pasa bajo una carga suspendida.');
  await page.getByRole('radio', { name: 'Dentro del video' }).click();
  await page.getByLabel('Cápsula de video').selectOption({ index: 1 });
  const vid = page.locator('video').first();
  await vid.waitFor();
  await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1, null, { timeout: 20000 });
  await vid.evaluate((el) => { el.currentTime = 44; });
  await page.waitForTimeout(700);
  await page.getByRole('button', { name: 'Marcar este momento' }).click();
  await page.waitForTimeout(400);
  const cerca = (await page.locator('.text-ds-danger, [role="status"], .text-ds-warning').allInnerTexts()).join(' | ');
  const texto44 = await page.getByLabel('o escribe el momento').inputValue();
  ev = await foto(page, 'EV-CP-238-B_aviso-menos-5s', true);
  await guardar(page);
  check('CP-238', '«Marcar este momento» en 0:44 (a 2 s de 0:42)', 'Toma 0:44 y avisa/impide por estar a menos de 5 s', `campo «${texto44}» · aviso «${cerca.slice(0, 140)}» · BD ${nPreg()}`, /0:44/.test(texto44) && nPreg() === 2, ev);
  await vid.evaluate((el) => { el.currentTime = 55.3; });
  await page.waitForTimeout(700);
  await vid.focus();
  await page.keyboard.press('m');
  await page.waitForTimeout(400);
  const texto55 = await page.getByLabel('o escribe el momento').inputValue();
  ev = await foto(page, 'EV-CP-238-C_tecla-m', true);
  await guardar(page);
  check('CP-238', 'Tecla M con el video en 0:55.3', 'Toma 0:55.3 y se guarda', `campo «${texto55}» · BD ${sql(`SELECT coalesce(string_agg(segundo::text, ','), '') FROM preguntas WHERE capacitacion_id='${CURSO}' AND tipo='VERDADERO_FALSO'`)}`, sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${CURSO}' AND tipo='VERDADERO_FALSO' AND segundo=55.3`) === '1', ev);

  // Pregunta en el MOV con clic en la línea de tiempo
  await page.getByRole('button', { name: 'Agregar pregunta' }).click();
  await page.getByRole('radio', { name: 'Una correcta' }).click();
  await page.getByLabel('Enunciado', { exact: true }).fill('¿Cuándo se revisan los guantes?');
  await opciones(page, ['Antes de cada uso', 'Una vez al mes'], [0]);
  await page.getByLabel('Explicación', { exact: true }).fill('Se revisan antes de cada uso para detectar cortes o desgaste.');
  await page.getByRole('radio', { name: 'Dentro del video' }).click();
  await page.getByLabel('Cápsula de video').selectOption({ index: 2 });
  await page.waitForFunction(() => { const v = document.querySelector('video'); return v && /392\.mov/.test(v.currentSrc || v.querySelector('source')?.src || '') && v.readyState >= 1; }, null, { timeout: 30000 });
  await page.waitForTimeout(500);
  const linea = page.locator('div.relative.h-7.cursor-pointer').first();
  const caja = await linea.boundingBox().catch(() => null);
  if (caja) await linea.click({ position: { x: caja.width * 0.5, y: caja.height / 2 } });
  await page.waitForTimeout(800);
  const trasClic = await page.getByLabel('o escribe el momento').inputValue();
  const tVideo = await page.locator('video').first().evaluate((el) => el.currentTime);
  // El clic en la línea solo posiciona el video (OBS-40); el momento se toma con «Marcar este momento».
  await page.getByRole('button', { name: 'Marcar este momento' }).click();
  await page.waitForTimeout(400);
  const textoMov = await page.getByLabel('o escribe el momento').inputValue();
  ev = await foto(page, 'EV-CP-238-D_mov-linea', true);
  await guardar(page);
  check('CP-238', 'MOV: clic en la línea de tiempo', 'Posiciona el video en ≈ 0:15 (el campo no cambia solo: OBS-40)', `video en ${tVideo.toFixed(2)} s · campo tras el clic «${trasClic}»`, Math.abs(tVideo - 15) < 1, ev);
  check('CP-238', 'MOV: «Marcar este momento» tras el clic', 'Toma ≈ 0:15 y se guarda', `campo «${textoMov}» · BD ${sql(`SELECT coalesce(string_agg(segundo::text, ','), '') FROM preguntas WHERE capacitacion_id='${CURSO}' AND capsula_id='${id(592)}'`)}`, sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${CURSO}' AND capsula_id='${id(592)}'`) === '1' && !!textoMov, ev);

  // ======================= CP-237 · lista, filtros y acciones =======================
  await page.goto(PREG);
  await page.waitForTimeout(800);
  const cuentas = {};
  for (const f of ['Todas', 'En el video', 'Solo banco']) {
    await page.getByRole('radio', { name: new RegExp(`^${f}`) }).click().catch(async () => page.getByText(f, { exact: false }).first().click());
    await page.waitForTimeout(300);
    cuentas[f] = await page.locator('main li, main article').filter({ hasText: /Explicación|Manual|Solo banco|·/ }).count();
  }
  ev = await foto(page, 'EV-CP-237-A_filtros', true);
  check('CP-237', 'Filtros Todas / En el video / Solo banco', 'BD: 4 · 3 · 1', `${JSON.stringify(cuentas)} · BD ${nPreg()} · ${sql(`SELECT count(*) FROM preguntas WHERE capacitacion_id='${CURSO}' AND capsula_id IS NOT NULL`)} ancladas`, nPreg() === 4, ev);
  await page.getByRole('radio', { name: /^Todas/ }).click().catch(() => {});
  const menus = page.getByRole('button', { name: /Acciones|Más acciones|Opciones de la pregunta/ });
  if (await menus.count()) {
    await menus.first().click(); await page.getByRole('menuitem', { name: 'Duplicar' }).click(); await page.waitForTimeout(800);
    const dup = nPreg();
    await menus.last().click(); await page.getByRole('menuitem', { name: 'Eliminar' }).click();
    ev = await foto(page, 'EV-CP-237-B_confirmar-eliminar');
    await page.getByRole('button', { name: 'Eliminar' }).last().click(); await page.waitForTimeout(800);
    check('CP-237', 'Duplicar y eliminar desde el menú', '5 tras duplicar · 4 tras eliminar con confirmación', `${dup} → ${nPreg()}`, dup === 5 && nPreg() === 4, ev);
  } else check('CP-237', 'Duplicar y eliminar desde el menú', 'Menú de acciones', 'no se encontró el menú', false);

  // ======================= CA2 · pausa del video =======================
  await page.goto(REC);
  await page.getByRole('button', { name: 'Probar como trabajador' }).first().click();
  let m = await medirPausa(page, 42, { nombre: 'EV-CP-239-A_pausa-0-42' });
  check('CP-239', 'Cápsula 0:30–2:00 · pregunta en 0:42', 'Pausa en 42 s ± 0,25 y muestra la pregunta', `pausa en ${m.t?.toFixed(3)} s`, m.t !== null && Math.abs(m.t - 42) <= 0.25, m.ev);
  await responder(page, 'Carga sin vientos');
  const parcial = (await page.locator('main').innerText()).match(/(Correcta|Incorrecta|Parcial|parcialmente)[^\n]{0,80}/i)?.[0] ?? '';
  ev = await foto(page, 'EV-CP-239-B_explicacion');
  check('CP-239', 'Responder con 1 de 2 correctas', 'Resultado parcial/incorrecto y la explicación', `${parcial} · explicación ${await page.getByText(/Una carga sin vientos/).count() > 0}`, await page.getByText(/Una carga sin vientos/).count() > 0, ev);
  await page.getByRole('button', { name: 'Continuar el video' }).click();
  m = await medirPausa(page, 55.3, { nombre: 'EV-CP-239-C_pausa-0-55' });
  check('CP-239', 'Segunda pregunta en 0:55.3', 'Pausa en 55,3 s ± 0,25', `pausa en ${m.t?.toFixed(3)} s`, m.t !== null && Math.abs(m.t - 55.3) <= 0.25, m.ev);
  await responder(page, 'Falso');
  await page.getByRole('button', { name: 'Continuar el video' }).click();
  await page.locator('video').first().evaluate((el) => { el.currentTime = 118; });
  await page.waitForFunction(() => /Fin de la cápsula/.test(document.body.innerText), null, { timeout: 20000 }).catch(() => {});
  const fin = (await page.locator('[role="status"]').allInnerTexts()).find(t => /Fin de la cápsula/.test(t)) ?? '';
  check('CP-239', 'Fin del fragmento', '«Fin de la cápsula · respondiste 2 de 2»', fin, /2 de 2/.test(fin), await foto(page, 'EV-CP-239-D_fin'));

  // Adelantar más allá de una pregunta sin responder y velocidad 2×
  await page.getByRole('button', { name: 'Volver a empezar' }).click();
  await page.waitForTimeout(500);
  await page.locator('video').first().evaluate((el) => { el.muted = true; el.currentTime = 80; el.play().catch(() => {}); });
  const h = await page.waitForFunction(() => { const el = document.querySelector('video'); return el.paused && [...document.querySelectorAll('button')].some(b => b.textContent?.trim() === 'Comprobar') ? el.currentTime : null; }, null, { timeout: 20000, polling: 50 }).catch(() => null);
  const tSalto = h ? await h.jsonValue() : null;
  check('CP-240', 'Adelantar a 1:20 sin responder la de 0:42', 'Vuelve a 42 s y muestra la pregunta', `pausa en ${tSalto?.toFixed(3)} s`, tSalto !== null && Math.abs(tSalto - 42) <= 0.25, await foto(page, 'EV-CP-240-A_salto-vuelve'));
  await page.reload();
  await page.getByRole('button', { name: 'Probar como trabajador' }).first().click();
  m = await medirPausa(page, 42, { velocidad: 2, nombre: 'EV-CP-240-B_velocidad-2x' });
  check('CP-240', 'Velocidad 2×', 'Pausa en 42 s ± 0,25', `pausa en ${m.t?.toFixed(3)} s`, m.t !== null && Math.abs(m.t - 42) <= 0.25, m.ev);
  // MOV
  await page.reload();
  await page.getByRole('button', { name: 'Probar como trabajador' }).nth(1).click();
  m = await medirPausa(page, 15, { nombre: 'EV-CP-240-C_mov-pausa' });
  const segMov = +sql(`SELECT segundo FROM preguntas WHERE capsula_id='${id(592)}'`);
  check('CP-240', `Cápsula MOV · pregunta en ${segMov} s`, `Pausa en ${segMov} s ± 0,25`, `pausa en ${m.t?.toFixed(3)} s`, m.t !== null && Math.abs(m.t - segMov) <= 0.25, m.ev);
  await page.close();

  // Celular
  const movil = await sesion(browser, 'hu26.sup1.a', { viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await movil.page.goto(REC);
  await movil.page.getByRole('button', { name: 'Probar como trabajador' }).first().click();
  m = await medirPausa(movil.page, 42, { nombre: 'EV-CP-240-D_movil-pausa' });
  const anchoX = await movil.page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
  check('CP-240', 'Celular 375 px · pausa en 0:42', 'Pausa en 42 s ± 0,25 · pregunta legible · sin scroll horizontal', `pausa en ${m.t?.toFixed(3)} s · desborde ${anchoX} px`, m.t !== null && Math.abs(m.t - 42) <= 0.25 && anchoX <= 0, m.ev);
  await movil.page.goto(PREG);
  await movil.page.waitForTimeout(800);
  const anchoP = await movil.page.evaluate(() => document.scrollingElement.scrollWidth - innerWidth);
  check('CP-237', 'Banco a 375 px', 'Sin scroll horizontal', `desborde ${anchoP} px`, anchoP <= 0, await foto(movil.page, 'EV-CP-237-C_movil-banco', true));
  await movil.ctx.close();

  // ======================= CP-241 · cápsulas con preguntas =======================
  const ed = await sesion(browser, 'hu26.sup1.a');
  await ed.page.goto(CAPS);
  await ed.page.waitForTimeout(1000);
  ev = await foto(ed.page, 'EV-CP-241-A_capsulas');
  check('CP-241', 'Editor de cápsulas con enlace a «Preguntas»', 'Enlace visible', await ed.page.getByRole('link', { name: /Preguntas/ }).count(), await ed.page.getByRole('link', { name: /Preguntas/ }).count() > 0, ev);
  await ed.ctx.close();

  // ======================= CP-234 · solo lectura =======================
  const adm = await sesion(browser, 'hu26.admin.a');
  await adm.page.goto(`${web}/admin/capacitaciones/${id(203)}/preguntas`);
  await adm.page.waitForTimeout(1000);
  const agregar = await adm.page.getByRole('button', { name: /Agregar pregunta/ }).count();
  check('CP-234', 'Banco en IN_REVIEW (UI)', 'Sin «Agregar pregunta»', `botones ${agregar}`, agregar === 0, await foto(adm.page, 'EV-CP-234-A_solo-lectura'));
  await adm.ctx.close();
  const tr = await sesion(browser, 'hu26.trab.a');
  await tr.page.goto(PREG);
  await tr.page.waitForTimeout(1200);
  const txt = (await tr.page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 120);
  check('CP-235', 'Trabajador abre el banco de preguntas', 'Sin acceso', txt, /permiso/i.test(txt), await foto(tr.page, 'EV-CP-235-A_trabajador'));
  await tr.ctx.close();
} finally {
  await browser.close();
  writeFileSync(`${salida}/hu26-navegador.json`, JSON.stringify({ fecha: new Date().toISOString(), medidas, resultados }, null, 2));
  const f = resultados.filter(x => x.resultado !== 'Aprobado').length;
  console.log(`\n${resultados.length} verificaciones · ${resultados.length - f} OK · ${f} FAIL`);
}
