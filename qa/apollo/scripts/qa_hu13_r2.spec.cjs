// QA HU-13 (APO-63) · ronda 2: re-testing de DEF-27, regresión de perfil y cambio de contraseña, permisos y usabilidad.
// Requiere: fixture preparar_hu13_r2_fixture.sql recién cargado, API :3121 y build del cliente en :4174.
// Variables: PW_TEST (ruta a @playwright/test), HU13_SALIDA (carpeta de evidencias).
const { test, expect } = require(process.env.PW_TEST);
const { readFileSync } = require('node:fs');
const { execFileSync } = require('node:child_process');

const PASS = /^QA_UI_PASSWORD=(.*)$/m.exec(readFileSync('.env.qa.ui', 'utf8'))[1].trim().replace(/^"|"$/g, '');
const NUEVA = `${PASS}-Qa2!`;
const API = 'http://127.0.0.1:3121/api';
const WEB = 'http://qa-hu13-a.localhost:4174';
const SALIDA = process.env.HU13_SALIDA;
const id = (n) => `13130000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
const doc = (n) => sql(`SELECT tipo_documento || ' ' || numero_documento FROM usuarios WHERE id='${id(n)}'`);

async function entrarApi(usuario, password = PASS, subdominio = 'qa-hu13-a') {
  const r = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario, password, subdominio }) });
  return { status: r.status, cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
}
async function api(cookie, method, ruta, body) {
  const r = await fetch(`${API}${ruta}`, { method, headers: { 'Content-Type': 'application/json', ...(cookie && { Cookie: cookie }) }, body: body && JSON.stringify(body) });
  const texto = await r.text();
  let json; try { json = JSON.parse(texto); } catch { json = texto; }
  return { status: r.status, body: json };
}
async function foto(page, nombre) {
  await page.waitForTimeout(900);
  const ruta = `${SALIDA}/${nombre}.png`;
  await page.screenshot({ path: ruta });
  await test.info().attach(nombre, { path: ruta, contentType: 'image/png' });
}
async function entrar(browser, usuario, opciones = {}) {
  const ctx = await browser.newContext({ locale: 'es-PE', timezoneId: 'America/Lima', viewport: { width: 1440, height: 900 }, ...opciones });
  const page = await ctx.newPage();
  await page.goto(`${WEB}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  return { ctx, page };
}
async function abrirAccion(page, nombre, accion) {
  await page.goto(`${WEB}/admin/usuarios`);
  await page.locator('#buscar-usuarios').fill(nombre);
  await page.locator('#buscar-usuarios').press('Enter');
  await page.getByRole('button', { name: `Acciones para ${nombre} QA HU13` }).click();
  await page.getByRole('menuitem', { name: accion }).click();
  return page.getByRole('dialog');
}
const perfil = async (page) => {
  await page.goto(`${WEB}/perfil`);
  await expect(page.getByLabel('Documento de identidad')).toBeVisible();
};

test('CP-291 · el trabajador ve DNI, sede y puesto en solo lectura y no puede cambiarlos', async ({ browser }) => {
  const { page } = await entrar(browser, 'hu13.trab');
  await perfil(page);
  await expect(page.getByLabel('Documento de identidad')).toHaveValue('DNI 70000003');
  for (const campo of ['Documento de identidad', 'Sede', 'Cargo / Área funcional']) await expect(page.getByLabel(campo)).not.toBeEditable();
  await foto(page, 'cp291-perfil-solo-lectura');
  const t = await entrarApi('hu13.trab');
  const r = await api(t.cookie, 'PATCH', '/perfil', { dni: '79999999', numeroDocumento: '79999999' });
  test.info().annotations.push({ type: 'respuesta', description: `PATCH /perfil con dni → ${r.status}` });
  expect(doc(103)).toBe('DNI 70000003');
});

