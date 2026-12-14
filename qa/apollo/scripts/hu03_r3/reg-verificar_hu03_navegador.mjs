// QA HU-03 (APO-12) · E2E en el cliente real: columna «Plan y uso» y filtro «Cerca del límite» (superadmin),
// modal «Plan y límites» con vista previa, validación, guardado e historial (CA1), campana de notificaciones
// (detalle 2) y mensajes de bloqueo al crear usuario, cargar Excel y subir material (CA2).
// Uso (desde apps/api, para resolver exceljs): PLAYWRIGHT_PATH=<node_modules/playwright> node ../../qa/apollo/scripts/verificar_hu03_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-03 + verificar_hu03_api.mjs + verificar_hu03_creditos.mjs ya ejecutados, API :3120 y cliente en :4182.
// El tenant sale del subdominio: <subdominio>.apollo.localhost:4182 (Chromium resuelve *.localhost a loopback).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(resolve('package.json'));
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const ExcelJS = require('exceljs');
const salida = resolve(process.argv[2] ?? '../../qa/apollo/03_Evidencias/HU03/R1-e0a4777');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('../../.env.qa.ui').QA_UI_PASSWORD;
const web = (sub) => (sub ? `http://${sub}.apollo.localhost:4182` : 'http://localhost:4182');
const id = (n) => `03030000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apo12-r3-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  const resultado = ok === 'OBS' ? 'Observación' : ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado, evidencia });
  console.log(`${ok === 'OBS' ? 'OBS ' : ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre, completa = false) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa }); return `${nombre}.png`; };
async function sesion(browser, usuario, sub) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'es-PE', timezoneId: 'America/Lima' });
  const page = await ctx.newPage();
  await page.goto(`${web(sub)}/login`);
  await page.getByLabel('Usuario', { exact: true }).waitFor({ timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 30000, waitUntil: 'commit' }).catch(async (e) => { console.log('LOGIN-DIAG', usuario, page.url(), (await page.innerText('body')).replace(/\s+/g, ' ').slice(0, 300)); await page.screenshot({ path: process.env.TEMP + '/login-fallo.png' }); throw e; });
  return { ctx, page };
}
const textoDe = (loc) => loc.innerText().then(t => t.replace(/\s+/g, ' ').trim()).catch(() => '');

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });

// ── CP-281 · Lista de empresas: columna «Plan y uso» y filtro «Cerca del límite»
let { ctx, page } = await sesion(browser, 'qa.superadmin');
await page.goto(`${web()}/superadmin/empresas`);
await page.getByRole('search', { name: 'Buscar empresas' }).locator('input').first().fill('QA HU03');
await page.getByRole('button', { name: /Plan .* de QA HU03 Básico SAC/ }).waitFor({ timeout: 15000 });
const filas = async () => (await page.locator('tbody tr').allInnerTexts()).map(t => t.replace(/\s+/g, ' ').trim());
const todas = await filas();
const evLista = await foto(page, 'EV-HU03-01_CP-281_lista-plan-y-uso');
const filaA = todas.find(t => t.includes('QA HU03 Usuarios SAC')) ?? '';
check('CP-281', 'La columna «Plan y uso» muestra plan, «personalizado» y uso de cada recurso', 'Fila A con Estándar y 11/12 usuarios', filaA.slice(0, 160), /Estándar/.test(filaA) && /11/.test(filaA) && /12/.test(filaA), evLista);
await page.getByLabel('Uso del plan').selectOption({ label: 'Cerca del límite' }).catch(async () => page.getByLabel('Uso del plan').selectOption('cerca'));
await page.waitForTimeout(500);
const cerca = (await filas()).map(t => (t.match(/QA HU03 [^\d]+? SAC/) ?? [''])[0]).filter(Boolean);
const evFiltro = await foto(page, 'EV-HU03-02_CP-281_filtro-cerca-del-limite');
check('CP-281', 'El filtro «Cerca del límite» deja solo las empresas con algún recurso ≥ 80 %', 'Usuarios (91 %), Almacenamiento (100 %), Carga y concurrencia (100 %)', cerca.join(' · '), cerca.length === 3 && ['Usuarios', 'Almacenamiento', 'Carga y concurrencia'].every(n => cerca.some(c => c.includes(n))), evFiltro);
await page.getByLabel('Uso del plan').selectOption({ index: 0 });

