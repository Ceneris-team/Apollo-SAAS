// QA HU-15 (APO-73) · E2E de /admin/areas-puestos: alta dentro del área (CA1), no eliminar con trabajadores (CA2),
// pestañas, buscador, filtros, indicadores, «Nuevo usuario» filtrado por área y alta rápida, 375 px y modo oscuro.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu15_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-15 recién cargado, API :3120 y cliente en :4173 (VITE_APOLLO_DEFAULT_TENANT=qa-hu15-a).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU15/R1');
mkdirSync(salida, { recursive: true });
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const web = process.env.QA_WEB ?? 'http://localhost:4173';

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  const resultado = ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado: String(esperado), obtenido: String(obtenido), resultado, evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.waitForTimeout(500); await page.screenshot({ path: `${salida}/${nombre}.png` }); return `${nombre}.png`; };

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE', timezoneId: 'America/Lima' });
const page = await ctx.newPage();
page.setDefaultTimeout(10000);
const errores = [];
page.on('pageerror', (e) => errores.push(e.message));
await page.goto(`${web}/login`);
await page.getByLabel('Usuario', { exact: true }).fill('hu15.admin.a');
await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });

const filas = () => page.locator('tbody tr');
const fila = (n) => filas().filter({ has: page.getByTitle(n, { exact: true }) });
const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const dialogo = () => page.locator('[role=dialog]:visible, [role=alertdialog]:visible').last();
const ir = async () => { await page.goto(`${web}/admin/areas-puestos`); await fila('Soldador').waitFor(); };
const menu = async (n, item) => { await page.getByRole('button', { name: `Acciones para ${n}`, exact: true }).click(); await page.getByRole('menuitem', { name: item }).click(); };
const indicadores = async () => (await texto(page.locator('main'))).match(/^.*?(?=Puestos Áreas|Hay puestos|Listado)/)?.[0] ?? '';

// CP-326 · listado, indicadores, aviso «Sin área»
await ir();
let t = await texto(page.locator('main'));
check('CP-326', 'Listado inicial de puestos', '4 puestos de la empresa A, sin los de B', `${await filas().count()} filas`, (await filas().count()) === 4 && (await fila('Operario B').count()) === 0, await foto(page, 'EV-CP-326_listado'));
console.log('INDICADORES:', await indicadores());
check('CP-326', 'Indicadores: 3 áreas, 4 puestos, 3 admiten trabajadores', '3 / 4 / 3', await indicadores(), /Áreas 3 .*Puestos 4 .*admiten trabajadores 3/i.test(await indicadores()));
check('CP-326', 'Aviso de puestos sin área', 'aviso visible y fila «Sin área»', /aún no tienen área/.test(t), /aún no tienen área/.test(t) && /Sin área/.test(await texto(fila('Puesto Antiguo'))));

// CP-314 · CA1 en pantalla
await page.getByRole('button', { name: 'Nuevo puesto', exact: true }).first().click();
const opcionesArea = (await page.locator('#puesto-area option').allTextContents()).filter((o) => !/Selecciona/.test(o));
check('CP-314', 'El alta solo ofrece áreas activas', 'Mantenimiento, Operaciones', opcionesArea.join(', '), opcionesArea.length === 2 && !opcionesArea.some((o) => /Archivo/.test(o)));
await page.locator('#puesto-nombre').fill('Electricista');
await page.getByRole('button', { name: 'Crear puesto', exact: true }).click();
t = await texto(dialogo());
check('CP-314', 'Sin área no guarda', '«Selecciona el área a la que pertenece»', /Selecciona el área a la que pertenece/.test(t), /Selecciona el área a la que pertenece/.test(t), await foto(page, 'EV-CP-314_sin_area'));
await page.locator('#puesto-area').selectOption({ label: 'Mantenimiento' });
const evForm = await foto(page, 'EV-CP-314_formulario');
await page.getByRole('button', { name: 'Crear puesto', exact: true }).click();
await fila('Electricista').waitFor();
t = await texto(fila('Electricista'));
check('CP-314', 'El puesto creado aparece dentro del área elegida', 'Electricista · Mantenimiento · Activo', t, /Mantenimiento/.test(t) && /Activo/.test(t), evForm);
await page.locator('#filtro-area').selectOption({ label: 'Mantenimiento' });
const enMant = await filas().count();
check('CP-314', 'El filtro por área lo muestra', '2 filas: Electricista y Soldador', `${enMant} filas`, enMant === 2 && (await fila('Electricista').count()) === 1, await foto(page, 'EV-CP-314_filtro_area'));

