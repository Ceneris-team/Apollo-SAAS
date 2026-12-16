// QA HU-61 (APO-278) · bandeja real del administrador y del supervisor, y perfil del trabajador. Datos y fotos ficticios.
const { test, expect } = require(process.env.PW_TEST); const path = require('path'), fs = require('fs')
const L = require('./qa_hu61_lib.cjs'); const { id, sql, nuevo, enviar, sec, dibujo } = L
const shot = (p, n, o) => { fs.mkdirSync(process.env.HU61_SALIDA, { recursive: true }); return p.waitForTimeout(350).then(() => p.screenshot({ path: path.join(process.env.HU61_SALIDA, n + '.png'), ...o })) }
async function entrar(page, u) { await page.goto('/login'); const s = page.getByRole('textbox', { name: 'Subdominio de la empresa' }); await s.waitFor(); await s.fill('qa-hu61-a'); await page.getByLabel(/^Usuario/).first().fill(u); await page.getByLabel('Contraseña', { exact: true }).fill(sec.usuario); await page.getByRole('button', { name: 'Ingresar' }).click(); await page.waitForURL((x) => !x.pathname.includes('login')) }
async function bandeja(page, u = 'admin.a') { await entrar(page, u); await page.goto(u.startsWith('sup') ? '/supervisor/verificaciones-identidad' : '/admin/verificaciones-identidad'); await expect(page.getByRole('heading', { name: 'Verificación de identidad' })).toBeVisible() }
const buscar = async (page, q) => { await page.getByRole('searchbox').fill(q); await page.getByRole('button', { name: 'Buscar', exact: true }).click(); await expect(page.getByText('Consultando…')).toHaveCount(0) }
const filas = (page) => page.locator('tbody tr')
const revisar = async (page, nombre) => { await buscar(page, nombre); await page.getByRole('button', { name: /^Revisar solicitud de/ }).first().click(); await expect(page.getByRole('button', { name: 'Ampliar Selfie' })).toBeVisible() }
const otro = async (browser, u, extra = {}) => { const c = await browser.newContext({ ...test.info().project.use, ...extra }); const p = await c.newPage(); await entrar(p, u); return p }
const perfil = async (p) => { await p.goto('/perfil#seguridad'); await p.getByRole('heading', { name: 'Verificar identidad' }).scrollIntoViewIfNeeded() }
test.beforeAll(async () => { await sql('delete from consentimientos_biometricos'); for (let i = 1; i <= 14; i++) await enviar('lista' + i); for (const u of ['carlos', 'luis', 'rosa', 'maria']) await enviar(u) })