// ── CP-280 · Modal «Plan y límites»: vista previa, validación, guardado e historial
await page.getByRole('button', { name: /de QA HU03 Usuarios SAC: ver o editar límites/ }).click();
const modal = page.getByRole('dialog');
await page.locator('#limite-usuarios').waitFor({ timeout: 15000 });
const valorInicial = await page.locator('#limite-usuarios').inputValue();
await page.locator('#limite-usuarios').fill('10');
const aviso = await textoDe(modal.getByText(/Con este límite la empresa queda al/));
const evPrev = await foto(page, 'EV-HU03-03_CP-280_modal-vista-previa');
check('CP-280', 'Vista previa: bajar a 10 con 11 activos advierte el bloqueo antes de guardar', 'Campo con 12 · mensaje «queda al 110 % …»', `campo=${valorInicial} · «${aviso}»`, valorInicial === '12' && /110 %/.test(aviso), evPrev);
await page.locator('#limite-usuarios').fill('0');
await modal.getByRole('button', { name: 'Guardar cambios' }).click().catch(() => {});
await page.getByRole('button', { name: 'Guardar cambios' }).click().catch(() => {});
await page.waitForTimeout(400);
const errorCero = await textoDe(page.getByRole('dialog').locator('[role=alert], .text-ds-danger').first());
const evVal = await foto(page, 'EV-HU03-04_CP-280_modal-validacion');
const sigue = sql(`SELECT limite_usuarios FROM empresas WHERE id='${id(1)}'`);
check('CP-280', 'Un límite de 0 usuarios se rechaza en el formulario y no se guarda', 'Mensaje de error · BD sigue en 12', `«${errorCero}» · BD=${sigue}`, !!errorCero && sigue === '12', evVal);
await page.locator('#limite-usuarios').fill('13');
await page.getByRole('button', { name: 'Guardar cambios' }).click();
await page.getByRole('dialog').waitFor({ state: 'detached', timeout: 15000 });
const guardado = sql(`SELECT limite_usuarios FROM empresas WHERE id='${id(1)}'`);
await page.getByRole('button', { name: /de QA HU03 Usuarios SAC: ver o editar límites/ }).click();
await page.getByRole('button', { name: 'Ver historial de cambios' }).click();
const hist = await page.getByRole('dialog').locator('ul li').allInnerTexts();
const evHist = await foto(page, 'EV-HU03-05_CP-280_modal-historial');
check('CP-280', 'Guardar 13 se aplica y el historial lista los cambios con autor', 'BD=13 · 2 entradas «Plan Estándar: límites editados · … · QA Superadmin»', `BD=${guardado} · ${hist.length} entradas · ${hist.map(h => h.replace(/\s+/g, ' ')).join(' | ')}`, guardado === '13' && hist.length === 2 && hist.every(h => /Superadmin/.test(h)), evHist);
const detalle = hist.some(h => /usuarios|→ *\d/i.test(h));
check('CP-280', 'El historial en pantalla muestra qué valores cambiaron', 'Antes y después de cada límite', detalle ? 'Muestra valores' : 'Solo «límites editados», fecha y autor; los valores anterior/nuevo están en la API pero no se muestran', detalle ? true : 'OBS', evHist);
await page.keyboard.press('Escape');
await ctx.close();