test('CP-293 · DEF-27: el administrador cambia DNI, sede y puesto y el perfil del titular los muestra', async ({ browser }) => {
  const admin = await entrar(browser, 'hu13.admin.a');
  let dlg = await abrirAccion(admin.page, 'Rosa', 'Cambiar puesto');
  await dlg.getByLabel('Sede').selectOption({ label: 'Sede Callao QA' });
  await dlg.getByLabel('Área').selectOption({ label: 'Operaciones' });
  await dlg.getByLabel('Puesto').selectOption({ label: 'Electricista QA' });
  await dlg.getByRole('button', { name: 'Guardar cambio' }).click();
  await expect(dlg).toBeHidden();
  dlg = await abrirAccion(admin.page, 'Rosa', 'Editar datos');
  await expect(dlg.getByLabel('DNI')).toHaveValue('70000003');
  await dlg.getByLabel('DNI').fill('71234567');
  await foto(admin.page, 'cp293-editar-dni');
  await dlg.getByRole('button', { name: 'Guardar cambios' }).click();
  const confirmar = admin.page.getByRole('alertdialog');
  await expect(confirmar).toContainText('DNI 70000003');
  await expect(confirmar).toContainText('71234567');
  await foto(admin.page, 'cp293-confirmacion');
  await confirmar.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(admin.page.getByRole('alertdialog')).toHaveCount(0);
  await expect(admin.page.getByRole('dialog')).toHaveCount(0);
  expect(doc(103)).toBe('DNI 71234567');
  await foto(admin.page, 'cp293-listado-actualizado');
  const trab = await entrar(browser, 'hu13.trab');
  await perfil(trab.page);
  await expect(trab.page.getByLabel('Documento de identidad')).toHaveValue('DNI 71234567');
  await expect(trab.page.getByLabel('Sede')).toHaveValue('Sede Callao QA');
  await expect(trab.page.getByLabel('Cargo / Área funcional')).toHaveValue(/Electricista QA/);
  await foto(trab.page, 'cp293-perfil-actualizado');
});

test('CP-358 · el modal rechaza un DNI de 7 dígitos y un DNI repetido sin cambiar el dato', async ({ browser }) => {
  const { page } = await entrar(browser, 'hu13.admin.a');
  const dlg = await abrirAccion(page, 'Carla', 'Editar datos');
  await dlg.getByLabel('DNI').fill('1234567');
  await dlg.getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(dlg).toContainText('El DNI debe tener 8 dígitos numéricos');
  await foto(page, 'cp358-dni-invalido');
  await dlg.getByLabel('DNI').fill('70000004');
  await dlg.getByRole('button', { name: 'Guardar cambios' }).click();
  await page.getByRole('alertdialog').getByRole('button', { name: 'Guardar cambios' }).click();
  await expect(page.getByRole('dialog')).toContainText(/ya está registrado/i);
  await foto(page, 'cp358-dni-repetido');
  expect(doc(105)).toBe('DNI 70000005');
});

test('CP-359 · solo el administrador de la propia empresa edita el DNI', async () => {
  const cuerpo = { dni: '72222222', numeroDocumentoAnterior: '70000004' };
  const ruta = `/usuarios/${id(104)}/datos`;
  const casos = [['sin sesión', '', 401], ['trabajador', (await entrarApi('hu13.trab')).cookie, 403], ['el propio titular', (await entrarApi('hu13.otro')).cookie, 403],
    ['supervisor', (await entrarApi('hu13.sup.a')).cookie, 403], ['administrador de otra empresa', (await entrarApi('hu13.admin.b', PASS, 'qa-hu13-b')).cookie, 404]];
  for (const [quien, cookie, esperado] of casos) {
    const r = await api(cookie, 'PATCH', ruta, cuerpo);
    test.info().annotations.push({ type: 'respuesta', description: `${quien} → ${r.status}` });
    expect.soft(r.status, quien).toBe(esperado);
  }
  const a = await entrarApi('hu13.admin.a');
  const propio = await api(a.cookie, 'PATCH', `/usuarios/${id(101)}/datos`, { dni: '72222223', numeroDocumentoAnterior: '70000001' });
  test.info().annotations.push({ type: 'respuesta', description: `administrador sobre sí mismo → ${propio.status}` });
  expect.soft(propio.status).toBe(400);
  expect(doc(104)).toBe('DNI 70000004');
});

test('CP-360 · la API valida formato, duplicado y edición sobre un documento desactualizado', async () => {
  const a = await entrarApi('hu13.admin.a');
  const ruta = `/usuarios/${id(104)}/datos`;
  for (const [nombre, cuerpo, esperado] of [
    ['7 dígitos', { dni: '1234567', numeroDocumentoAnterior: '70000004' }, 400],
    ['con letras', { dni: '1234567A', numeroDocumentoAnterior: '70000004' }, 400],
    ['9 dígitos', { dni: '123456789', numeroDocumentoAnterior: '70000004' }, 400],
    ['repetido', { dni: '70000005', numeroDocumentoAnterior: '70000004' }, 409],
    ['documento anterior desactualizado', { dni: '73333333', numeroDocumentoAnterior: '00000000' }, 409],
  ]) {
    const r = await api(a.cookie, 'PATCH', ruta, cuerpo);
    test.info().annotations.push({ type: 'respuesta', description: `${nombre} → ${r.status} ${JSON.stringify(r.body.message)}` });
    expect.soft(r.status, nombre).toBe(esperado);
  }
  expect(doc(104)).toBe('DNI 70000004');
});