// CP-319 · CA2 en pantalla
await ir();
await menu('Operario', /eliminar puesto/i);
t = await texto(dialogo());
const botones = (await dialogo().getByRole('button').allInnerTexts()).map((s) => s.trim()).filter(Boolean);
check('CP-319', 'Eliminar un puesto con trabajadores no se permite', '«No se puede eliminar», 2 trabajadores, sin botón Eliminar', `${botones.join(' / ')}`, /No se puede eliminar el puesto/.test(t) && /2 trabajadores asignados/.test(t) && !botones.some((x) => /^Eliminar/.test(x)), await foto(page, 'EV-CP-319_no_se_puede_eliminar'));
await page.keyboard.press('Escape');
check('CP-319', 'Esc cierra sin cambios', '0 diálogos y puesto Activo', await texto(fila('Operario')), (await page.locator('[role=dialog]:visible, [role=alertdialog]:visible').count()) === 0 && /Activo/.test(await texto(fila('Operario'))));
await menu('Operario', /eliminar puesto/i);
await dialogo().getByRole('button', { name: 'Desactivar puesto' }).click();
t = await texto(dialogo());
const evConf = await foto(page, 'EV-CP-319_confirmar_desactivar');
await dialogo().getByRole('button', { name: 'Desactivar', exact: true }).click();
await page.waitForTimeout(1200);
let tf = await texto(fila('Operario'));
check('CP-319', 'Ofrece desactivar y lo desactiva conservando los trabajadores', 'fila Inactivo con 2 trabajadores', tf, /siguen asignados/.test(t) && /Inactivo/.test(tf) && /\b2\b/.test(tf), evConf);
await foto(page, 'EV-CP-319_inactivo');
await menu('Operario', /eliminar puesto/i);
t = await texto(dialogo());
check('CP-319', 'Inactivo con trabajadores: solo informa', '«Entendido», sin Eliminar', t, /Entendido/.test(t) && /Ya está inactivo/.test(t));
await dialogo().getByRole('button', { name: 'Entendido' }).click();
await page.getByRole('button', { name: 'Acciones para Operario', exact: true }).click();
const editar = page.getByRole('menuitem', { name: /editar puesto/i });
const deshab = (await editar.getAttribute('aria-disabled')) === 'true' || (await editar.isDisabled());
check('CP-319', 'Editar deshabilitado en puesto inactivo', 'deshabilitado', deshab, deshab);
await page.getByRole('menuitem', { name: /reactivar puesto/i }).click();
await dialogo().getByRole('button', { name: 'Reactivar', exact: true }).click();
await page.waitForTimeout(1200);
tf = await texto(fila('Operario'));
check('CP-319', 'Reactivar', 'fila Activo', tf, /Activo/.test(tf) && !/Inactivo/.test(tf));

// CP-320 · eliminar sin trabajadores
await menu('Electricista', /eliminar puesto/i);
t = await texto(dialogo());
await foto(page, 'EV-CP-320_confirmar_eliminar');
await dialogo().getByRole('button', { name: 'Eliminar', exact: true }).click();
await page.waitForTimeout(1200);
check('CP-320', 'Puesto sin trabajadores se elimina tras confirmar', 'aviso irreversible y la fila desaparece', `${await fila('Electricista').count()} filas`, /no se puede deshacer/.test(t) && (await fila('Electricista').count()) === 0);