// ── CP-282 · Campana de notificaciones (admin C: avisos de 80 % y 100 % de almacenamiento)
({ ctx, page } = await sesion(browser, 'hu03.admin.c', 'qa-hu03-c'));
const campana = page.getByRole('button', { name: /^Notificaciones/ });
await page.getByRole('button', { name: /sin leer/ }).waitFor({ timeout: 15000 }).catch(() => {});
const etiqueta1 = await campana.getAttribute('aria-label');
await campana.click();
const menu = page.getByRole('menu');
await menu.waitFor();
const items = await textoDe(menu);
const evCampana = await foto(page, 'EV-HU03-06_CP-282_campana-avisos');
check('CP-282', 'La campana muestra 3 avisos sin leer (80 %, acción bloqueada y 100 % de almacenamiento) con su texto', '«Notificaciones: 3 sin leer» · «usa el 80 %», «Se bloqueó una acción por falta de almacenamiento» y «alcanzó su límite de almacenamiento»', `${etiqueta1} · ${items.slice(0, 260)}`, etiqueta1 === 'Notificaciones: 3 sin leer' && /80 %/.test(items) && /Se bloqueó una acción por falta de almacenamiento/.test(items) && /alcanzó su límite de almacenamiento/.test(items), evCampana);
const alcanzo = (items.match(/alcanzó su límite de almacenamiento Van ([\d,.]+ MB) de ([\d,.]+ MB)/) ?? []).slice(1);
check('CP-282', 'El aviso «alcanzó su límite» solo se emite cuando el uso llega al 100 %', 'Uso del aviso = 100 MB de 100 MB', `«alcanzó su límite de almacenamiento» con ${alcanzo.join(' de ')} (se emitió al rechazar un archivo de 30 MB)`, alcanzo.length === 2 && alcanzo[0] === alcanzo[1], evCampana);
await menu.getByText('Marcar todas como leídas').click();
await page.waitForTimeout(600);
const evLeidas = await foto(page, 'EV-HU03-07_CP-282_campana-leidas');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
const etiqueta2 = await page.getByRole('button', { name: /^Notificaciones/ }).getAttribute('aria-label');
check('CP-282', '«Marcar todas como leídas» deja el contador en cero', '«Notificaciones»', etiqueta2, etiqueta2 === 'Notificaciones', evLeidas);
await page.keyboard.press('Escape');

