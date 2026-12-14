// QA HU-58 · página pública de verificación (Playwright + Edge): CA-01, CA-02, QR real,
// datos sensibles, móvil y accesibilidad. Uso: node qa/apollo/scripts/hu58_navegador.mjs <jsQR.js> <axe.min.js>
import { readFileSync, mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
// PLAYWRIGHT_PATH: carpeta de playwright-core (se usa el Edge del sistema).
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright-core')
const WEB = 'http://localhost:5258'
// EV_DIR: carpeta de salida (por defecto, la de la ronda 1).
const EV = process.env.EV_DIR ?? 'qa/apollo/03_Evidencias/HU58/R1-adbada1'
mkdirSync(EV, { recursive: true })
const [jsqrPath, axePath] = process.argv.slice(2)
const sec = JSON.parse(readFileSync('qa/apollo/_local/hu58/secrets.json', 'utf8').replace(/^\uFEFF/, ''))
const datos = JSON.parse(readFileSync('qa/apollo/_local/hu58/datos.json', 'utf8'))
const A = datos.andina58.codigo
const INEXISTENTE = '3fe3b588-9ca6-4b09-a379-876fc103eab8'
const resultados = []
const caso = (cp, nombre, pasa, detalle = '') => {
  resultados.push({ cp, nombre, pasa: !!pasa, detalle })
  console.log(`[${pasa ? 'PASA' : 'FALLA'}] ${cp} · ${nombre}${detalle ? ` — ${detalle}` : ''}`)
}
const sensibles = /45815801|DNI|17[,.]5|Nota/i

const b = await chromium.launch({ channel: 'msedge' })
async function contexto(viewport = { width: 1366, height: 768 }, extra = {}) {
  const ctx = await b.newContext({ viewport, locale: 'es-PE', deviceScaleFactor: 2, ...extra })
  const page = await ctx.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  page.on('console', (m) => m.type() === 'error' && errores.push(m.text()))
  return { ctx, page, errores }
}
const texto = (page) => page.locator('main').innerText()

// CP-488 · código en la URL
{
  const { ctx, page, errores } = await contexto()
  await page.goto(`${WEB}/certificados/${A}`)
  await page.getByText('Vigente').waitFor()
  const t = await texto(page)
  await page.screenshot({ path: `${EV}/cp488-verificacion-pc.png`, fullPage: true })
  caso('CP-488', 'Página pública con nombre, capacitación, fecha y estado', /Ana María Quispe Huamán/.test(t) && /Bloqueo y aislamiento/.test(t) && /10 de diciembre de 2026/.test(t) && /Vigente/.test(t), t.replace(/\s+/g, ' ').slice(0, 220))
  caso('CP-493', 'La página pública no muestra DNI ni nota', !sensibles.test(t))
  caso('CP-488', 'Sin errores de consola', errores.length === 0, errores.join(' | '))
  await ctx.close()
}

// CP-490 · formulario (?codigo=) con espacios alrededor
{
  const { ctx, page } = await contexto()
  await page.goto(`${WEB}/certificados`)
  await page.screenshot({ path: `${EV}/cp490-formulario-vacio.png` })
  await page.getByLabel('Código del certificado').fill(`  ${A}  `)
  await page.getByRole('button', { name: 'Verificar' }).click()
  await page.waitForURL(/codigo=/)
  await page.getByText('Vigente').waitFor({ timeout: 10000 }).catch(() => {})
  const t = await texto(page)
  await page.screenshot({ path: `${EV}/cp490-formulario-resultado.png`, fullPage: true })
  caso('CP-490', 'Código escrito en el formulario (con espacios) muestra el mismo resultado', /Ana María Quispe Huamán/.test(t) && /Vigente/.test(t), new URL(page.url()).search.replace(A, '{codigoA}'))
  await ctx.close()
}

// CP-491 · inexistente
{
  const { ctx, page } = await contexto()
  await page.goto(`${WEB}/certificados/${INEXISTENTE}`)
  await page.getByText('Certificado no encontrado', { exact: false }).waitFor()
  const t = await texto(page)
  await page.screenshot({ path: `${EV}/cp491-no-encontrado.png`, fullPage: true })
  const h1 = await page.locator('h1').innerText()
  caso('CP-491', 'Código inexistente muestra «Certificado no encontrado» sin otros datos', /Certificado no encontrado/.test(t) && !/Vigente|Nombre|Capacitación|Fecha/.test(t), `h1="${h1}"`)
  await ctx.close()
}

// CP-492 · bordes en la pantalla
for (const [cod, nombre, archivo] of [
  ['no-es-uuid', 'texto que no es UUID', 'cp492-no-uuid'],
  ['<img src=x onerror=alert(1)>', 'HTML/script en el código', 'cp492-xss'],
  ['x'.repeat(300), '300 caracteres en el formulario', 'cp492-largo'],
]) {
  const { ctx, page, errores } = await contexto()
  let alerta = false
  page.on('dialog', async (d) => { alerta = true; await d.dismiss() })
  await page.goto(`${WEB}/certificados`)
  await page.getByLabel('Código del certificado').fill(cod)
  const valor = await page.getByLabel('Código del certificado').inputValue()
  await page.getByRole('button', { name: 'Verificar' }).click()
  await page.waitForURL(/codigo=/)
  await page.getByText('Certificado no encontrado', { exact: false }).waitFor({ timeout: 10000 }).catch(() => {})
  const t = await texto(page)
  await page.screenshot({ path: `${EV}/${archivo}.png`, fullPage: true })
  caso('CP-492', `Borde en pantalla: ${nombre}`, /Certificado no encontrado/.test(t) && !alerta && errores.filter((e) => !/404/.test(e)).length === 0, `largo aceptado=${valor.length}`)
  await ctx.close()
}

// CP-489 · QR real: documento con sesión → decodificar QR → abrir sin sesión
let urlQr = ''
{
  const { ctx, page } = await contexto()
  await page.goto(`${WEB}/login`)
  await page.getByPlaceholder('mi-empresa').fill('andina58')
  await page.getByPlaceholder('Tu nombre de usuario').fill('trab.qa')
  await page.getByPlaceholder(/Tu contrase/).fill(sec.user)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 })
  await page.goto(`${WEB}/certificados/${A}/documento`)
  const img = page.getByAltText('QR de verificación del certificado')
  await img.waitFor({ timeout: 15000 })
  await page.screenshot({ path: `${EV}/cp489-documento-con-qr.png`, fullPage: true })
  await page.addScriptTag({ content: readFileSync(jsqrPath, 'utf8') })
  urlQr = await page.evaluate(async () => {
    const im = document.querySelector('img[alt="QR de verificación del certificado"]')
    const c = document.createElement('canvas')
    c.width = im.naturalWidth; c.height = im.naturalHeight
    const g = c.getContext('2d'); g.drawImage(im, 0, 0)
    const d = g.getImageData(0, 0, c.width, c.height)
    return window.jsQR(d.data, c.width, c.height)?.data ?? ''
  })
  caso('CP-489', 'El QR del certificado se decodifica y apunta a /certificados/{código}', urlQr === `${WEB}/certificados/${A}`, urlQr.replace(A, '{codigoA}'))
  await ctx.close()
}
{
  const { ctx, page } = await contexto({ width: 390, height: 844 }, { isMobile: true, hasTouch: true })
  await page.goto(urlQr || `${WEB}/certificados/${A}`)
  await page.getByText('Vigente').waitFor()
  const t = await texto(page)
  await page.screenshot({ path: `${EV}/cp489-qr-abierto-movil-sin-sesion.png`, fullPage: true })
  caso('CP-489', 'URL del QR abierta en celular sin sesión muestra los 4 datos y no la nota', /Ana María Quispe Huamán/.test(t) && /Vigente/.test(t) && !sensibles.test(t))
  await ctx.close()
}