// CP-316 · área bloqueada al editar un puesto con trabajadores
await menu('Operario', /editar puesto/i);
const bloqueada = await page.locator('#puesto-area').isDisabled();
check('CP-316', 'Editar puesto con trabajadores: área bloqueada', 'selector deshabilitado con explicación', `deshabilitado=${bloqueada}`, bloqueada && /no se puede mover/.test(await texto(dialogo())), await foto(page, 'EV-CP-316_area_bloqueada'));
await page.keyboard.press('Escape');

// CP-321 · áreas
await ir();
await page.getByRole('tab', { name: 'Áreas' }).click();
check('CP-326', 'Pestaña Áreas', '3 áreas con conteos', `${await filas().count()} · ${await texto(fila('Operaciones'))}`, (await filas().count()) === 3 && /Operaciones 2 3/.test(await texto(fila('Operaciones'))), await foto(page, 'EV-CP-326_areas'));
await menu('Operaciones', /eliminar área/i);
t = await texto(dialogo());
check('CP-321', 'Área en uso: no se elimina y ofrece desactivar', '«Desactivar área»', t, /No se puede eliminar el área/.test(t) && /Desactivar área/.test(t), await foto(page, 'EV-CP-321_area_en_uso'));
await page.keyboard.press('Escape');
await menu('Mantenimiento', /desactivar área/i);
await dialogo().getByRole('button', { name: 'Desactivar', exact: true }).click();
await page.waitForTimeout(1200);
await page.getByRole('tab', { name: 'Puestos' }).click();
tf = await texto(fila('Soldador'));
check('CP-321', 'Sus puestos quedan «Área inactiva»', 'Área inactiva', tf, /Área inactiva/.test(tf), await foto(page, 'EV-CP-321_puesto_area_inactiva'));
console.log('INDICADORES tras desactivar área:', await indicadores());
check('CP-326', 'El indicador de puestos que admiten trabajadores baja', 'admiten 2', await indicadores(), /admiten trabajadores 2/i.test(await indicadores()));

// CP-326 · buscador y filtros
await page.locator('#filtro-estado-org').selectOption('inactivos');
const noAdm = (await filas().locator('td:first-child [title]').allTextContents()).join(', ');
check('CP-326', 'Filtro «No admiten trabajadores»', 'Puesto Antiguo y Soldador', noAdm, (await filas().count()) === 2 && /Antiguo/.test(noAdm) && /Soldador/.test(noAdm));
await page.locator('#filtro-estado-org').selectOption('activos');
check('CP-326', 'Filtro «Admiten trabajadores»', '2 filas', await filas().count(), (await filas().count()) === 2);
await page.locator('#filtro-estado-org').selectOption('');
await page.locator('#filtro-area').selectOption('sin-area');
check('CP-326', 'Filtro «Sin área»', 'Puesto Antiguo', await filas().count(), (await filas().count()) === 1 && (await fila('Puesto Antiguo').count()) === 1);
await page.locator('#filtro-area').selectOption('');
await page.locator('#buscar-organizacion').fill('MANTENIMIENTO');
check('CP-326', 'Buscar por área', 'Soldador', await filas().count(), (await filas().count()) === 1 && (await fila('Soldador').count()) === 1);
await page.locator('#buscar-organizacion').fill('zzzz');
check('CP-326', 'Sin resultados', 'estado vacío con «Limpiar filtros»', await page.getByRole('button', { name: 'Limpiar filtros' }).count(), (await page.getByRole('button', { name: 'Limpiar filtros' }).count()) === 1);
await page.getByRole('button', { name: 'Limpiar filtros' }).click();
check('CP-326', 'Limpiar filtros', '4 filas', await filas().count(), (await filas().count()) === 4);