// ── CP-283 · Mensaje de bloqueo al subir material (admin C con 100 MB de 100 MB)
await page.goto(`${web('qa-hu03-c')}/admin/capacitaciones/${id(201)}/materiales`);
await page.locator('input[type=file]').first().waitFor({ state: 'attached', timeout: 15000 });
await page.locator('input[type=file]').first().setInputFiles({ name: 'anexo-qa.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(1_000_000, 37) });
let intentos = 0;
page.on('request', r => { if (r.method() === 'POST' && /\/materiales$/.test(new URL(r.url()).pathname)) intentos++; });
const t0 = Date.now();
await page.getByRole('button', { name: 'Iniciar subida' }).click();
await page.waitForTimeout(5000);
const a5s = await textoDe(page.getByText(/Esperando conexión|no cabe en el almacenamiento/).first());
const evMat5 = await foto(page, 'EV-HU03-08_CP-283_bloqueo-material-5s');
check('CP-283', 'Al subir un PDF de 1 MB sin espacio, el mensaje del límite aparece de inmediato', '«El archivo no cabe en el almacenamiento…» en ≤ 5 s', `a los 5 s: «${a5s}» · ${intentos} intento(s) de iniciar (409 LIMITE_ALCANZADO)`, /no cabe en el almacenamiento/.test(a5s), evMat5);
await page.getByText(/no cabe en el almacenamiento/).first().waitFor({ timeout: 180000 }).catch(() => {});
const segundos = Math.round((Date.now() - t0) / 1000);
const msjMaterial = await textoDe(page.getByText(/no cabe en el almacenamiento/).first());
const evMat = await foto(page, 'EV-HU03-08_CP-283_bloqueo-material-final');
check('CP-283', 'Tiempo y texto final del bloqueo de material', 'Mensaje del límite sin reintentos ni «pulsa Reanudar»', `a los ${segundos} s, tras ${intentos} intentos: «${msjMaterial}»`, /no cabe en el almacenamiento/.test(msjMaterial) && intentos <= 1 && !/Reanudar/.test(msjMaterial), evMat);
await ctx.close();

// ── CP-283 · Mensajes de bloqueo al crear usuario y al cargar Excel (admin E con 7 de 7)
({ ctx, page } = await sesion(browser, 'hu03.admin.e', 'qa-hu03-e'));
await page.goto(`${web('qa-hu03-e')}/admin/usuarios`);
await page.getByRole('button', { name: 'Nuevo usuario' }).click();
const d = page.getByRole('dialog');
await d.getByLabel('Nombres').fill('Usuario');
await d.getByLabel('Apellidos').fill('Bloqueado QA');
await d.getByLabel('Nombre de usuario').fill('hu03.bloqueado.e');
await d.getByLabel('DNI', { exact: true }).fill('70399999');
await d.getByLabel('Sede', { exact: true }).selectOption({ label: 'Sede Lima' });
await d.getByLabel('Área', { exact: true }).selectOption({ label: 'Operaciones' });
await d.getByLabel('Puesto de trabajo', { exact: true }).selectOption({ label: 'Operario' });
await d.getByRole('button', { name: 'Crear usuario' }).click();
await page.waitForTimeout(1500);
const msjAlta = await textoDe(d.getByText(/alcanzó el límite/).first());
const evAlta = await foto(page, 'EV-HU03-09_CP-283_bloqueo-nuevo-usuario');
check('CP-283', 'Crear usuario con 7 de 7 muestra el mensaje del límite en el formulario', '«Tu empresa alcanzó el límite de 7 usuarios activos del plan Estándar…»', msjAlta || (await textoDe(d)).slice(0, 200), /alcanzó el límite de 7 usuarios/.test(msjAlta), evAlta);
await page.keyboard.press('Escape');
await page.getByRole('button', { name: /Descartar|Salir|Sí/ }).click({ timeout: 2000 }).catch(() => {});
await page.getByRole('button', { name: 'Cargar Excel' }).click();
const libro = new ExcelJS.Workbook();
const hoja = libro.addWorksheet('Usuarios');
hoja.addRow(['Nombres', 'Apellidos', 'Tipo de documento', 'Número de documento', 'Rol', 'Sede', 'Área', 'Puesto']);
hoja.addRow(['Excel', 'QA HU03', 'DNI', '70388888', 'Trabajador', 'Sede Lima', 'Operaciones', 'Operario']);
await page.getByRole('dialog').locator('input[type=file]').setInputFiles({ name: 'carga-qa.xlsx', mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', buffer: Buffer.from(await libro.xlsx.writeBuffer()) });
await page.getByRole('button', { name: 'Procesar archivo' }).click();
await page.waitForTimeout(2000);
const msjCarga = await textoDe(page.getByRole('dialog').getByText(/límite|solo admite/).first());
const evCarga = await foto(page, 'EV-HU03-10_CP-283_bloqueo-carga-excel');
check('CP-283', 'Cargar un Excel con el límite lleno muestra el mensaje del límite', 'Mensaje del límite de usuarios', msjCarga || (await textoDe(page.getByRole('dialog'))).slice(0, 200), /límite|solo admite/.test(msjCarga), evCarga);
const activosE = sql(`SELECT count(*) FROM usuarios WHERE empresa_id='${id(5)}' AND activo`);
check('CP-283', 'Ningún intento desde la pantalla crea usuarios por encima del límite', 'Empresa E sigue con 7 activos', `activos=${activosE}`, activosE === '7');
await ctx.close();

await browser.close();
writeFileSync(`${salida}/hu03-navegador.json`, JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
console.log(`\n${resultados.length} verificaciones · ${resultados.filter(r => r.resultado === 'Fallido').length} fallidas · ${resultados.filter(r => r.resultado === 'Observación').length} observaciones`);
