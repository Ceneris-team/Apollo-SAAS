// QA HU-60 (APO-273) · flujo real en pantalla. Imágenes ficticias; cámara simulada por el navegador.
const { test, expect } = require(process.env.PW_TEST)
const fs = require('fs'), path = require('path')
const L = require('./qa_hu60_lib.cjs')
const { sharp, foto, rellenar, MB10, login, aceptar, enviar, sql, fila, rechazar, sec } = L
// En perfil móvil (qa_hu60_movil) cada proyecto guarda sus capturas en su carpeta.
const dir = () => { const n = test.info().project.name; const d = n ? path.join(process.env.HU60_SALIDA, n.startsWith('iPhone') ? 'iphone' : 'android') : process.env.HU60_SALIDA; fs.mkdirSync(d, { recursive: true }); return d }
const CAMPOS = ['Anverso del documento', 'Reverso del documento', 'Selfie']
let imgs
const dibujo = (t, c) => sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="856" height="540"><rect width="856" height="540" fill="${c}"/><text x="428" y="280" font-size="64" font-family="Arial" text-anchor="middle" fill="#123">${t}</text></svg>`)).jpeg().toBuffer()
test.beforeAll(async () => { imgs = { anverso: await dibujo('ANVERSO FICTICIO', '#cfe3ff'), reverso: await dibujo('REVERSO FICTICIO', '#d7f5d0'), selfie: await dibujo('SELFIE FICTICIA', '#ffe2c4') } })
const borrar = (u) => sql('delete from consentimientos_biometricos where usuario_id=(select id from usuarios where usuario=$1)', [u])
const shot = async (page, n, o = {}) => {
  if (!o.fullPage) return page.screenshot({ path: path.join(dir(), n + '.png') })
  const h = await page.getByRole('heading', { name: 'Verificar identidad' }).elementHandle(); const t = await h.evaluateHandle((e) => { let x = e; while (x.offsetHeight < 250 || !x.innerText.includes('seleccionadas')) x = x.parentElement; return x })
  await page.addStyleTag({ content: 'header{visibility:hidden!important}' }); await t.asElement().screenshot({ path: path.join(dir(), n + '.png') }); await page.addStyleTag({ content: 'header{visibility:visible!important}' })
}
async function entrar(page, u) {
  await page.goto('/login')
  const sub = page.getByRole('textbox', { name: 'Subdominio de la empresa' }); await sub.waitFor(); await sub.fill('qa-hu60-a')
  await page.getByLabel(/^Usuario/).first().fill(u); await page.getByLabel('Contraseña', { exact: true }).fill(sec.usuario)
  await page.getByRole('button', { name: 'Ingresar' }).click(); await page.waitForURL((x) => !x.pathname.includes('login'))
}
async function seccion(page) { await page.goto('/perfil#seguridad'); await page.getByRole('heading', { name: 'Verificar identidad' }).scrollIntoViewIfNeeded() }
const elegir = (page, campo, buffer, name = 'foto prueba ñ.jpg', mimeType = 'image/jpeg') => page.locator(`input[type=file][aria-label="${campo}"]`).setInputFiles({ name, mimeType, buffer })
async function tres(page) { await elegir(page, CAMPOS[0], imgs.anverso); await elegir(page, CAMPOS[1], imgs.reverso); await elegir(page, CAMPOS[2], imgs.selfie) }
async function listo(u, conEnvio) { await borrar(u); const c = await login(u); await aceptar(c); if (conEnvio) expect((await enviar(c, imgs)).status).toBe(201) }

test('CP-498 · Smoke: inicia sesión y llega a «Verificar identidad» desde el menú', async ({ page }) => {
  const errores = []; page.on('pageerror', (e) => errores.push(e.message))
  await borrar('trab18'); await entrar(page, 'trab18'); await page.waitForTimeout(800)
  await page.locator('header').getByRole('button').last().click(); await page.getByRole('menuitem', { name: 'Seguridad' }).click(); await expect(page).toHaveURL(/perfil#seguridad/)
  await page.getByRole('heading', { name: 'Verificar identidad' }).scrollIntoViewIfNeeded(); await page.waitForTimeout(500); await shot(page, 'cp498-inicio'); await expect(page.getByRole('heading', { name: 'Verificar identidad' })).toBeVisible(); expect(errores).toEqual([])
})
test('CP-499 · Sin aceptar no se puede subir; al aceptar queda registrado', async ({ page }) => {
  await borrar('trab18'); await entrar(page, 'trab18'); await seccion(page)
  await expect(page.getByText('Para subir tus fotos, primero debes aceptar')).toBeVisible(); await expect(page.locator('input[type=file][aria-label="Selfie"]')).toHaveCount(0)
  const b = page.getByRole('button', { name: 'Registrar consentimiento' }); await expect(b).toBeDisabled(); await shot(page, 'cp499-sin-aceptar')
  await page.getByRole('checkbox', { name: /Autorizo a Apollo/ }).check(); await b.click()
  await expect(page.getByText('Consentimiento registrado el')).toBeVisible(); await expect(page.getByRole('button', { name: 'Enviar fotos' })).toBeDisabled(); await shot(page, 'cp499-aceptado', { fullPage: true })
})
test('CP-502 · Sube 3 archivos: se guardan y el estado cambia a pendiente', async ({ page }) => {
  await listo('trab19'); await entrar(page, 'trab19'); await seccion(page)
  const b = page.getByRole('button', { name: 'Enviar fotos' })
  await elegir(page, CAMPOS[0], imgs.anverso); await elegir(page, CAMPOS[1], imgs.reverso); await expect(b).toBeDisabled(); await expect(page.getByText('2 de 3 fotos seleccionadas')).toBeVisible()
  await elegir(page, CAMPOS[2], imgs.selfie); await page.waitForTimeout(300); await shot(page, 'cp502-tres-fotos', { fullPage: true })
  await b.dblclick(); await expect(page.getByText('Pendiente de revisión')).toBeVisible(); await expect(b).toHaveCount(0)
  await page.getByText('Pendiente de revisión').scrollIntoViewIfNeeded(); await shot(page, 'cp502-pendiente'); const f = await fila('trab19'); expect(f).toHaveLength(1); expect(f[0].estado).toBe('PENDIENTE')
})
test('CP-511 · El estado se mantiene al recargar y al volver a iniciar sesión', async ({ page, browser }) => {
  await listo('trab19', true); await entrar(page, 'trab19'); await seccion(page); await expect(page.getByText('Pendiente de revisión')).toBeVisible()
  await page.reload(); await expect(page.getByText('Pendiente de revisión')).toBeVisible()
  const ctx = await browser.newContext({ baseURL: test.info().project.use.baseURL }); const p2 = await ctx.newPage(); await entrar(p2, 'trab19'); await seccion(p2); await expect(p2.getByText('Pendiente de revisión')).toBeVisible(); await ctx.close()
})
test('CP-503 · Toma las 3 fotos con la cámara, repite, quita y envía', async ({ page, browserName }) => {
  test.skip(browserName === 'webkit', 'WebKit en Windows no incluye cámara; requiere un iPhone real')
  await listo('trab20'); await entrar(page, 'trab20'); await seccion(page)
  const tomar = async (c, boton = 'Usar cámara') => {
    await page.getByRole('group', { name: c, exact: true }).getByRole('button', { name: boton }).click(); const d = page.getByRole('dialog', { name: c }); const t = d.getByRole('button', { name: 'Tomar foto' })
    await expect(t).toBeEnabled(); if (c === 'Selfie') await shot(page, 'cp503-camara'); await t.click(); await expect(d).toHaveCount(0); await expect(page.getByAltText('Vista previa de ' + c)).toBeVisible()
  }
  for (const c of CAMPOS) await tomar(c)
  await tomar('Selfie', 'Repetir foto'); await page.getByRole('button', { name: 'Quitar Reverso del documento' }).click(); await expect(page.getByText('2 de 3 fotos seleccionadas')).toBeVisible(); await tomar(CAMPOS[1])
  await shot(page, 'cp503-capturas', { fullPage: true }); await page.getByRole('button', { name: 'Enviar fotos' }).click(); await expect(page.getByText('Pendiente de revisión')).toBeVisible()
  const [f] = await fila('trab20'); const m = await sharp(f.selfie).metadata(); expect(m.format).toBe('jpeg'); expect(m.width).toBeGreaterThanOrEqual(640)
})
test('CP-504 · Cámara denegada: avisa y deja elegir un archivo', async ({ page }) => {
  await page.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('x', 'NotAllowedError')) })
  await listo('trab21'); await entrar(page, 'trab21'); await seccion(page); await page.getByRole('button', { name: 'Usar cámara' }).first().click()
  await expect(page.getByText(/No pudimos abrir la cámara/)).toBeVisible(); await shot(page, 'cp504-camara-denegada'); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); await tres(page); await expect(page.getByRole('button', { name: 'Enviar fotos' })).toBeEnabled()
})
test('CP-505 · La pantalla avisa en español cuando una foto supera 10 MB', async ({ page }) => {
  await listo('trab21'); await entrar(page, 'trab21'); await seccion(page); await elegir(page, 'Selfie', rellenar(imgs.selfie, MB10 + 1)); await expect(page.getByText('La foto supera los 10 MB. Elige otra de menor tamaño.')).toBeVisible(); await page.getByText('La foto supera').scrollIntoViewIfNeeded(); await shot(page, 'cp505-supera-10mb')
  await elegir(page, 'Selfie', rellenar(imgs.selfie, MB10)); await expect(page.getByText('La foto supera')).toHaveCount(0); await expect(page.getByText('1 de 3 fotos seleccionadas')).toBeVisible()
})
test('CP-507 · La pantalla rechaza PDF, HEIC, vacío y un archivo dañado', async ({ page }) => {
  await listo('trab21'); await entrar(page, 'trab21'); await seccion(page)
  for (const [n, m, b] of [['a.pdf', 'application/pdf', Buffer.from('%PDF')], ['a.heic', 'image/heic', Buffer.from('x')], ['v.jpg', 'image/jpeg', Buffer.alloc(0)]]) { await elegir(page, 'Selfie', b, n, m); await expect(page.getByText('Elige una imagen JPG, PNG o WebP válida.')).toBeVisible() }
  await elegir(page, 'Selfie', Buffer.from('no soy una foto')); await expect(page.getByText('No se pudo leer la imagen. Elige otra foto.')).toBeVisible(); await expect(page.getByText('0 de 3 fotos seleccionadas')).toBeVisible()
})
test('CP-508 · Foto JPG de 108 MP y menos de 10 MB se envía', async ({ page }) => {
  await listo('trab22'); await entrar(page, 'trab22'); await seccion(page); await tres(page)
  const grande = await sharp(imgs.anverso).resize(12000, 9000, { fit: 'fill' }).jpeg().toBuffer(); expect(grande.length).toBeLessThan(MB10); await elegir(page, CAMPOS[0], grande, 'IMG_108MP.jpg')
  await expect(page.getByAltText('Vista previa de ' + CAMPOS[0])).toBeVisible(); await page.getByRole('button', { name: 'Enviar fotos' }).click(); await page.getByText(/Pendiente de revisión|Foto no válida/).first().waitFor({ timeout: 30000 })
  await page.getByText(/Pendiente de revisión|Foto no válida/).first().scrollIntoViewIfNeeded(); await shot(page, 'cp508-108mp'); await expect(page.getByText('Pendiente de revisión')).toBeVisible({ timeout: 2000 })
})
test('CP-512 · Rechazado: muestra el motivo, también largo y con caracteres especiales', async ({ page }) => {
  await listo('trab23', true); await rechazar('trab23', 'No se lee el número del reverso: hay un reflejo. Tómala con mejor iluminación.'); await entrar(page, 'trab23'); await seccion(page)
  await expect(page.getByText('Verificación rechazada')).toBeVisible(); await expect(page.getByText(/No se lee el número del reverso/)).toBeVisible(); await expect(page.getByRole('button', { name: 'Reenviar fotos' })).toBeDisabled(); await page.getByText('Verificación rechazada').scrollIntoViewIfNeeded(); await shot(page, 'cp512-rechazado', { fullPage: true })
  await rechazar('trab23', '<img src=x onerror=alert(1)> ñandú\nsegunda línea ' + 'x'.repeat(400)); await page.setViewportSize({ width: 360, height: 780 }); await page.reload(); await expect(page.getByText(/<img src=x/)).toBeVisible()
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true)
})
test('CP-513 · Reenvía tras el rechazo: vuelve a pendiente y cambia las fotos; un corte de red no pierde lo elegido', async ({ page }) => {
  await listo('trab23', true); await rechazar('trab23', 'No se lee el reverso.'); const antes = (await fila('trab23'))[0]; await entrar(page, 'trab23'); await seccion(page)
  await elegir(page, CAMPOS[0], imgs.reverso); await elegir(page, CAMPOS[1], imgs.anverso); await elegir(page, CAMPOS[2], imgs.selfie)
  await page.route('**/api/perfil/identidad', (r) => r.abort()); await page.getByRole('button', { name: 'Reenviar fotos' }).click(); await expect(page.getByText('No se pudo conectar con Apollo.')).toBeVisible(); await expect(page.getByText('3 de 3 fotos seleccionadas')).toBeVisible(); await page.unroute('**/api/perfil/identidad')
  await page.getByRole('button', { name: 'Reenviar fotos' }).click(); await expect(page.getByText('Pendiente de revisión')).toBeVisible(); await expect(page.getByText(/Motivo del rechazo/)).toHaveCount(0); await page.getByText('Pendiente de revisión').scrollIntoViewIfNeeded(); await shot(page, 'cp513-reenviado')
  const f = (await fila('trab23'))[0]; expect(f.anverso.equals(antes.anverso)).toBe(false); expect(f.motivo_rechazo).toBeNull()
})
test('CP-514 · Aprobada: informa el estado y no ofrece subir fotos', async ({ page }) => {
  await listo('trab24', true); await sql(`update envios_identidad set estado='APROBADA' where usuario_id=(select id from usuarios where usuario='trab24')`); await entrar(page, 'trab24'); await seccion(page); await expect(page.getByText('Verificación aprobada')).toBeVisible(); await expect(page.locator('input[type=file][aria-label="Selfie"]')).toHaveCount(0)
})
test('CP-515 · Un administrador no ve la sección', async ({ page }) => { await entrar(page, 'admin.a'); await page.goto('/perfil#seguridad'); await expect(page.getByText('Cambiar contraseña')).toBeVisible(); await expect(page.getByRole('heading', { name: 'Verificar identidad' })).toHaveCount(0) })
test('CP-518 · Celular de 360 px: sin desborde ni botones cortados', async ({ page }) => {
  await listo('trab24'); await page.setViewportSize({ width: 360, height: 780 }); await entrar(page, 'trab24'); await seccion(page); await tres(page); await page.waitForTimeout(300); await shot(page, 'cp518-celular', { fullPage: true })
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true); for (const b of await page.getByRole('button', { name: /Repetir foto|Cambiar archivo|Quitar|Enviar fotos/ }).all()) { const r = await b.boundingBox(); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(360) }
})
test('CP-518 · Teclado: abre y cierra la cámara y el foco vuelve al botón', async ({ page }) => {
  await listo('trab24'); await entrar(page, 'trab24'); await seccion(page); const b = page.getByRole('button', { name: 'Usar cámara' }).first(); await b.focus(); await page.keyboard.press('Enter'); await expect(page.getByRole('dialog')).toBeVisible(); await page.keyboard.press('Escape'); await expect(page.getByRole('dialog')).toHaveCount(0); console.log('foco tras Esc:', await page.evaluate(() => document.activeElement.tagName)); await expect(b).toBeFocused({ timeout: 3000 })
})
test('CP-518 · Accesibilidad automática (axe) en consentimiento, carga y rechazo', async ({ page }) => {
  const axe = fs.readFileSync(path.resolve(__dirname, '../../../node_modules/.pnpm/axe-core@4.14.1/node_modules/axe-core/axe.min.js'), 'utf8'); const fallos = []
  const revisar = async (n) => { await page.evaluate(axe); const r = await page.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa'] })); for (const v of r.violations) fallos.push(`${n}: ${v.id} (${v.impact}) ${v.nodes.map((x) => x.html.slice(0, 160)).join(' | ')}`) }
  await borrar('trab24'); await entrar(page, 'trab24'); await seccion(page); await page.waitForTimeout(1200); await revisar('consentimiento'); await listo('trab24'); await seccion(page); await page.reload(); await page.getByText('0 de 3').waitFor(); await page.waitForTimeout(1200); await revisar('carga'); await enviar(await login('trab24'), imgs); await rechazar('trab24', 'Borroso'); await page.reload(); await page.getByText('Verificación rechazada').waitFor(); await page.waitForTimeout(1200); await revisar('rechazo'); expect(fallos).toEqual([])
})
test('CP-518 · Las fechas de la sección usan la región del perfil (Madrid), como el resto de la pantalla', async ({ page }) => {
  await listo('trab24', true); await sql(`update usuarios set password_cambiado_en=now(), region_perfil='ES_ES' where usuario='trab24'`)
  try {
    await entrar(page, 'trab24'); await seccion(page); await expect(page.getByText('Pendiente de revisión')).toBeVisible()
    const ref = await page.locator('dl time').first().innerText(); const envio = await page.locator('[role=status] time').innerText(); const cons = await page.locator('summary time').innerText()
    console.log('referencia:', ref, '· último envío:', envio, '· consentimiento:', cons); await page.getByText('Pendiente de revisión').scrollIntoViewIfNeeded(); await page.waitForTimeout(400); await shot(page, 'cp518-fechas')
    const hora = ref.match(/(\d+):/)[1]; expect(envio).toContain(hora + ':'); expect(cons).toContain(hora + ':')
  } finally { await sql(`update usuarios set region_perfil='ES_PE' where usuario='trab24'`) }
})

// Ronda 2 (dev bc4ba38)
for (const [cp, forma] of [['Escape', 'teclado'], ['Cancelar', 'botón'], ['Tomar foto', 'captura']]) test(`CP-518 · DEF-82: el foco vuelve al botón de la cámara al cerrar con «${cp}»`, async ({ page, browserName }) => {
  test.skip(browserName === 'webkit' && forma === 'captura', 'WebKit en Windows no incluye cámara; requiere un iPhone real')
  await listo('trab24'); await entrar(page, 'trab24'); await seccion(page)
  for (const c of CAMPOS) {
    const b = page.getByRole('group', { name: c, exact: true }).getByRole('button', { name: /Usar cámara|Repetir foto/ }); await b.focus(); await page.keyboard.press('Enter')
    const d = page.getByRole('dialog', { name: c }); await expect(d).toBeVisible()
    if (forma === 'teclado') await page.keyboard.press('Escape'); else { const x = d.getByRole('button', { name: cp }); await expect(x).toBeEnabled(); await x.click() }
    await expect(d).toHaveCount(0); await expect(b).toBeFocused(); if (c === 'Selfie') await shot(page, 'cp518-foco-' + forma)
  }
})
test('CP-666 · El administrador rechaza en la bandeja, el trabajador ve ese motivo y reenvía; luego lo aprueban', async ({ page, browser }) => {
  const motivo = 'El reverso tiene un reflejo. Tómalo de nuevo.'; await listo('trab22', true)
  const otro = async (u) => { const ctx = await browser.newContext({ ...test.info().project.use }); const p = await ctx.newPage(); await entrar(p, u); return p }
  const admin = await otro('admin.a')
  const revisar = async () => { await admin.goto('/admin/verificaciones-identidad'); await admin.getByRole('searchbox').fill('Trabajador 22'); await admin.getByRole('button', { name: 'Buscar', exact: true }).click(); await admin.getByRole('button', { name: /Revisar solicitud de Trabajador 22 / }).click() }
  await revisar(); await admin.getByRole('button', { name: 'Rechazar' }).click(); await admin.getByLabel(/Motivo del rechazo/).fill(motivo); await shot(admin, 'cp666-admin-rechaza'); await admin.getByRole('button', { name: 'Confirmar rechazo' }).click(); await expect(admin.getByRole('dialog')).toHaveCount(0)
  await entrar(page, 'trab22'); await seccion(page); await expect(page.getByText('Verificación rechazada')).toBeVisible(); await expect(page.getByText(motivo)).toBeVisible(); await page.getByText('Verificación rechazada').scrollIntoViewIfNeeded(); await shot(page, 'cp666-trabajador-motivo')
  await tres(page); await page.getByRole('button', { name: 'Reenviar fotos' }).click(); await expect(page.getByText('Pendiente de revisión')).toBeVisible(); await expect(page.getByText(motivo)).toHaveCount(0)
  await revisar(); await admin.getByRole('button', { name: 'Aprobar' }).click(); await admin.getByRole('button', { name: 'Confirmar aprobación' }).click(); await expect(admin.getByRole('dialog')).toHaveCount(0)
  await page.reload(); await expect(page.getByText('Pendiente de revisión')).toHaveCount(0); expect((await fila('trab22'))[0].estado).toBe('APROBADA'); await page.getByRole('heading', { name: 'Verificar identidad' }).scrollIntoViewIfNeeded(); await shot(page, 'cp666-aprobada')
})