test('CP-667 · La bandeja se abre desde el menú y muestra tipo, fecha de carga y estado', async ({ page }) => {
  const e = []; page.on('pageerror', (x) => e.push(x.message)); await entrar(page, 'admin.a'); await page.getByRole('link', { name: 'Verificar identidad' }).first().click(); await expect(page).toHaveURL(/verificaciones-identidad/)
  const f = filas(page).filter({ hasText: 'María José' }); await expect(f).toContainText('DNI 01234567'); await expect(f).toContainText('Pendiente'); await expect(f.locator('time').first()).toHaveAttribute('datetime', /^2026-/); await expect(page.getByText('18 solicitudes')).toBeVisible(); await shot(page, 'cp667-bandeja'); expect(e).toEqual([])
})
test('CP-668 · Busca por nombre con Enter y con el botón', async ({ page }) => {
  await bandeja(page); await page.getByRole('searchbox').fill('nunez'); await page.keyboard.press('Enter'); await expect(filas(page)).toHaveCount(1); await expect(filas(page)).toContainText('Núñez'); await buscar(page, 'CARLOS'); await expect(filas(page)).toHaveCount(1); await page.getByRole('button', { name: 'Limpiar' }).click(); await expect(filas(page)).toHaveCount(10)
})
test('CP-669 · Busca por DNI y conserva el cero inicial', async ({ page }) => { await bandeja(page); await buscar(page, '01234567'); await expect(filas(page)).toHaveCount(1); await expect(filas(page)).toContainText('DNI 01234567'); await shot(page, 'cp669-dni') })
test('CP-669 · Observación: «DNI 01234567», tal como se ve en la tabla, no da resultados', async ({ page }) => { await bandeja(page); await buscar(page, 'DNI 01234567'); await expect(page.getByText('No hay coincidencias')).toBeVisible(); await shot(page, 'cp669-dni-con-tipo') })
test('CP-670 · Filtros, paginación y sin resultados', async ({ page }) => {
  await bandeja(page); await expect(page.getByText('Página 1 de 2')).toBeVisible(); await page.getByRole('button', { name: /siguiente/i }).click(); await expect(page.getByText('Página 2 de 2')).toBeVisible(); await expect(filas(page)).toHaveCount(8)
  await buscar(page, 'lista'); await expect(page.getByText('Página 1 de 2')).toBeVisible(); await page.getByRole('button', { name: 'Aprobadas' }).click(); await expect(page.getByText('No hay coincidencias')).toBeVisible(); await shot(page, 'cp670-vacio')
})
test('CP-671 · Buscar solo símbolos: aviso entendible y la bandeja se recupera', async ({ page }) => { await bandeja(page); await buscar(page, '!!'); await expect(page.getByText('Escribe un nombre o número de documento.')).toBeVisible(); await shot(page, 'cp671-simbolos'); await buscar(page, 'maria'); await expect(filas(page)).toHaveCount(1) })
test('CP-672 · Amplía las tres fotos; si una falla no deja decidir y permite reintentar', async ({ page }) => {
  await bandeja(page); let falla = true; await page.route('**/fotos/reverso**', (r) => falla ? r.abort() : r.continue()); await buscar(page, 'maria'); await page.getByRole('button', { name: /^Revisar/ }).click(); await expect(page.getByText('No se pudieron cargar el detalle y las tres fotos.')).toBeVisible(); await expect(page.getByRole('button', { name: 'Aprobar' })).toHaveCount(0)
  falla = false; await page.getByRole('button', { name: 'Reintentar' }).click(); await expect(page.getByRole('button', { name: 'Ampliar Selfie' })).toBeVisible(); await shot(page, 'cp672-revision')
  for (const f of ['Anverso', 'Reverso', 'Selfie']) { await page.getByRole('button', { name: 'Ampliar ' + f }).click(); await expect(page.getByRole('dialog', { name: f })).toBeVisible(); await shot(page, 'cp672-ampliada'); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog', { name: f })).toHaveCount(0); await expect(page.getByRole('dialog')).toHaveCount(1) }
})
test('CP-673 · No deja rechazar sin motivo ni con espacios', async ({ page }) => {
  await nuevo('elena'); await bandeja(page); await revisar(page, 'Elena'); await page.getByRole('button', { name: 'Rechazar' }).click(); const b = page.getByRole('button', { name: 'Confirmar rechazo' }); await expect(b).toBeDisabled(); await page.getByLabel(/Motivo del rechazo/).fill('   \n '); await expect(b).toBeDisabled(); await shot(page, 'cp673-sin-motivo'); await page.getByLabel(/Motivo del rechazo/).fill('Foto borrosa'); await expect(b).toBeEnabled()
})
test('CP-673 · Un motivo con solo caracteres invisibles no debe aceptarse', async ({ page, browser }) => {
  await nuevo('elena'); await bandeja(page); await revisar(page, 'Elena'); await page.getByRole('button', { name: 'Rechazar' }).click(); await page.getByLabel(/Motivo del rechazo/).fill('\u3164'); const b = page.getByRole('button', { name: 'Confirmar rechazo' }); const habilitado = await b.isEnabled(); await shot(page, 'cp673-invisible-admin')
  if (habilitado) { await b.click(); await expect(page.getByRole('dialog')).toHaveCount(0); const t = await otro(browser, 'elena'); await perfil(t); await expect(t.getByText('Verificación rechazada')).toBeVisible(); await t.getByText('Verificación rechazada').scrollIntoViewIfNeeded(); await shot(t, 'cp673-invisible-trabajador') }
  expect(habilitado, 'el botón debería seguir deshabilitado').toBe(false)
})
test('CP-674 y CP-676 · El trabajador ve el motivo, reenvía y vuelve a Pendiente', async ({ page, browser }) => {
  await nuevo('elena'); const m = 'El reverso tiene un reflejo.\nTómalo de nuevo con buena luz, señora Ñ.'; await bandeja(page); await revisar(page, 'Elena'); await page.getByRole('button', { name: 'Rechazar' }).click(); await page.getByLabel(/Motivo del rechazo/).fill(m); await shot(page, 'cp674-rechazo'); await page.getByRole('button', { name: 'Confirmar rechazo' }).click(); await expect(page.getByText('Verificación rechazada')).toBeVisible(); await shot(page, 'cp674-aviso'); await expect(filas(page)).toContainText('Rechazada')
  const t = await otro(browser, 'elena'); await perfil(t); await expect(t.getByText(/El reverso tiene un reflejo\.\s+Tómalo de nuevo con buena luz, señora Ñ\./)).toBeVisible(); await t.getByText('Verificación rechazada').scrollIntoViewIfNeeded(); await shot(t, 'cp674-trabajador')
  for (const [c, k] of [['Anverso del documento', '#cfe3ff'], ['Reverso del documento', '#d7f5d0'], ['Selfie', '#ffe2c4']]) await t.locator(`input[type=file][aria-label="${c}"]`).setInputFiles({ name: 'f.jpg', mimeType: 'image/jpeg', buffer: await dibujo('NUEVA', k) })
  await t.getByRole('button', { name: 'Reenviar fotos' }).click(); await expect(t.getByText('Pendiente de revisión')).toBeVisible(); await page.getByRole('button', { name: 'Actualizar' }).click(); await expect(filas(page)).toContainText('Pendiente')
})
test('CP-675 · Un motivo enorme: la pantalla debe poner un límite', async ({ page }) => {
  await nuevo('elena'); await bandeja(page); await revisar(page, 'Elena'); await page.getByRole('button', { name: 'Rechazar' }).click(); await page.getByLabel(/Motivo del rechazo/).fill('x'.repeat(2100000)); await page.getByRole('button', { name: 'Confirmar rechazo' }).click({ timeout: 20000 }); await page.waitForTimeout(3000); await page.locator('[role=dialog] [role=alert], [role=dialog] .text-ds-danger').last().scrollIntoViewIfNeeded().catch(() => {}); await shot(page, 'cp675-limite')
  await expect(page.getByText('request entity too large')).toHaveCount(0); await expect(page.getByRole('dialog')).toContainText(/máximo|límite|hasta/i)
})
test('CP-677 · Aprobar muestra quién y cuándo en el detalle', async ({ page }) => {
  await nuevo('pedro'); await bandeja(page); await revisar(page, 'Pedro'); await page.getByRole('button', { name: 'Aprobar' }).click(); await shot(page, 'cp677-confirmar'); await page.getByRole('button', { name: 'Confirmar aprobación' }).dblclick(); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(filas(page)).toContainText('Aprobada'); expect((await sql('select count(*)::int n from verificaciones_identidad where usuario_id=$1', [id(116)]))[0].n).toBe(1)
  await page.getByRole('button', { name: /^Ver detalle/ }).click(); await expect(page.getByText(/Revisado por Andrea Revisora Uno el/)).toBeVisible(); await expect(page.getByRole('button', { name: 'Rechazar' })).toHaveCount(0); await shot(page, 'cp677-detalle')
})
test('CP-679 · Dos administradores a la vez: el segundo recibe aviso y puede actualizar', async ({ page, browser }) => {
  await nuevo('pedro'); await bandeja(page); await revisar(page, 'Pedro'); const b = await otro(browser, 'admin2.a'); await b.goto('/admin/verificaciones-identidad'); await revisar(b, 'Pedro'); await page.getByRole('button', { name: 'Aprobar' }).click(); await page.getByRole('button', { name: 'Confirmar aprobación' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0)
  await b.getByRole('button', { name: 'Rechazar' }).click(); await b.getByLabel(/Motivo/).fill('x'); await b.getByRole('button', { name: 'Confirmar rechazo' }).click(); await expect(b.getByText('Este envío cambió o ya fue revisado. Actualiza la bandeja.')).toBeVisible(); await shot(b, 'cp679-conflicto'); await b.getByRole('button', { name: 'Actualizar bandeja' }).click(); await expect(filas(b)).toContainText('Aprobada')
})
test('CP-680 · La fecha de carga coincide entre la bandeja y el perfil del trabajador', async ({ page, browser }) => {
  const t = await otro(browser, 'maria'); await perfil(t); const tr = (await t.getByText(/^Último envío:/).innerText()).replace(/\s/g, ' '); await bandeja(page); await buscar(page, 'maria'); const ad = (await filas(page).locator('time').last().innerText()).replace(/\s/g, ' '); expect(tr).toBe('Último envío: ' + ad)
})
test('CP-680 · Observación: con otra región en el perfil, la bandeja sigue con la hora del equipo', async ({ page }) => {
  await sql("update usuarios set region_perfil='ES_ES' where usuario='admin2.a'"); try { await bandeja(page, 'admin2.a'); await buscar(page, 'maria'); await expect(filas(page).locator('time').last()).toContainText(/[ap]\.\s?m\./); await shot(page, 'cp680-bandeja-madrid') } finally { await sql("update usuarios set region_perfil='ES_PE' where usuario='admin2.a'") }
})
test('CP-681 · El supervisor ve y aprueba solo su sede', async ({ page }) => {
  await nuevo('pedro'); await bandeja(page, 'sup.lima'); await expect(page.getByText('trabajadores de tu sede.')).toBeVisible(); await shot(page, 'cp681-supervisor'); await buscar(page, 'carlos'); await expect(page.getByText('No hay coincidencias')).toBeVisible(); await revisar(page, 'Pedro'); await page.getByRole('button', { name: 'Aprobar' }).click(); await page.getByRole('button', { name: 'Confirmar aprobación' }).click(); await expect(page.getByRole('dialog')).toHaveCount(0); await page.getByRole('button', { name: /^Ver detalle/ }).click(); await expect(page.getByText(/Revisado por Sara Supervisora Lima/)).toBeVisible(); await shot(page, 'cp681-detalle')
})
test('CP-682 · Trabajador y sin sesión no entran; supervisor sin sede recibe aviso', async ({ page, browser }) => {
  await page.goto('/admin/verificaciones-identidad'); await expect(page).toHaveURL(/login/); const t = await otro(browser, 'tito'); await t.goto('/admin/verificaciones-identidad'); await t.waitForTimeout(1500); await expect(t.getByRole('heading', { name: 'Verificación de identidad' })).toHaveCount(0); await shot(t, 'cp682-trabajador')
  await bandeja(page, 'sup.nada'); await expect(page.getByText('No se pudo cargar la bandeja')).toBeVisible(); await shot(page, 'cp682-sin-sede')
})
test('CP-683 · Teclado: Tab, Escape y el foco vuelve al botón que abrió', async ({ page }) => {
  await nuevo('elena'); await bandeja(page); await buscar(page, 'Elena'); const r = page.getByRole('button', { name: /^Revisar/ }); await r.focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('button', { name: 'Ampliar Selfie' })).toBeVisible(); for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); expect(await page.evaluate(() => !!document.activeElement.closest('[role=dialog]'))).toBe(true) }
  await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await expect(r).toBeFocused(); await shot(page, 'cp683-foco')
})
test('CP-683 · Cerrar con el motivo escrito y «Volver» lo conservan', async ({ page }) => {
  await nuevo('elena'); await bandeja(page); await revisar(page, 'Elena'); await page.getByRole('button', { name: 'Rechazar' }).click(); await page.getByLabel(/Motivo/).fill('Texto a medias'); await page.keyboard.press('Escape'); await page.waitForTimeout(300); console.log('Escape con motivo: diálogos =', await page.getByRole('dialog').count()); await expect(page.getByRole('dialog')).toHaveCount(1); await page.getByRole('button', { name: 'Volver' }).click(); await page.getByRole('button', { name: 'Rechazar' }).click(); await expect(page.getByLabel(/Motivo/)).toHaveValue('Texto a medias')
})
test('CP-683 · Al cerrar una foto ampliada, el foco vuelve a esa foto', async ({ page }) => {
  await bandeja(page); await revisar(page, 'maria'); const b = page.getByRole('button', { name: 'Ampliar Selfie' }); await b.focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('dialog', { name: 'Selfie' })).toBeVisible(); await page.waitForTimeout(500); await page.keyboard.press('Escape'); await page.waitForTimeout(800); await shot(page, 'cp683-foco-foto'); const foco = await page.evaluate(() => document.activeElement.ariaLabel || document.activeElement.tagName); expect(foco).toBe('Ampliar Selfie')
})
test('CP-683 · axe: bandeja, revisión y rechazo sin fallos', async ({ page }) => {
  await nuevo('elena'); const axe = fs.readFileSync(path.resolve(__dirname, '../../../node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js'), 'utf8'); const rev = async (n) => { await page.waitForTimeout(500); await page.evaluate(axe); const v = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] }).then((r) => r.violations.map((x) => x.id + ': ' + x.nodes.map((y) => y.target).join(' | ')))); console.log('axe', n, JSON.stringify(v)); return v }
  await bandeja(page); await expect(filas(page)).toHaveCount(10); const v = await rev('bandeja'); await revisar(page, 'Elena'); v.push(...await rev('revisión')); await page.getByRole('button', { name: 'Rechazar' }).click(); v.push(...await rev('rechazo')); expect(v).toEqual([])
})