// CP-322 / CP-323 / CP-324 · «Nuevo usuario»
await page.goto(`${web}/admin/usuarios`);
await page.getByRole('button', { name: /nuevo usuario/i }).first().click();
const selA = page.locator('#nuevo-areas');
const selP = page.locator('#nuevo-puestos');
await selA.waitFor();
await page.waitForTimeout(800);
const ops = async (s) => (await s.locator('option').allTextContents()).filter((o) => !/Selecciona|Elige|no tiene/.test(o));
check('CP-322', 'No ofrece áreas inactivas', 'solo Operaciones', (await ops(selA)).join(', '), (await ops(selA)).join() === 'Operaciones');
check('CP-323', 'Sin área elegida, el puesto está bloqueado', 'deshabilitado', await selP.isDisabled(), await selP.isDisabled());
await selA.selectOption({ label: 'Operaciones' });
const delArea = await ops(selP);
await selP.scrollIntoViewIfNeeded();
await selP.evaluate((s) => { s.size = s.options.length; s.style.height = 'auto'; });
check('CP-323', 'Solo ofrece los puestos del área elegida', 'Operario, Vigilante', delArea.join(', '), delArea.join() === 'Operario,Vigilante', await foto(page, 'EV-CP-323_puestos_del_area'));
await selP.evaluate((s) => { s.size = 0; s.style.height = ''; });
await page.getByRole('button', { name: 'Agregar puesto' }).click();
await selP.fill('Gruero');
await page.getByRole('button', { name: 'Guardar puesto' }).click();
await page.waitForTimeout(1500);
const elegido = await selP.evaluate((s) => s.options[s.selectedIndex]?.text);
check('CP-324', 'El alta rápida crea y selecciona el puesto', 'Gruero seleccionado', elegido, elegido === 'Gruero', await foto(page, 'EV-CP-324_alta_rapida'));
await page.getByRole('button', { name: 'Agregar área' }).click();
await selA.fill('Seguridad');
await page.getByRole('button', { name: 'Guardar área' }).click();
await page.waitForTimeout(1500);
const trasArea = await selP.evaluate((s) => s.options[s.selectedIndex]?.text);
check('CP-323', 'Al cambiar de área se limpia el puesto anterior', 'puesto sin elegir', trasArea, !/Gruero/.test(trasArea));
await page.goto(`${web}/admin/areas-puestos`);
await fila('Gruero').waitFor();
tf = await texto(fila('Gruero'));
check('CP-324', 'El puesto del alta rápida quedó en el área elegida', 'Gruero · Operaciones', tf, /Operaciones/.test(tf));

// CP-317 · tildes en pantalla
for (const n of ['Producción', 'Produccion']) {
  await page.getByRole('button', { name: 'Nueva área', exact: true }).first().click();
  await page.locator('#area-nombre').fill(n);
  await page.getByRole('button', { name: 'Crear área', exact: true }).click();
  await page.waitForTimeout(1500);
}
const aunAbierto = await page.locator('#area-nombre').count();
if (aunAbierto) await page.goto(`${web}/admin/areas-puestos`);
await page.getByRole('tab', { name: 'Áreas' }).click();
await page.locator('#buscar-organizacion').fill('produccion');
await page.waitForTimeout(600);
const par = await filas().count();
await page.waitForTimeout(4000);
check('CP-317', 'Crear «Produccion» existiendo «Producción»', 'rechazado: 1 área', `${par} áreas en el listado`, par === 1, await foto(page, 'EV-CP-317_duplicado_tilde'));

// CP-326 · 375 px y modo oscuro
await page.setViewportSize({ width: 375, height: 812 });
await ir();
const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check('CP-326', 'A 375 px la página no desborda', '0 px', `${desborde} px`, desborde <= 0, await foto(page, 'EV-CP-326_375px'));
await page.setViewportSize({ width: 1440, height: 900 });
await page.emulateMedia({ colorScheme: 'dark' });
await ir();
await page.waitForTimeout(1500);
await foto(page, 'EV-CP-326_oscuro');
check('CP-326', 'Sin errores de JavaScript', '0', errores.join(' | ') || '0', errores.length === 0);

await browser.close();
writeFileSync(`${salida}/hu15-navegador.json`, JSON.stringify(resultados, null, 2));
console.log(`\n${resultados.filter((x) => x.resultado === 'Aprobado').length}/${resultados.length} verificaciones aprobadas`);