test('CP-290 · API del perfil: consulta la cuenta y conserva el cambio de contraseña', async () => {
  const s = await entrarApi('hu13.otro');
  const p = await api(s.cookie, 'GET', '/perfil');
  expect(p.status).toBe(200);
  expect(p.body.usuario).toBe('hu13.otro');
  const r = await api(s.cookie, 'PATCH', '/perfil/seguridad/password', { passwordActual: PASS, passwordNueva: NUEVA, passwordConfirmacion: NUEVA });
  expect(r.status).toBe(200);
  expect((await entrarApi('hu13.otro')).status).toBe(401);
  expect((await entrarApi('hu13.otro', NUEVA)).status).toBe(200);
});

async function seguridad(browser, usuario, actual, nueva, confirmacion) {
  const s = await entrar(browser, usuario);
  await s.page.goto(`${WEB}/perfil#seguridad`);
  await s.page.locator('#perfil-clave-actual').fill(actual);
  await s.page.locator('#perfil-clave-nueva').fill(nueva);
  await s.page.locator('#perfil-clave-confirmacion').fill(confirmacion);
  await s.page.getByRole('button', { name: 'Actualizar contraseña' }).click();
  return s.page;
}

test('CP-294 · rechaza la contraseña actual incorrecta y conserva la vigente', async ({ browser }) => {
  const page = await seguridad(browser, 'hu13.clave', 'Otra-Clave-999!', NUEVA, NUEVA);
  await expect(page.getByRole('alert').first()).toBeVisible();
  await foto(page, 'cp294-clave-incorrecta');
  expect((await entrarApi('hu13.clave')).status).toBe(200);
});

test('CP-295 · rechaza una confirmación distinta y conserva la vigente', async ({ browser }) => {
  const page = await seguridad(browser, 'hu13.clave', PASS, NUEVA, `${NUEVA}x`);
  await expect(page.getByText('Las contraseñas nuevas no coinciden.')).toBeVisible();
  await foto(page, 'cp295-confirmacion-distinta');
  expect((await entrarApi('hu13.clave')).status).toBe(200);
});

test('CP-296 · la confirmación vacía impide el cambio', async ({ browser }) => {
  const page = await seguridad(browser, 'hu13.clave', PASS, NUEVA, '');
  expect(await page.locator('#perfil-clave-confirmacion').evaluate((e) => e.validity.valueMissing)).toBe(true);
  await foto(page, 'cp296-confirmacion-vacia');
  expect((await entrarApi('hu13.clave')).status).toBe(200);
});

test('CP-292 · CA1: el perfil confirma el cambio y solo acepta la contraseña nueva', async ({ browser }) => {
  const page = await seguridad(browser, 'hu13.clave', PASS, NUEVA, NUEVA);
  await expect(page.getByText('Contraseña actualizada.')).toBeVisible();
  await foto(page, 'cp292-confirmacion');
  expect((await entrarApi('hu13.clave')).status).toBe(401);
  expect((await entrarApi('hu13.clave', NUEVA)).status).toBe(200);
});

for (const [ancho, alto] of [[375, 812], [768, 1024], [1440, 900]]) {
  test(`CP-361 · usabilidad del modal «Editar datos» a ${ancho} px`, async ({ browser }) => {
    const { page } = await entrar(browser, 'hu13.admin.a', { viewport: { width: ancho, height: alto } });
    const dlg = await abrirAccion(page, 'Luis', 'Editar datos');
    await page.waitForTimeout(500);
    await foto(page, `cp361-modal-${ancho}`);
    const medidas = await dlg.locator('input, button').evaluateAll((els) => els.filter((e) => e.offsetParent).map((e) => ({ n: e.getAttribute('aria-label') || e.textContent.trim() || e.id.split('-').pop(), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })));
    test.info().annotations.push({ type: 'medidas', description: medidas.map((m) => `${m.n} ${m.w}×${m.h}`).join(' · ') });
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    if (ancho < 1440) expect.soft(medidas.filter((m) => m.h < 44 || m.w < 44), 'controles por debajo de 44 px').toEqual([]);
    await page.keyboard.press('Escape');
    await expect(dlg).toBeHidden();
  });
}

test('CP-045 (HU-08) · se puede crear un usuario con carné de extranjería', async () => {
  const a = await entrarApi('hu13.admin.a');
  const r = await api(a.cookie, 'POST', '/usuarios', { nombres: 'Extranjero', apellidos: 'QA HU13', usuario: 'hu13.ce', tipoDocumento: 'CE', numeroDocumento: 'C12345678', rol: 'TRABAJADOR', sedeId: id(31), areaId: id(11), puestoId: id(21) });
  test.info().annotations.push({ type: 'respuesta', description: `POST /usuarios con CE → ${r.status} ${JSON.stringify(r.body.message ?? '')}` });
  expect(r.status).toBe(201);
});
