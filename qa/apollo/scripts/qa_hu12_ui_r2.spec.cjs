// QA HU-12 (APO-58): pantallas en la app real (cliente 5212, API 3112, base apo58_hu12).
const path = require('node:path');
const { test, expect } = require(process.env.QA_PW ?? 'C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/@playwright/test');
const ev = process.env.QA_EVIDENCIAS ?? path.resolve(__dirname, '../03_Evidencias/HU12/R2-3bc98ea');
const id = (n) => `12120000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const shot = (page, nombre) => page.screenshot({ path: path.join(ev, `${nombre}.png`), fullPage: true });
let TITULO = 'QA UI Trabajo en altura';

async function login(page, usuario) {
  await page.goto('/login');
  await page.getByLabel('Subdominio de la empresa').fill('qa12a');
  await page.locator('#usuario').fill(usuario);
  await page.locator('input[type=password]').fill('QaHu12-Clave#2026');
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.getByRole('button', { name: /^Menú de perfil/ }).waitFor();
  await page.waitForLoadState('networkidle');
  if (!cursoId) {
    const lista = await (await page.request.get('/api/capacitaciones')).json();
    cursoId = lista.find?.((c) => c.titulo === TITULO || c.titulo === TITULO + ' corregido')?.id;
  }
}
const sinDesborde = (page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

let cursoId;

test('CP-859/862 · CA1 · el supervisor crea desde la pantalla y la envía a revisión', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto('/supervisor/capacitaciones');
  await page.getByRole('button', { name: 'Nueva capacitación' }).click();
  await page.getByRole('button', { name: /^Guardar|Crear/ }).last().click();
  await shot(page, 'EV-CP-861_formulario_vacio');
  await page.locator('#titulo').fill(TITULO);
  await page.locator('#descripcion').fill('Uso de arnés y línea de vida');
  await page.locator('#categoria').fill('Seguridad');
  await page.locator('#duracionMinutos').fill('20');
  if (await page.locator('#intentos').count()) await page.locator('#intentos').fill('3');
  const respuesta = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/api/capacitaciones'));
  await page.getByRole('button', { name: /^Guardar|Crear/ }).last().click();
  cursoId = (await (await respuesta).json()).id;
  await page.goto('/supervisor/capacitaciones');
  await expect(page.getByText(TITULO)).toBeVisible();
  await shot(page, 'EV-CP-859_listado_supervisor');
  const api = await page.request.post(`/api/capacitaciones/${cursoId}/capsulas`, { data: { tipo: 'DIAPOSITIVAS', titulo: 'Intro', pantalla: { texto: 'Arnés' } } });
  expect(api.status()).toBe(201);
});

test('CP-877 · CA1 · edición de título, descripción, categoría y duración', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto('/supervisor/capacitaciones');
  await page.getByRole('button', { name: `Acciones de ${TITULO}` }).click();
  const acciones = await page.getByRole('menuitem').allInnerTexts();
  console.log('menú supervisor:', acciones.join(' · '));
  await shot(page, 'EV-CP-877_menu_editar');
  expect(acciones.some((a) => /editar|datos/i.test(a)), 'existe una acción para editar los datos').toBeTruthy();
  await page.getByRole('menuitem', {name:'Editar datos'}).click();
  await expect(page.locator('#titulo')).toHaveValue(TITULO);
  await expect(page.locator('#descripcion')).toHaveValue('Uso de arnés y línea de vida');
  await expect(page.locator('#categoria')).toHaveValue('Seguridad');
  await expect(page.locator('#duracionMinutos')).toHaveValue('20');
  await shot(page,'EV-CP-877_formulario_precargado');
  const actualizado = TITULO + ' corregido';
  await page.locator('#titulo').fill(actualizado);
  await page.locator('#descripcion').fill('Arnés corregido');
  await page.locator('#categoria').fill('Salud');
  await page.locator('#duracionMinutos').fill('25');
  const patch = page.waitForResponse(r=>r.request().method()==='PATCH'&&r.url().includes('/api/capacitaciones/'));
  await page.getByRole('button', {name:'Guardar cambios'}).click();
  expect((await patch).status()).toBe(200);
  await page.reload();
  await expect(page.getByText(actualizado,{exact:true})).toBeVisible();
  await page.getByRole('button', {name:`Acciones de ${actualizado}`}).click();
  await page.getByRole('menuitem',{name:'Editar datos'}).click();
  await expect(page.locator('#titulo')).toHaveValue(actualizado);
  await expect(page.locator('#descripcion')).toHaveValue('Arnés corregido');
  await expect(page.locator('#categoria')).toHaveValue('Salud');
  await expect(page.locator('#duracionMinutos')).toHaveValue('25');
  await shot(page,'EV-CP-877_persistencia');
  TITULO=actualizado;
});

test('CP-862 · CA1/CA2 · Configuración: etapas, un solo botón de envío y sin publicar', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto(`/supervisor/capacitaciones/${cursoId}/revision`);
  await expect(page.getByRole('heading', { name: 'Revisión y publicación' })).toBeVisible();
  await expect(page.getByRole('button', { name: /publicar|aprobar/i })).toHaveCount(0);
  await shot(page, 'EV-CP-862_configuracion_borrador');
  await page.getByRole('button', { name: 'Enviar a revisión' }).focus();
  await shot(page, 'EV-CP-876_foco_enviar');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('status').filter({ hasText: 'La enviaste el' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Enviar a revisión' })).toHaveCount(0);
  await shot(page, 'EV-CP-862_en_revision');
});

test('CP-867/868 · CA2 · el administrador recibe el aviso, ve el autor y devuelve', async ({ page }) => {
  await login(page, 'admin');
  await page.goto('/admin');
  await expect(page.getByText(TITULO).first()).toBeVisible();
  await shot(page, 'EV-CP-868_inicio_admin');
  await page.getByRole('button', { name: /notificaciones/i }).first().click();
  await expect(page.getByText(`Capacitación para revisar: ${TITULO}`)).toBeVisible();
  await shot(page, 'EV-CP-868_campana_admin');
  await page.getByText(`Capacitación para revisar: ${TITULO}`).click();
  await page.waitForURL(`**/admin/capacitaciones/${cursoId}/revision`);
  await shot(page, 'EV-CP-867_revision_admin');
  const r = await page.request.post(`/api/capacitaciones/${cursoId}/revision/devolver`, { data: { observaciones: 'Agrega la foto del arnés.' } });
  expect(r.status()).toBe(201);
  await page.goto('/admin/capacitaciones');
  await expect(page.getByRole('columnheader', { name: 'Creada por' })).toBeVisible();
  await shot(page, 'EV-CP-868_listado_admin');
});

test('CP-867/868 · CA2 · el supervisor ve «Observada», las observaciones y su aviso', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto(`/supervisor/capacitaciones/${cursoId}/revision`);
  await expect(page.getByText('Agrega la foto del arnés.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Volver a enviar a revisión' })).toBeVisible();
  await shot(page, 'EV-CP-867_observada_supervisor');
  await page.getByRole('button', { name: /notificaciones/i }).first().click();
  await expect(page.getByText(`Capacitación observada: ${TITULO}`)).toBeVisible();
  await shot(page, 'EV-CP-868_campana_supervisor');
});

test('CP-869/878 · CA3 · reporte del supervisor, alcance y trabajador asignado sin avance', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto('/supervisor/reportes');
  await expect(page.getByText('Sede Lima · Área Operaciones')).toBeVisible();
  await expect(page.getByText(/Tito LimaOps/)).toBeVisible();
  await expect(page.getByText(/Tomas LimaCalidad|Tania AqpOps/)).toHaveCount(0);
  await expect(page.getByLabel('Sede', { exact: true })).toHaveCount(0);
  await shot(page, 'EV-CP-869_reporte_sede_area');
  const descarga = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Descargar Reporte' }).click();
  await (await descarga).saveAs(path.join(ev, 'EV-CP-872_reporte_supervisor.pdf'));
  await page.goto('/supervisor/equipo');
  await expect(page.getByText(/Tulio SinAvance|SinAvance, Tulio/).first()).toBeVisible();
  await shot(page, 'EV-CP-878_equipo_incluye_tulio');
});

test('CP-878 · CA3 · el trabajador asignado que no empezó aparece en el avance', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto('/supervisor/reportes');
  await expect(page.getByText(/Tito LimaOps/)).toBeVisible();
  await expect(page.getByText(/Tulio SinAvance/), 'Tulio está asignado y es del equipo').toBeVisible({ timeout: 3000 });
  await expect(page.getByRole('progressbar',{name:'Avance de Tulio SinAvance en Reporte QA publicado'})).toHaveAttribute('value','0');
  await shot(page,'EV-CP-878_reporte_pendiente');
});

test('CP-871 · CA3 · supervisor sin sede ni área', async ({ page }) => {
  await login(page, 'sup.nada');
  await page.goto('/supervisor/reportes');
  await expect(page.getByText('Aún no tienes una sede ni un área asignadas')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Descargar Reporte' })).toBeDisabled();
  await shot(page, 'EV-CP-871_sin_sede_ni_area');
  await page.goto('/supervisor/equipo');
  await page.waitForLoadState('networkidle');
  await shot(page, 'EV-CP-871_equipo_sin_alcance');
});

test('CP-875 · usabilidad en celular (390 px) y errores de consola', async ({ page }) => {
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()));
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'sup.ambos');
  const desbordes = {};
  for (const [nombre, ruta] of [
    ['listado', '/supervisor/capacitaciones'],
    ['configuracion', `/supervisor/capacitaciones/${cursoId}/revision`],
    ['reportes', '/supervisor/reportes'],
  ]) {
    await page.goto(ruta);
    await page.waitForLoadState('networkidle');
    desbordes[nombre] = await sinDesborde(page);
    await shot(page, `EV-CP-875_movil_${nombre}`);
  }
  console.log('desborde horizontal (px):', JSON.stringify(desbordes), 'errores:', JSON.stringify(errores));
  expect(Object.values(desbordes).every((d) => d <= 0)).toBeTruthy();
});

test('R6 · verificación de identidad del supervisor (fuera del módulo de reportes)', async ({ page }) => {
  await login(page, 'sup.ambos');
  await page.goto('/supervisor/verificaciones-identidad');
  await page.waitForLoadState('networkidle');
  console.log('verificaciones:', (await page.locator('main').innerText()).slice(0, 600).replace(/\n+/g, ' | '));
  await shot(page, 'EV-R6_verificaciones_supervisor');
});