// CP-494 · documento sin sesión
{
  const { ctx, page } = await contexto()
  await page.goto(`${WEB}/certificados/${A}/documento`)
  await page.getByRole('heading', { name: /Inicia sesión/ }).waitFor({ timeout: 10000 }).catch(() => {})
  const t = await texto(page)
  await page.screenshot({ path: `${EV}/cp494-documento-sin-sesion.png`, fullPage: true })
  caso('CP-494', '/documento sin sesión pide iniciar sesión y no muestra la nota', /Inicia sesión/.test(t) && !/17[,.]5/.test(t))
  await ctx.close()
}

// CP-496 · móvil 360 px, carga y accesibilidad
{
  const { ctx, page } = await contexto({ width: 360, height: 740 }, { isMobile: true, hasTouch: true })
  await page.route('**/api/certificados/**', async (r) => { await new Promise((s) => setTimeout(s, 1500)); await r.continue() })
  await page.goto(`${WEB}/certificados/${A}`)
  const cargando = await page.getByRole('status').innerText().catch(() => '')
  await page.screenshot({ path: `${EV}/cp496-cargando-movil.png` })
  await page.getByText('Vigente').waitFor()
  await page.screenshot({ path: `${EV}/cp496-verificacion-movil-360.png`, fullPage: true })
  const desborde = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
  // Puede verse el fallback de Suspense (chunk diferido) o el de la consulta: ambos son estado de carga.
  caso('CP-496', 'Estado de carga visible mientras consulta', /Consultando|Cargando certificado/.test(cargando), cargando)
  caso('CP-496', 'Sin desborde horizontal en 360 px', desborde <= 0, `desborde=${desborde}px`)
  await page.addScriptTag({ content: readFileSync(axePath, 'utf8') })
  const axe = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}(${v.impact}):${v.nodes.length}`))
  caso('CP-496', 'Accesibilidad axe WCAG 2 A/AA sin violaciones (verificación)', axe.length === 0, axe.join(', '))
  await page.unroute('**/api/certificados/**')
  await page.goto(`${WEB}/certificados/${INEXISTENTE}`)
  await page.getByText('Certificado no encontrado', { exact: false }).waitFor()
  await page.addScriptTag({ content: readFileSync(axePath, 'utf8') })
  const axe2 = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((v) => `${v.id}(${v.impact}):${v.nodes.length}`))
  await page.screenshot({ path: `${EV}/cp496-no-encontrado-movil.png`, fullPage: true })
  caso('CP-496', 'Accesibilidad axe WCAG 2 A/AA sin violaciones (no encontrado)', axe2.length === 0, axe2.join(', '))
  await ctx.close()
}

await b.close()
const ko = resultados.filter((r) => !r.pasa).length
console.log(`\nResultado: ${resultados.length - ko} pasan, ${ko} fallan, ${resultados.length} en total`)
process.exitCode = ko ? 1 : 0
