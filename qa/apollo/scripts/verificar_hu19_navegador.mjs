// QA HU-19 (APO-93) · E2E en navegador: crear cápsula (CA1), arrastrar y guardar (CA2), teclado, descartar,
// menú Subir/Bajar, conflicto entre pestañas, solo lectura, límite, permisos y vista móvil.
// Uso: PLAYWRIGHT_PATH=<ruta a node_modules/playwright> node qa/apollo/scripts/verificar_hu19_navegador.mjs <carpeta-salida>
// Requiere: fixture preparar_hu19_fixture.sql recién cargado, API en :3000 y cliente Vite en :5173.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU19/R1');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('.env.qa.ui').QA_UI_PASSWORD;
const web = 'http://qa-hu19-a.app.localhost:5173';
const id = (n) => `19190000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const CURSO = id(208);
const URL_CAPS = `${web}/admin/capacitaciones/${CURSO}/capsulas`;

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: true }); return `${nombre}.png`; };

async function sesion(browser, usuario, viewport = { width: 1440, height: 900 }) {
  const ctx = await browser.newContext({ viewport, locale: 'es-PE' });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 });
  return { ctx, page };
}
const lista = async (page) => (await page.getByRole('button', { name: /^Mover «/ }).evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')))).map(s => s.replace(/^Mover «(.*)», posición.*$/, '$1'));
const vista = (page) => page.locator('aside[aria-labelledby="titulo-vista"] ol li p.text-sm').allInnerTexts();
const asa = (page, titulo) => page.getByRole('button', { name: new RegExp(`^Mover «${titulo}»`) });

async function arrastrar(page, origen, destino) {
  const a = await origen.boundingBox(); const b = await destino.boundingBox();
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 20; i++) await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2 + ((b.y - a.y - 8) * i) / 20);
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(300);
}

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
try {
  const { page } = await sesion(browser, 'hu19.admin.a');
  await page.goto(URL_CAPS);
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  let ev = await foto(page, 'EV-CP-164-A_editor-inicial');
  check('CP-164', 'Editor carga las 3 cápsulas sembradas y la vista del trabajador', 'Bienvenida / Reglamento / Uso de EPP', (await lista(page)).join(' / '), (await lista(page)).join('|') === 'Bienvenida|Reglamento|Uso de EPP', ev);

  // ---- CP-164 · CA1 en UI ----
  await page.getByRole('button', { name: 'Nueva cápsula' }).click();
  await page.getByRole('button', { name: /^Video/ }).click();
  await page.locator('#capsula-titulo').fill('Casco y barbiquejo');
  await page.locator('#capsula-material').selectOption({ label: 'Video inducción.mp4' });
  await page.locator('#capsula-inicio').fill('1:00');
  await page.locator('#capsula-fin').fill('1:03');
  await page.getByRole('button', { name: 'Agregar al recorrido' }).click();
  await page.waitForTimeout(300);
  const errorUi = await page.getByRole('dialog').innerText();
  ev = await foto(page, 'EV-CP-164-B_validacion-fragmento');
  check('CP-164', 'Fragmento de 3 s: el modal muestra el error y no guarda', 'Mensaje de mínimo 5 s; modal abierto', /5 s|5 segundos/i.test(errorUi) ? 'Mensaje visible' : `Sin mensaje: ${errorUi.slice(0, 160)}`, /5 s|5 segundos/i.test(errorUi), ev);
  await page.locator('#capsula-fin').fill('2:30');
  await page.getByRole('button', { name: 'Agregar al recorrido' }).click();
  await page.getByText('Cápsula agregada al recorrido').waitFor({ timeout: 8000 });
  await page.waitForTimeout(300);
  let l = await lista(page);
  ev = await foto(page, 'EV-CP-164-C_capsula-agregada-al-final');
  check('CP-164', 'La cápsula nueva aparece al final de la lista y en la vista del trabajador', 'Último: Casco y barbiquejo (lista y vista)', `${l.at(-1)} · vista: ${(await vista(page)).at(-1)}`,
    l.at(-1) === 'Casco y barbiquejo' && (await vista(page)).at(-1) === 'Casco y barbiquejo' && l.length === 4, ev);

  // ---- CP-167 · CA2 arrastre con ratón ----
  await arrastrar(page, asa(page, 'Casco y barbiquejo'), asa(page, 'Bienvenida'));
  l = await lista(page);
  const barra = page.getByRole('region', { name: 'Cambios de orden sin guardar' });
  ev = await foto(page, 'EV-CP-167-A_arrastre-sin-guardar');
  check('CP-167', 'Tras arrastrar: nuevo orden en la lista, barra fija y la vista del trabajador aún con el orden guardado',
    'Lista: Casco primero · barra visible · vista sin cambios con «Sin guardar»', `${l.join(' / ')} · barra=${await barra.isVisible()} · vista: ${(await vista(page)).join(' / ')}`,
    l[0] === 'Casco y barbiquejo' && await barra.isVisible() && (await vista(page))[0] === 'Bienvenida', ev);
  await page.getByRole('button', { name: 'Guardar orden' }).click();
  await barra.waitFor({ state: 'hidden', timeout: 8000 });
  await page.reload();
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  l = await lista(page);
  ev = await foto(page, 'EV-CP-167-B_guardado-y-recargado');
  check('CP-167', 'Guardar y recargar: el orden persiste en la lista y en la vista del trabajador', 'Casco / Bienvenida / Reglamento / Uso de EPP', `${l.join(' / ')} · vista: ${(await vista(page)).join(' / ')}`,
    l.join('|') === 'Casco y barbiquejo|Bienvenida|Reglamento|Uso de EPP' && (await vista(page)).join('|') === l.join('|'), ev);
  await page.goto(`${web}/admin/capacitaciones/${CURSO}/recorrido`);
  await page.waitForLoadState('networkidle');
  const textoRecorrido = await page.locator('main').innerText();
  const pos = ['Casco y barbiquejo', 'Bienvenida', 'Reglamento', 'Uso de EPP'].map(t => textoRecorrido.indexOf(t));
  ev = await foto(page, 'EV-CP-167-C_vista-previa-recorrido');
  check('CP-167', 'Vista previa /recorrido muestra los pasos en el orden guardado (CA2)', 'Casco → Bienvenida → Reglamento → Uso de EPP', pos.join(' < '), pos.every((p, i) => p >= 0 && (i === 0 || p > pos[i - 1])), ev);

  // ---- CP-168 · teclado, descartar, menú, aviso al salir ----
  await page.goto(URL_CAPS);
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  await asa(page, 'Uso de EPP').focus();
  await page.keyboard.press('Space');
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(200);
  await page.keyboard.press('Space');
  await page.waitForTimeout(400);
  const anuncio = await page.locator('[id^="DndLiveRegion"]').innerText().catch(() => '');
  l = await lista(page);
  ev = await foto(page, 'EV-CP-168-A_teclado');
  check('CP-168', 'Reordenar con teclado (Espacio, ↑↑, Espacio) con anuncio en español', 'Uso de EPP pasa a la posición 2 · anuncio «quedó en la posición…»', `${l.join(' / ')} · anuncio: «${anuncio.trim().slice(0, 120)}»`,
    l[1] === 'Uso de EPP' && /posición/.test(anuncio), ev);
  let dialogo = '';
  page.once('dialog', async d => { dialogo = d.type(); await d.dismiss(); });
  await page.evaluate(() => { location.reload(); }).catch(() => {});
  await page.waitForTimeout(800);
  check('CP-168', 'Con cambios sin guardar, recargar pide confirmación', 'Diálogo beforeunload', dialogo || 'Sin diálogo', dialogo === 'beforeunload');
  await page.getByRole('button', { name: 'Descartar' }).click();
  await page.waitForTimeout(300);
  l = await lista(page);
  ev = await foto(page, 'EV-CP-168-B_descartar');
  check('CP-168', 'Descartar restaura el orden guardado y oculta la barra', 'Casco / Bienvenida / Reglamento / Uso de EPP · sin barra', `${l.join(' / ')} · barra=${await barra.isVisible()}`,
    l.join('|') === 'Casco y barbiquejo|Bienvenida|Reglamento|Uso de EPP' && !(await barra.isVisible()), ev);
  await page.getByRole('button', { name: 'Acciones de «Reglamento»' }).click();
  await page.getByRole('menuitem', { name: 'Bajar' }).click();
  await page.waitForTimeout(300);
  l = await lista(page);
  check('CP-168', 'Menú «Bajar» mueve una posición y pide guardar', 'Reglamento en la posición 4 · barra visible', `${l.join(' / ')} · barra=${await barra.isVisible()}`, l[3] === 'Reglamento' && await barra.isVisible());
  await page.getByRole('button', { name: 'Acciones de «Bienvenida»' }).click();
  const editarDeshab = await page.getByRole('menuitem', { name: 'Editar' }).getAttribute('aria-disabled');
  ev = await foto(page, 'EV-CP-168-C_menu-con-cambios-pendientes');
  await page.keyboard.press('Escape');
  check('CP-168', 'Con orden sin guardar, Editar y Nueva cápsula quedan bloqueados', 'Editar deshabilitado · Nueva cápsula deshabilitado', `editar aria-disabled=${editarDeshab} · nueva=${await page.getByRole('button', { name: 'Nueva cápsula' }).isDisabled()}`,
    editarDeshab === 'true' && await page.getByRole('button', { name: 'Nueva cápsula' }).isDisabled(), ev);
  await page.getByRole('button', { name: 'Descartar' }).click();

  // ---- CP-169 · conflicto entre pestañas ----
  // Pestaña nueva vacía (URL pegada): no hereda sessionStorage → OBS-29 (patrón previo de HU-17/18).
  const vacia = await page.context().newPage();
  await vacia.goto(URL_CAPS);
  await vacia.waitForTimeout(1500);
  const textoVacia = await vacia.locator('body').innerText();
  ev = await foto(vacia, 'EV-CP-169-B_pestana-nueva-sin-sesion');
  check('CP-169', 'Informativo · pestaña nueva con la URL pegada (cookie válida)', 'Se registra el comportamiento (OBS-29)', textoVacia.replace(/\s+/g, ' ').slice(0, 120), true, ev);
  await vacia.close();
  // Pestaña duplicada: copia sessionStorage como hace «Duplicar pestaña».
  const almacen = await page.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(sessionStorage))));
  const pestañaB = await page.context().newPage();
  await pestañaB.addInitScript(s => { if (!sessionStorage.length) for (const [k, v] of Object.entries(JSON.parse(s))) sessionStorage.setItem(k, v); }, almacen);
  await pestañaB.goto(URL_CAPS);
  await pestañaB.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  await arrastrar(page, asa(page, 'Uso de EPP'), asa(page, 'Casco y barbiquejo'));
  await page.getByRole('button', { name: 'Guardar orden' }).click();
  await barra.waitFor({ state: 'hidden', timeout: 8000 });
  await pestañaB.getByRole('button', { name: 'Acciones de «Reglamento»' }).click();
  await pestañaB.getByRole('menuitem', { name: 'Subir' }).click();
  await pestañaB.getByRole('button', { name: 'Guardar orden' }).click();
  await pestañaB.waitForTimeout(1500);
  const textoB = await pestañaB.locator('body').innerText();
  const lB = await lista(pestañaB);
  ev = await foto(pestañaB, 'EV-CP-169-A_conflicto-pestanas');
  check('CP-169', 'Pestaña con versión vieja guarda: aviso de conflicto y recarga con el orden de la otra pestaña', 'Aviso «otra pestaña» · lista = Uso de EPP primero',
    `aviso=${/otra pestaña/i.test(textoB)} · ${lB.join(' / ')}`, /otra pestaña/i.test(textoB) && lB[0] === 'Uso de EPP', ev);
  await pestañaB.close();

  // ---- CP-171 / CP-174 · solo lectura y límite ----
  await page.goto(`${web}/admin/capacitaciones/${id(203)}/capsulas`);
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  const asas = await page.getByRole('button', { name: /^Mover/ }).count();
  const nueva = await page.getByRole('button', { name: 'Nueva cápsula' }).count();
  ev = await foto(page, 'EV-CP-171-A_en-revision-solo-lectura');
  check('CP-171', 'Capacitación IN_REVIEW: sin asas de arrastre ni botón Nueva cápsula', '0 asas · 0 botones', `${asas} asas · ${nueva} botones`, asas === 0 && nueva === 0, ev);
  await page.goto(`${web}/admin/capacitaciones/${id(207)}/capsulas`);
  await page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  const btn = page.getByRole('button', { name: 'Nueva cápsula' });
  ev = await foto(page, 'EV-CP-174-A_limite-50');
  check('CP-174', 'Curso con 50 cápsulas: Nueva cápsula deshabilitado con aviso del máximo', 'Deshabilitado · title «Máximo 50 cápsulas»', `disabled=${await btn.isDisabled()} · title=${await btn.getAttribute('title')}`,
    await btn.isDisabled() && /50/.test(await btn.getAttribute('title') ?? ''), ev);

  // ---- CP-172 · trabajador ----
  const t = await sesion(browser, 'hu19.trab.a');
  await t.page.goto(URL_CAPS);
  await t.page.waitForTimeout(1500);
  const textoT = await t.page.locator('body').innerText();
  ev = await foto(t.page, 'EV-CP-172-A_trabajador-sin-acceso');
  check('CP-172', 'Trabajador abre la URL del editor: no ve ni puede editar cápsulas', 'Sin lista de cápsulas ni asas', `asas=${await t.page.getByRole('button', { name: /^Mover/ }).count()} · títulos visibles=${['Bienvenida', 'Reglamento'].filter(x => textoT.includes(x)).length} · url=${new URL(t.page.url()).pathname}`,
    (await t.page.getByRole('button', { name: /^Mover/ }).count()) === 0 && !textoT.includes('Reglamento'), ev);
  await t.ctx.close();

  // ---- CP-175 · móvil 375 px ----
  const m = await sesion(browser, 'hu19.sup1.a', { width: 375, height: 812 });
  await m.page.goto(`${web}/supervisor/capacitaciones/${id(201)}/capsulas`);
  await m.page.waitForTimeout(1500);
  const textoM = await m.page.locator('body').innerText();
  const desborde = await m.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ev = await foto(m.page, 'EV-CP-175-A_movil-375-editor');
  check('CP-175', 'Editor a 375 px sin desborde horizontal', 'scrollWidth − clientWidth = 0', `${desborde} px · ${textoM.includes('Así lo verá el trabajador') ? 'vista visible' : 'sin vista'}`, desborde <= 0, ev);
  await m.ctx.close();
  const m2 = await sesion(browser, 'hu19.admin.a', { width: 375, height: 812 });
  await m2.page.goto(URL_CAPS);
  await m2.page.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  await m2.page.getByRole('button', { name: 'Acciones de «Bienvenida»' }).click();
  await m2.page.getByRole('menuitem', { name: 'Subir' }).click();
  await m2.page.waitForTimeout(300);
  const d2 = await m2.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ev = await foto(m2.page, 'EV-CP-175-B_movil-375-barra-guardar');
  check('CP-175', 'A 375 px: menú Subir y barra Guardar/Descartar visibles sin desborde', 'Barra visible · 0 px', `barra=${await m2.page.getByRole('region', { name: 'Cambios de orden sin guardar' }).isVisible()} · ${d2} px`,
    await m2.page.getByRole('region', { name: 'Cambios de orden sin guardar' }).isVisible() && d2 <= 0, ev);
  await m2.page.getByRole('button', { name: 'Descartar' }).click();
  await m2.page.goto(`${web}/admin/capacitaciones/${CURSO}/recorrido`);
  await m2.page.waitForLoadState('networkidle');
  const d3 = await m2.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  ev = await foto(m2.page, 'EV-CP-175-C_movil-375-recorrido');
  check('CP-175', 'Vista previa del recorrido a 375 px', 'Sin desborde', `${d3} px`, d3 <= 0, ev);
  await m2.ctx.close();
} catch (e) {
  let k = 0; for (const c of browser.contexts()) for (const p of c.pages()) await p.screenshot({ path: `${salida}/_error-${k++}.png`, fullPage: true }).catch(() => {});
  check('ERROR', 'Ejecución interrumpida', 'Sin errores', e.message.split('\n')[0], false);
} finally {
  await browser.close();
  const resumen = { aprobados: resultados.filter(x => x.resultado === 'Aprobado').length, fallidos: resultados.filter(x => x.resultado === 'Fallido').length, total: resultados.length };
  writeFileSync(`${salida}/hu19-navegador.json`, JSON.stringify({ web, fecha: new Date().toISOString(), resumen, resultados }, null, 2));
  console.log(JSON.stringify(resumen));
}
