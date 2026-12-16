// QA HT-24 (APO-427) · CP-720: recorrido en pantalla con fotos guardadas en S3. Datos y fotos ficticios.
const { test, expect } = require(process.env.PW_TEST); const path = require('path')
const { id, sec, enviar, limpiar, accesos, envio, objetos, proxy, dibujo } = require('./qa_ht24_lib.cjs')
const shot = async (p, n) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(process.env.HT24_SALIDA, n + '.png') }) }
async function entrar(page, u) { await page.goto('/login'); const s = page.getByRole('textbox', { name: 'Subdominio de la empresa' }); await s.waitFor(); await s.fill('qa-ht24-a'); await page.getByLabel(/^Usuario/).first().fill(u); await page.getByLabel('Contraseña', { exact: true }).fill(sec.usuario); await page.getByRole('button', { name: 'Ingresar' }).click(); await page.waitForURL((x) => !x.pathname.includes('login')) }
async function abrirRevision(page, u, nombre) { await entrar(page, u); await page.goto((u.startsWith('sup') ? '/supervisor' : '/admin') + '/verificaciones-identidad'); await page.getByRole('searchbox').fill(nombre); await page.getByRole('button', { name: 'Buscar', exact: true }).click(); await page.getByRole('button', { name: /^Revisar solicitud de/ }).first().click() }
const lista = (page) => expect(page.getByRole('button', { name: 'Ampliar Selfie' })).toBeVisible()
const cargadas = (page) => page.locator('[role=dialog] img').evaluateAll((x) => x.map((i) => i.naturalWidth))
async function elegir(page) { for (const [c, k] of [['Anverso del documento', '#cfe3ff'], ['Reverso del documento', '#d7f5d0'], ['Selfie', '#ffe2c4']]) await page.locator(`input[type=file][aria-label="${c}"]`).setInputFiles({ name: 'f.jpg', mimeType: 'image/jpeg', buffer: await dibujo(c, k) }) }
test.afterEach(() => proxy('reglas', []))

test('CP-720 · El trabajador sube sus fotos en pantalla y el supervisor las revisa por enlace', async ({ page, browser }) => {
  await limpiar(110); await enviar('ana').then(() => limpiar(110)); await entrar(page, 'ana'); await page.goto('/perfil#seguridad')
  await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: 'Registrar consentimiento' }).click(); await elegir(page); await page.getByRole('button', { name: /^Enviar/ }).click(); await expect(page.getByText('Pendiente de revisión')).toBeVisible(); await page.getByText('Pendiente de revisión').scrollIntoViewIfNeeded(); await shot(page, 'cp720-trabajador')
  expect(await objetos(110)).toHaveLength(3); expect((await envio(110)).selfie).toBeNull()
  const s = await (await browser.newContext(test.info().project.use)).newPage(), urls = []; s.on('request', (r) => { if (/\/fotos\//.test(r.url())) urls.push(new URL(r.url()).pathname.split('/fotos/')[1] + (r.url().includes('token=') ? ' (con enlace)' : '')) })
  await abrirRevision(s, 'sup.lima', 'Ana'); await lista(s); expect(await cargadas(s)).toEqual([856, 856, 856]); await shot(s, 'cp720-revision-supervisor')
  console.log('pedidos del navegador:', urls.sort().join(' | ')); const a = await accesos(110); console.log('auditoría:', a.map((x) => x.foto + ' por ' + (x.actor_id === id(102) ? 'sup.lima' : x.actor_id)).join(' | ')); expect(a.map((x) => x.foto).sort()).toEqual(['anverso', 'reverso', 'selfie']); expect(a.every((x) => x.actor_id === id(102))).toBe(true)
})
test('CP-720 · Con la revisión abierta más de 60 s se puede ampliar y decidir', async ({ page }) => {
  await limpiar(111); await enviar('beto'); await abrirRevision(page, 'admin.a', 'Beto'); await lista(page); await page.waitForTimeout(63000); await page.getByRole('button', { name: 'Ampliar Selfie' }).click(); await expect(page.getByRole('dialog', { name: 'Selfie' })).toBeVisible(); await shot(page, 'cp720-ampliada-63s'); await page.keyboard.press('Escape'); await page.getByRole('button', { name: 'Aprobar' }).click(); await page.getByRole('button', { name: 'Confirmar aprobación' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); expect((await envio(111)).estado).toBe('APROBADA')
})
test('CP-720 · Un enlace vencido muestra un aviso y al volver a abrir carga con uno nuevo', async ({ page }) => {
  await limpiar(112); await enviar('carla'); let vencer = true; await page.route(/fotos\/selfie\?/, (r) => r.continue(vencer ? { url: r.request().url().replace(/token=\d+/, 'token=1700000000') } : {})); await abrirRevision(page, 'admin.a', 'Carla'); await expect(page.getByText('El enlace de la foto venció o no es válido.')).toBeVisible(); await shot(page, 'cp720-enlace-vencido'); await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0); console.log('aviso:', (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ')); vencer = false; await page.getByRole('button', { name: 'Actualizar bandeja' }).click(); await page.getByRole('button', { name: /^Revisar solicitud de/ }).first().click(); await lista(page)
})
test('CP-720 · Si S3 no entrega una foto, se avisa y no deja decidir', async ({ page }) => {
  await limpiar(112); await enviar('carla'); await proxy('reglas', [{ metodo: 'GET', texto: 'selfie.jpg' }]); await abrirRevision(page, 'admin.a', 'Carla'); await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible({ timeout: 30000 }); await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0); await shot(page, 'cp720-s3-caido-revisor'); await proxy('reglas', []); await page.getByRole('button', { name: 'Reintentar' }).click(); await lista(page)
})
test('CP-720 · Si S3 falla al subir, el trabajador lo entiende y puede reintentar', async ({ page }) => {
  await limpiar(113); await enviar('dario'); await limpiar(113); await entrar(page, 'dario'); await page.goto('/perfil#seguridad'); await page.getByRole('checkbox').first().check(); await page.getByRole('button', { name: 'Registrar consentimiento' }).click(); await elegir(page); await proxy('reglas', [{ metodo: 'PUT', texto: 'reverso.jpg' }]); await page.getByRole('button', { name: /^Enviar/ }).click(); const m = page.getByText('No se pudieron guardar las fotos de identidad.'); await expect(m).toBeVisible({ timeout: 30000 }); await m.scrollIntoViewIfNeeded(); await shot(page, 'cp720-s3-caido-trabajador'); await proxy('reglas', []); await page.getByRole('button', { name: /^Enviar/ }).click(); await expect(page.getByText('Pendiente de revisión')).toBeVisible()
})
test('CP-720 · En celular (390 px) las tres fotos cargan y no hay desborde', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 }); await limpiar(114); await enviar('elsa'); await abrirRevision(page, 'admin.a', 'Elsa'); await lista(page); expect(await cargadas(page)).toEqual([856, 856, 856]); await shot(page, 'cp720-celular'); expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390)
})
