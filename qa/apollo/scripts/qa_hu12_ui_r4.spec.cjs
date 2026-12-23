// QA HU-12 (APO-58): pantallas en la app real (cliente 5212, API 3112, base apo58_hu12).
const path = require('node:path');
const { test, expect } = require(process.env.QA_PW ?? 'C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/_local/hu12-r2/pw/node_modules/@playwright/test');
const ev = 'C:/Proyectos/APOLO/Apollo-SAAS/qa/apollo/03_Evidencias/HU12/R4-b5fa7fe';
const id = (n) => `12120000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const shot = (page, nombre) => page.screenshot({ path: path.join(ev, `${nombre}.png`), fullPage: !nombre.startsWith('EV-CP-877') });
let TITULO = 'QA UI Izaje de cargas';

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
    cursoId = lista.find?.((c) => c.titulo === TITULO)?.id;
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

test('CP-878/869/872 · reporte con asignado pendiente, alcance y PDF',async({page})=>{await login(page,'sup.ambos');await page.goto('/supervisor/reportes');await expect(page.getByText('Sede Lima · Área Operaciones')).toBeVisible();await expect(page.getByRole('progressbar',{name:'Avance de Tito LimaOps en Reporte QA publicado'})).toBeVisible();await expect(page.getByText(/Tulio SinAvance/)).toBeVisible();await expect(page.getByRole('progressbar',{name:'Avance de Tulio SinAvance en Reporte QA publicado'})).toHaveAttribute('value','0');await expect(page.getByText(/Tomas LimaCalidad|Tania AqpOps/)).toHaveCount(0);await shot(page,'EV-CP-878_reporte_pendiente');const dl=page.waitForEvent('download',{timeout:15000});await page.getByRole('button',{name:'Descargar Reporte'}).click();await (await dl).saveAs(path.join(ev,'EV-CP-872_reporte_supervisor.pdf'));await page.goto('/supervisor/equipo');await expect(page.getByText(/Tulio SinAvance|SinAvance, Tulio/).first()).toBeVisible();await shot(page,'EV-CP-878_equipo');});
test('CP-871 · sin alcance no permite descargar',async({page})=>{await login(page,'sup.nada');await page.goto('/supervisor/reportes');await expect(page.getByText('Aún no tienes una sede ni un área asignadas')).toBeVisible();await expect(page.getByRole('button',{name:'Descargar Reporte'})).toBeDisabled();await shot(page,'EV-CP-871_sin_sede_ni_area');await page.goto('/supervisor/equipo');await page.waitForLoadState('networkidle');await expect(page.getByText(/una sede o un área asignada/)).toBeVisible();await shot(page,'EV-CP-871_equipo_sin_alcance');});

async function prepararCurso(page, titulo, n) {
  const post = (u, data) => page.request.post('/api' + u, { data });
  const c = await (await post('/capacitaciones', { titulo, descripcion: 'QA', categoria: 'Seguridad', duracionMinutos: 15, intentos: 3 })).json();
  const b = '/capacitaciones/' + c.id;
  expect((await post(b + '/capsulas', { tipo: 'DIAPOSITIVAS', titulo: 'Intro', pantalla: { texto: 'Hola' } })).status()).toBe(201);
  for (let i = 0; i < n; i++) {
    const { version } = await (await page.request.get('/api' + b + '/preguntas')).json();
    expect((await post(b + '/preguntas', { tipo: 'VERDADERO_FALSO', enunciado: `¿Pregunta ${i}?`, esVerdadera: true, explicacion: 'Sí.', version })).status()).toBe(201);
  }
  return c.id;
}
let conBanco;
test('CP-862 · DEF-186 · el supervisor envía a revisión un curso con 2 preguntas en el banco', async ({ page }) => {
  await login(page, 'sup.ambos');
  conBanco = await prepararCurso(page, 'QA UI evaluación con banco', 2);
  await page.goto(`/supervisor/capacitaciones/${conBanco}/revision`);
  await expect(page.getByRole('button', { name: 'Enviar a revisión' })).toBeEnabled();
  await expect(page.getByText(/Configura la cantidad de preguntas/)).toHaveCount(0);
  await shot(page, 'EV-CP-862_banco_borrador');
  await page.getByRole('button', { name: 'Enviar a revisión' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'La enviaste el' })).toBeVisible();
  await shot(page, 'EV-CP-862_banco_en_revision');
});
test('CP-875 · celular 390 px sin desborde ni errores', async ({ page }) => {
  let conBanco;
  const errores = [];
  page.on('pageerror', (e) => errores.push(e.message));
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, 'sup.ambos');
  conBanco = (await (await page.request.get('/api/capacitaciones')).json()).find((c) => c.titulo === 'QA UI evaluación con banco').id;
  for (const [nombre, ruta, titulo] of [
    ['listado', '/supervisor/capacitaciones', 'Capacitaciones'],
    ['configuracion', `/supervisor/capacitaciones/${conBanco}/revision`, 'Revisión y publicación'],
    ['reportes', '/supervisor/reportes', 'Reportes de formación'],
  ]) {
    await page.goto(ruta);
    await page.getByRole('heading', { name: titulo, exact: true }).first().waitFor();
    await page.waitForLoadState('networkidle');
    expect(await sinDesborde(page), nombre).toBeLessThanOrEqual(0);
    await shot(page, `EV-CP-875_movil_${nombre}`);
  }
  expect(errores).toEqual([]);
});
test('CP-944 · el administrador configura la evaluación en revisión y publica sin devolver', async ({ page }) => {
  await login(page, 'admin');
  await page.goto(`/admin/capacitaciones/${conBanco}/revision`);
  await expect(page.getByText(/Configura la cantidad de preguntas por intento/)).toBeVisible();
  await shot(page, 'EV-CP-944_admin_pendiente');
  await page.getByRole('link', { name: 'Configurar evaluación' }).first().click();
  await page.waitForURL('**/admin/evaluacion**');
  const form = page.locator('form').filter({ has: page.locator(`#preguntas-ayuda-${conBanco}`) });
  await form.locator('input[name=preguntas]').fill('1');
  await form.getByRole('button', { name: 'Guardar evaluación' }).click();
  await expect(form.getByRole('status')).toHaveText('Evaluación guardada.');
  await form.screenshot({ path: path.join(ev, 'EV-CP-944_formulario.png') });
  expect((await page.request.put(`/api/capacitaciones/${conBanco}/revision/trabajadores/${id(111)}`)).status()).toBe(200);
  await page.goto(`/admin/capacitaciones/${conBanco}/revision`);
  await expect(page.getByText(/Configura la cantidad de preguntas por intento/)).toHaveCount(0);
  const publicar = page.getByRole('button', { name: 'Aprobar y publicar' });
  await expect(publicar).toBeEnabled();
  await shot(page, 'EV-CP-944_listo_para_publicar');
  const resp = page.waitForResponse((r) => r.url().endsWith('/revision/publicar'));
  await publicar.click();
  const confirma = page.getByRole('dialog').getByRole('button', { name: /publicar/i });
  await confirma.click({ timeout: 3000 }).catch(() => {});
  expect((await resp).status()).toBe(201);
  await page.waitForLoadState('networkidle');
  await shot(page, 'EV-CP-944_publicada');
  await page.goto('/admin/evaluacion');
  await expect(form.locator('input[name=preguntas]')).not.toBeEditable();
  await expect(form.getByRole('button', { name: 'Guardar evaluación' })).toHaveCount(0);
});
test('CP-1003 · pesos de la nota en revisión: administrador edita, supervisor solo lee', async ({ page, browser }) => {
  await login(page, 'sup.ambos');
  const curso = await prepararCurso(page, 'QA UI pesos en revisión', 2);
  expect((await page.request.post(`/api/capacitaciones/${curso}/revision/enviar`)).status()).toBe(201);
  await page.goto(`/supervisor/capacitaciones/${curso}/nota`);
  await expect(page.getByText(/los pesos se muestran en\s+modo lectura/)).toBeVisible();
  await expect(page.locator('input[id^=peso-]').first()).not.toBeEditable();
  await shot(page, 'EV-CP-1003_pesos_supervisor');
  const otra = await browser.newContext({ baseURL: 'http://127.0.0.1:5213', viewport: { width: 1366, height: 860 } });
  const a = await otra.newPage();
  await login(a, 'admin');
  await a.goto(`/admin/capacitaciones/${curso}/nota`);
  await expect(a.locator('input[id^=peso-]').first()).toBeEditable();
  await shot(a, 'EV-CP-1003_pesos_admin');
  for (const [n, r] of [['evaluacion', '/admin/evaluacion'], ['pesos', `/admin/capacitaciones/${curso}/nota`]]) {
    await a.setViewportSize({ width: 390, height: 844 });
    await a.goto(r);
    await a.locator(n === 'pesos' ? 'input[id^=peso-]' : 'input[name=preguntas]').first().waitFor();
    expect(await sinDesborde(a), n).toBeLessThanOrEqual(0);
    await a.screenshot({ path: path.join(ev, `EV-CP-875_movil_${n}.png`) });
  }
  await otra.close();
});
