// QA HU-14 (APO-68) · E2E de /admin/sedes: alta y listado (CA1), duplicados (CA2), selector de «Nuevo usuario» (CA3),
// buscador, filtro e indicadores, desactivar/reactivar, validaciones, foco/Esc, 375 px y modo oscuro.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu14_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-14 recién cargado, API :3120 y cliente en :4173 (VITE_APOLLO_DEFAULT_TENANT=qa-hu14-a).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU14/R1');
mkdirSync(salida, { recursive: true });
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const web = 'http://localhost:4173';

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  const resultado = ok === 'OBS' ? 'Observación' : ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado, evidencia });
  console.log(`${ok === 'OBS' ? 'OBS ' : ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.screenshot({ path: `${salida}/${nombre}.png` }); return `${nombre}.png`; };

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE', timezoneId: 'America/Lima' });
const page = await ctx.newPage();
const errores = [];
page.on('pageerror', (e) => errores.push(e.message));
await page.goto(`${web}/login`);
await page.getByLabel('Usuario', { exact: true }).fill('hu14.admin.a');
await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });

const filas = () => page.locator('tbody tr');
const fila = (n) => filas().filter({ has: page.getByTitle(n, { exact: true }) });
const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const dialogo = () => page.getByRole('dialog').first();
const irSedes = async () => { await page.goto(`${web}/admin/sedes`); await fila('Sede Central').waitFor(); };
const abrirNueva = async () => { await page.getByRole('button', { name: /nueva sede/i }).first().click(); await dialogo().waitFor(); };
async function llenar({ nombre = '', ubicacion = '', desde = '', hasta = '' }) {
  await page.locator('#sede-nombre').fill(nombre);
  await page.locator('#sede-ubicacion').fill(ubicacion);
  await page.locator('#sede-vigenciaDesde').fill(desde);
  await page.locator('#sede-vigenciaHasta').fill(hasta);
}
const guardar = () => page.getByRole('button', { name: 'Crear sede', exact: true }).click();

await irSedes();
const inicial = await texto(page.locator('main'));
check('CP-311', 'Listado inicial con estados', '5 sedes: Activa, Inactiva, Programada, Vencida', `${await filas().count()} filas`, (await filas().count()) === 5, await foto(page, 'EV-CP-311_listado_inicial'));
console.log('INDICADORES:', inicial.slice(0, 260));
for (const [n, re] of [['Sede Central', /Activa/i], ['Almacén Inactivo', /Inactiva/i], ['Obra Programada', /Programada/i], ['Obra Vencida', /Vencida/i], ['Sede Solo Hoy', /Activa/i]]) {
  const t = await texto(fila(n));
  check('CP-311', `Estado de «${n}»`, re.source, t, re.test(t));
}
check('CP-311', 'La empresa A no ve sedes de B', 'sin «Sede de la Empresa B»', await fila('Sede de la Empresa B').count(), (await fila('Sede de la Empresa B').count()) === 0);

// CP-297 · CA1 en pantalla
await abrirNueva();
await llenar({ nombre: 'Planta Lurín', ubicacion: 'Antigua Panamericana Sur km 40', desde: '2026-01-01', hasta: '2027-12-31' });
const evForm = await foto(page, 'EV-CP-297_formulario');
await guardar();
await fila('Planta Lurín').waitFor();
const tL = await texto(fila('Planta Lurín'));
check('CP-297', 'La sede creada aparece en el listado', 'nombre, ubicación, vigencia y Activa', tL, /Antigua Panamericana/.test(tL) && /2026/.test(tL) && /2027/.test(tL) && /Activa/.test(tL), await foto(page, 'EV-CP-297_listado'));

// CP-299 · validaciones en pantalla
await abrirNueva();
await guardar();
let t = await texto(dialogo());
check('CP-299', 'Nombre vacío', '«El nombre es obligatorio»', /El nombre es obligatorio/.test(t), /El nombre es obligatorio/.test(t));
await llenar({ nombre: 'Fechas mal', desde: '2026-05-02', hasta: '2026-05-01' });
await guardar();
t = await texto(dialogo());
check('CP-299', 'Fin anterior al inicio', 'mensaje en el campo', /anterior a la fecha de inicio/.test(t), /anterior a la fecha de inicio/.test(t), await foto(page, 'EV-CP-299_fechas'));
await page.keyboard.press('Escape');
const pideDescartar = await page.getByText(/descartar/i).count();
check('CP-311', 'Esc con cambios pide confirmar el descarte', 'diálogo «Descartar»', pideDescartar > 0, pideDescartar > 0);
await irSedes();

// CP-300 y CP-301 · CA2 en pantalla
await abrirNueva();
await llenar({ nombre: 'planta lurín' });
await guardar();
await page.getByText('Ya existe una sede con ese nombre').waitFor();
check('CP-300', 'Duplicado en minúsculas muestra el mensaje y no cierra', 'mensaje visible', 'visible', true, await foto(page, 'EV-CP-300_duplicado'));
await llenar({ nombre: 'Planta Lurin', ubicacion: 'Duplicado sin tilde' });
await guardar();
await page.waitForTimeout(2000);
await irSedes();
const par = (await fila('Planta Lurin').count()) + (await fila('Planta Lurín').count());
await page.locator('#buscar-sedes').fill('planta lurin');
check('CP-301', '«Planta Lurin» junto a «Planta Lurín»', 'rechazado: 1 fila', `${par} filas en el listado`, par === 1, await foto(page, 'EV-CP-301_duplicado_tilde'));

// CP-311 · buscador, filtro e indicadores
await page.locator('#buscar-sedes').fill('almacen');
check('CP-311', 'Buscar sin tilde por nombre', 'Almacén Inactivo', await filas().count(), (await fila('Almacén Inactivo').count()) === 1 && (await filas().count()) === 1);
await page.locator('#buscar-sedes').fill('AREQUIPA');
check('CP-311', 'Buscar por ubicación', 'Obra Programada', await filas().count(), (await fila('Obra Programada').count()) === 1 && (await filas().count()) === 1);
await page.locator('#buscar-sedes').fill('zzzz');
check('CP-311', 'Sin resultados', 'estado vacío con «Limpiar filtros»', await page.getByText('Ninguna sede cumple').count(), (await page.getByText('Ninguna sede cumple').count()) === 1);
await irSedes();
const opciones = await page.locator('#filtro-estado-sede option').allTextContents();
await page.locator('#filtro-estado-sede').selectOption('disponibles');
const nDisp = await filas().count();
await page.locator('#filtro-estado-sede').selectOption('no-disponibles');
const nNo = await filas().count();
const evFiltro = await foto(page, 'EV-CP-311_filtro_no_disponibles');
await irSedes();
const total = await filas().count();
check('CP-311', `Filtro por estado (${opciones.join(' / ')})`, `disponibles + no disponibles = ${total}; no disponibles = 3`, `${nDisp} + ${nNo}`, nDisp + nNo === total && nNo === 3, evFiltro);
console.log('INDICADORES:', (await texto(page.locator('main'))).slice(0, 260), `| disp=${nDisp} no=${nNo} total=${total}`);

// CP-308 / CP-309 · acciones
const menu = async (n) => page.getByRole('button', { name: `Acciones para ${n}` }).click();
await menu('Almacén Inactivo');
const editar = page.getByRole('menuitem', { name: /editar sede/i });
const deshab = (await editar.getAttribute('aria-disabled')) === 'true' || (await editar.isDisabled());
check('CP-308', 'Editar deshabilitado en sede inactiva', 'deshabilitado', deshab, deshab, await foto(page, 'EV-CP-308_menu_inactiva'));
await irSedes();
await menu('Sede Central');
await page.getByRole('menuitem', { name: /desactivar sede/i }).click();
t = await texto(dialogo().or(page.getByRole('alertdialog')).first());
const evConf = await foto(page, 'EV-CP-309_confirmar_desactivar');
await page.getByRole('button', { name: 'Desactivar', exact: true }).click();
await page.waitForTimeout(1200);
let tc = await texto(fila('Sede Central'));
check('CP-309', 'Confirmación y desactivación', 'avisa que los usuarios siguen asignados; fila Inactiva', tc, /siguen? asignados?/.test(t) && /Inactiva/.test(tc), evConf);
await menu('Sede Central');
await page.getByRole('menuitem', { name: /reactivar sede/i }).click();
await page.getByRole('button', { name: 'Reactivar', exact: true }).click();
await page.waitForTimeout(1200);
tc = await texto(fila('Sede Central'));
check('CP-309', 'Reactivación', 'fila Activa', tc, /Activa/.test(tc) && !/Inactiva/.test(tc));

// CP-306 · CA3 selector de «Nuevo usuario»
await page.goto(`${web}/admin/usuarios`);
await page.getByRole('button', { name: /nuevo usuario/i }).first().click();
const sel = page.locator('#nuevo-sedes');
await sel.waitFor();
await page.waitForTimeout(800);
const ofrecidas = (await sel.locator('option').allTextContents()).filter((o) => !/Selecciona/.test(o));
await sel.scrollIntoViewIfNeeded();
await sel.evaluate((s) => { s.size = s.options.length; s.style.height = 'auto'; });
const evSel = await foto(page, 'EV-CP-306_selector_sede');
check('CP-306', 'Selector de sede en «Nuevo usuario»', 'sin Almacén Inactivo, Obra Programada ni Obra Vencida', ofrecidas.join(' · '), ofrecidas.includes('Sede Central') && ofrecidas.includes('Sede Solo Hoy') && !ofrecidas.some((o) => /Almacén Inactivo|Programada|Vencida/.test(o)), evSel);
const ayuda = await texto(dialogo());
console.log('AYUDA SEDE:', ayuda.match(/Solo sedes[^.]*\./)?.[0]);

// 375 px y modo oscuro
await page.setViewportSize({ width: 375, height: 812 });
await irSedes();
const desborde = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
check('CP-311', 'A 375 px la página no desborda', '0 px', `${desborde} px`, desborde <= 0, await foto(page, 'EV-CP-311_375px'));
await page.setViewportSize({ width: 1440, height: 900 });
await page.emulateMedia({ colorScheme: 'dark' });
await irSedes();
await page.waitForTimeout(1500);
await foto(page, 'EV-CP-311_oscuro');
check('CP-311', 'Sin errores de JavaScript', '0', errores.join(' | ') || '0', errores.length === 0);

await browser.close();
writeFileSync(`${salida}/hu14-navegador.json`, JSON.stringify(resultados, null, 2));
console.log(`\n${resultados.filter((x) => x.resultado === 'Aprobado').length}/${resultados.length} verificaciones aprobadas`);
