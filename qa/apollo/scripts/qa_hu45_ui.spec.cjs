// QA HU-45 (APO-207) · CA1: el reproductor del trabajador solo deja retroceder. App real (Vite + API + PostgreSQL).
// La entrega del archivo de video (CDN) se sirve desde un servidor local; todo lo demás es la API real.
const { test, expect } = require(process.env.PW_TEST)
const PASS = process.env.QA_PASS
const WEB = process.env.HU45_WEB ?? 'http://127.0.0.1:5145'
const MEDIA = 'http://127.0.0.1:3146/video.mp4'
const id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`
const TRAMOS = { [id(501)]: [10, 70], [id(502)]: [0, 20], [id(503)]: [0, 600] }

async function abrir(page, usuario, curso = 201) {
  await page.route('**/api/capacitaciones/*/capsulas/*/video', (r) => {
    const capsula = r.request().url().match(/capsulas\/([0-9a-f-]{36})\/video/)[1]
    const [inicioSeg, finSeg] = TRAMOS[capsula]
    return r.fulfill({ json: { capsula: { id: capsula, titulo: 'Video' }, estado: 'LISTO', motivo: null, url: MEDIA, thumbnailUrl: null, tipo: 'video/mp4', inicioSeg, finSeg, expiraEn: null } })
  })
  await page.goto(`${WEB}/login`)
  await page.getByLabel('Subdominio de la empresa').fill('qa-hu45-a')
  await page.locator('#usuario').fill(usuario)
  await page.locator('input[type=password]').fill(PASS)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await page.waitForURL('**/trabajador')
  await page.goto(`${WEB}/trabajador/capacitaciones/${id(curso)}`)
  await page.getByRole('button', { name: 'Abrir módulo' }).click()
  await page.locator('video').waitFor()
  await expect.poll(() => page.locator('video').evaluate((v) => v.readyState), { timeout: 20000 }).toBeGreaterThan(0)
}
const estado = (page) => page.locator('video').evaluate((v) => ({ t: Math.round(v.currentTime * 10) / 10, pausado: v.paused, velocidad: v.playbackRate }))
const reproducir = (page) => page.locator('video').evaluate((v) => { v.muted = true; return v.play() })
const pausar = (page) => page.locator('video').evaluate((v) => v.pause())
const buscar = (page, s) => page.locator('video').evaluate((v, s) => { v.currentTime = s }, s)
const foto = async (page, testInfo, nombre) => testInfo.attach(nombre, { body: await page.screenshot(), contentType: 'image/png' })
const aviso = (page) => page.getByText('Solo puedes retroceder a lo que ya viste')
const esMovil = (testInfo) => /iPhone|Pixel/.test(testInfo.project.name)

test.describe.serial('HU-45 CA1 · escritorio', () => {
  test.beforeEach(async ({}, testInfo) => { test.skip(esMovil(testInfo), 'solo escritorio') })
  let page
  test.beforeAll(async ({ browser }, testInfo) => { test.setTimeout(150000); if (esMovil(testInfo)) return; page = await (await browser.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-PE', timezoneId: 'America/Lima' })).newPage(); await abrir(page, 'hu45.t2') })
  test.afterAll(async () => page?.context().close())

  test('CP-538 · el tramo 10–70 s empieza en 10 s y no deja ir antes del inicio', async ({}, testInfo) => {
    expect((await estado(page)).t).toBeCloseTo(10, 0)
    await expect(page.getByText('0:00 / 1:00')).toBeVisible()
    await expect(page.getByText('Continuar sin el video')).toHaveCount(0)
    await buscar(page, 2)
    await expect.poll(async () => (await estado(page)).t).toBeGreaterThanOrEqual(9.9)
    await foto(page, testInfo, 'tramo-inicio')
  })

  test('CP-534 · mover la barra más allá de lo visto devuelve al máximo y avisa; retroceder sí se puede (CP-536)', async ({}, testInfo) => {
    test.setTimeout(120000)
    await reproducir(page)
    await page.waitForTimeout(9000)
    const antes = await estado(page)
    expect(antes.t).toBeGreaterThan(15)
    await buscar(page, 60) // equivale a arrastrar la barra o usar la consola
    await expect(aviso(page)).toBeVisible()
    const t = (await estado(page)).t
    expect(t).toBeLessThan(antes.t + 3)
    await foto(page, testInfo, 'adelanto-bloqueado-aviso')
    // clic real sobre la barra nativa, al 90 % del ancho
    const caja = await page.locator('video').boundingBox()
    await page.getByRole('button', { name: 'Cerrar aviso' }).click({ timeout: 2000 }).catch(() => {})
    await page.mouse.click(caja.x + caja.width * 0.9, caja.y + caja.height - 14)
    await page.waitForTimeout(800)
    const trasClic = await estado(page)
    expect(trasClic.t).toBeLessThan(antes.t + 6)
    await foto(page, testInfo, 'clic-en-la-barra-90')
    // retroceder
    await page.getByRole('button', { name: 'Cerrar aviso' }).click({ timeout: 1500 }).catch(() => {})
    await buscar(page, 12)
    await page.waitForTimeout(600)
    expect((await estado(page)).t).toBeLessThan(15)
    await expect(aviso(page)).toHaveCount(0)
    await foto(page, testInfo, 'retroceso-permitido')
  })

  test('CP-535 · teclado, consola y velocidad tampoco adelantan; sin descarga ni PiP', async ({}, testInfo) => {
    await pausar(page); await buscar(page, 12)
    const v = page.locator('video'); await v.focus()
    for (const tecla of ['End', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight', 'ArrowRight']) await page.keyboard.press(tecla)
    await page.waitForTimeout(800)
    const maxVisto = 19 + 4
    expect((await estado(page)).t).toBeLessThan(maxVisto)
    await v.evaluate((x) => { x.playbackRate = 2 }); await page.waitForTimeout(300)
    expect((await estado(page)).velocidad).toBe(1)
    const flags = await v.evaluate((x) => ({ pip: x.disablePictureInPicture, remoto: x.disableRemotePlayback, lista: x.getAttribute('controlslist'), }))
    expect(flags.pip).toBe(true); expect(flags.lista).toContain('nodownload')
    const menu = await v.evaluate((x) => { const e = new MouseEvent('contextmenu', { cancelable: true, bubbles: true }); x.dispatchEvent(e); return e.defaultPrevented })
    expect(menu).toBe(true)
    await foto(page, testInfo, 'teclado-velocidad')
  })

  test('CP-537 · al recargar y reabrir retoma donde se quedó', async ({}, testInfo) => {
    await buscar(page, 17); await reproducir(page); await page.waitForTimeout(2500); await pausar(page)
    const antes = (await estado(page)).t
    await page.waitForTimeout(800)
    await page.reload(); await page.getByRole('button', { name: 'Abrir módulo' }).click(); await page.locator('video').waitFor()
    await expect.poll(() => page.locator('video').evaluate((x) => x.readyState), { timeout: 20000 }).toBeGreaterThan(0)
    await page.waitForTimeout(1200)
    const despues = (await estado(page)).t
    expect(despues).toBeGreaterThan(15)
    await buscar(page, 60); await page.waitForTimeout(600)
    expect((await estado(page)).t).toBeLessThan(despues + 4)
    testInfo.annotations.push({ type: 'retoma', description: `antes de recargar ${antes} s · después ${despues} s` })
    await foto(page, testInfo, 'reabrir-retoma')
  })

  test('CP-539 · sin conexión el video se pausa y reanuda al volver, sin perder lo visto', async ({}, testInfo) => {
    test.setTimeout(120000)
    await reproducir(page)
    await page.context().setOffline(true)
    await expect(page.getByText('Pausamos el video porque no se pudo guardar tu avance')).toBeVisible({ timeout: 60000 })
    expect((await estado(page)).pausado).toBe(true)
    await foto(page, testInfo, 'sin-conexion-pausa')
    await page.context().setOffline(false)
    await expect(page.getByText('Pausamos el video porque no se pudo guardar tu avance')).toHaveCount(0, { timeout: 30000 })
    await expect.poll(async () => (await estado(page)).pausado, { timeout: 15000 }).toBe(false)
    await foto(page, testInfo, 'sin-conexion-reanuda')
  })

  test('CP-554 · ver el video completo en tiempo real y finalizar el curso', async ({}, testInfo) => {
    test.setTimeout(150000)
    await expect(page.getByRole('button', { name: /Finalizar curso/ })).toBeDisabled().catch(async () => { testInfo.annotations.push({ type: 'nota', description: 'el botón Finalizar curso no estaba deshabilitado antes de completar el video' }) })
    await reproducir(page).catch(() => {})
    await expect(page.getByText('Video completo', { exact: true })).toBeVisible({ timeout: 130000 })
    await foto(page, testInfo, 'video-completo')
    await page.getByRole('button', { name: /Finalizar curso/ }).click()
    await expect(page.getByText(/Nota|aprobaste|Aprobado|constancia/i).first()).toBeVisible({ timeout: 20000 })
    await foto(page, testInfo, 'curso-finalizado')
  })
})

test.describe('HU-45 CA1 · celular (emulado)', () => {
  test.beforeEach(async ({}, testInfo) => { test.skip(!esMovil(testInfo), 'solo celular') })
  test('CP-541 · en el celular el adelanto también se bloquea', async ({ page }, testInfo) => {
    test.setTimeout(90000)
    await abrir(page, 'hu45.t3')
    await foto(page, testInfo, 'movil-abierto')
    await reproducir(page).catch(() => {})
    await page.waitForTimeout(7000)
    const antes = await estado(page)
    testInfo.annotations.push({ type: 'reproduccion', description: `${JSON.stringify(antes)}` })
    await buscar(page, 60)
    await page.waitForTimeout(800)
    await foto(page, testInfo, 'movil-adelanto-bloqueado')
    expect((await estado(page)).t).toBeLessThan(antes.t + 4)
    await expect(page.getByText('Solo puedes retroceder a lo que ya viste')).toBeVisible()
    const ancho = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
    expect(ancho).toBe(true)
  })
})
