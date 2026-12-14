// QA HU-42 · pantallas: resultado del juego con respuesta correcta y explicación (CP-476, CP-479, CP-480, CP-482, CP-485, CP-486).
// Uso: node qa/apollo/scripts/verificar_hu42_navegador.mjs  (cliente :5241 → API :3141, base apollo-qa-hu41)
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const { chromium } = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright-core')
const WEB = 'http://localhost:5241'
const OUT = 'qa/apollo/03_Evidencias/HU42/R1-ae90694/pantallas'
mkdirSync(OUT, { recursive: true })
const sec = JSON.parse(readFileSync('qa/apollo/_local/hu42/secrets.json'))
const d = JSON.parse(readFileSync('qa/apollo/_local/hu42/datos.json'))
const borrador = JSON.parse(readFileSync('qa/apollo/_local/hu41/datos.json')).cursos.borradorAdmin
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-hu41', 'psql', '-U', 'apollo', '-d', 'apollo', '-Atc', q], { encoding: 'utf8' }).trim()
const juegos = (curso) => sql(`select id from capsulas where capacitacion_id='${curso}' and tipo='JUEGO' order by orden`).split('\n')

let fallos = 0
const ok = (cp, nombre, cond, detalle = '') => { if (!cond) fallos++; console.log(`${cond ? 'PASA ' : 'FALLA'} ${cp} · ${nombre}${detalle ? ' · ' + detalle : ''}`) }

const browser = await chromium.launch({ channel: 'msedge' })
async function entrar(usuario, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, locale: 'es-PE', ...extra })
  const page = await ctx.newPage()
  const errores = []
  page.on('pageerror', (e) => errores.push(e.message))
  page.on('response', (r) => r.status() >= 500 && errores.push(`${r.status()} ${new URL(r.url()).pathname}`))
  await page.goto(WEB + '/login')
  await page.getByPlaceholder('mi-empresa').fill('andinaqa')
  await page.getByPlaceholder('Tu nombre de usuario').fill(usuario)
  await page.getByPlaceholder('Tu contraseña').fill(sec.user)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 })
  return { ctx, page, errores }
}
const siguiente = (p) => p.getByRole('button', { name: 'Siguiente', exact: true })
/** Abre el curso y avanza hasta el paso `n` (1 = pantalla inicial). */
async function abrirPaso(p, curso, n) {
  await p.goto(`${WEB}/trabajador/capacitaciones/${curso}/capsulas/${juegos(curso)[0]}/juego`)
  await p.getByText(/^Paso \d+ de \d+$/).waitFor({ timeout: 20000 })
  await p.waitForTimeout(1500)
  const intro = p.getByText('Apagar el equipo', { exact: true })
  if (await intro.isVisible().catch(() => false)) {
    await intro.click()
    await p.getByRole('button', { name: 'Responder' }).click()
    await p.waitForTimeout(1000)
  }
  const actual = async () => Number((await p.getByText(/^Paso \d+ de \d+$/).innerText()).match(/\d+/)[0])
  for (let i = 0; i < 15 && (await actual()) < n; i++) { await siguiente(p).click(); await p.waitForTimeout(1500) }
  for (let i = 0; i < 15 && (await actual()) > n; i++) { await p.getByRole('button', { name: 'Anterior' }).click(); await p.waitForTimeout(1500) }
}
const panelResultado = (p) => p.locator('section[aria-labelledby="resultado-juego"]')

// ---------- 1. PC: jugar verdadero/falso con 2 errores (curso «Con repetir», juego 9 = paso 10)
const capVF = juegos(d.cursos.repetir)[8]
const vf = JSON.parse(sql(`select contenido from juegos_revisiones where capsula_id='${capVF}' and estado='PUBLISHED' order by publicado_en desc limit 1`))
const texto = new Map(vf.data.opciones.map((o) => [o.id, o.texto]))
const plan = Object.fromEntries(vf.data.items.map((it, i) => [it.texto, { correcta: texto.get(it.correctaId), elegir: i === 2 ? texto.get(it.correctaId) : texto.get(it.opcionesIds.find((o) => o !== it.correctaId)), explicacion: it.explanation }]))
const pc = await entrar('trab.qa', { width: 1366, height: 768 })
await abrirPaso(pc.page, d.cursos.repetir, 10)
for (let i = 0; i < vf.data.items.length; i++) {
  const enunciado = await pc.page.locator('fieldset legend').innerText()
  const x = plan[enunciado.trim()]
  await pc.page.locator('fieldset').getByText(x.elegir, { exact: true }).click()
  await pc.page.getByRole('button', { name: 'Confirmar respuesta' }).click()
  await pc.page.waitForTimeout(900)
}
await panelResultado(pc.page).waitFor({ timeout: 10000 })
const res = await panelResultado(pc.page).innerText()
const errados = Object.entries(plan).filter(([, x]) => x.elegir !== x.correcta)
const bien = Object.entries(plan).filter(([, x]) => x.elegir === x.correcta)
const cada = errados.every(([t, x]) => res.includes(t) && res.includes(`Respuesta correcta ${x.correcta}`) && res.includes(`Tu respuesta ${x.elegir}`) && res.includes(x.explicacion))
ok('CP-476', 'V/F en pantalla: cada elemento fallado muestra tu respuesta, la correcta y la explicación', cada, `${errados.length} fallos`)
ok('CP-476', 'El elemento acertado no aparece como fallo', bien.every(([t, x]) => !res.includes(t) && !res.includes(x.explicacion)))
await panelResultado(pc.page).screenshot({ path: `${OUT}/cp476-resultado-vf-pc.png` })
await pc.page.screenshot({ path: `${OUT}/cp479-curso-pc.png` })

// ---------- 2. Recargar y reabrir: el resultado sigue (CP-479)
await pc.page.reload()
await abrirPaso(pc.page, d.cursos.repetir, 10)
const res2 = await panelResultado(pc.page).innerText().catch(() => '')
ok('CP-479', 'Al recargar y volver al juego, el resultado con explicaciones sigue', errados.every(([t, x]) => res2.includes(t) && res2.includes(x.explicacion)))
ok('CP-479', 'Hay botón «Volver a jugar» (curso con repetir)', await pc.page.getByRole('button', { name: 'Volver a jugar' }).isVisible())
await pc.page.screenshot({ path: `${OUT}/cp479-recargado-pc.png` })

// ---------- 3. Contraste del resultado en ambos temas (CP-486, U10)
const contraste = (p) => p.evaluate(() => {
  const rgb = (s) => (s.match(/[\d.]+/g) || []).slice(0, 4).map(Number)
  const lum = ([r, g, b]) => [r, g, b].map((v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4 }).reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0)
  const fondo = (el) => { for (let e = el; e; e = e.parentElement) { const c = rgb(getComputedStyle(e).backgroundColor); if (c.length && (c[3] ?? 1) > 0.5) return c } return [255, 255, 255] }
  const ratio = (el) => { const a = lum(rgb(getComputedStyle(el).color)), b = lum(fondo(el)); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2) }
  const sel = { titulo: '[aria-label="Respuestas para revisar"] h3', tuRespuesta: '.curso-respuesta-incorrecta', correcta: '.curso-respuesta-correcta', explicacion: '[aria-label="Respuestas para revisar"] p', puntaje: 'section[aria-labelledby="resultado-juego"] [role=status]' }
  return Object.fromEntries(Object.entries(sel).map(([k, s]) => [k, document.querySelector(s) ? ratio(document.querySelector(s)) : null]))
})
const oscuro = await contraste(pc.page)
await pc.page.getByRole('button', { name: /tema|claro|oscuro/i }).first().click().catch(() => {})
await pc.page.waitForTimeout(600)
const claro = await contraste(pc.page)
await panelResultado(pc.page).screenshot({ path: `${OUT}/cp486-resultado-tema2.png` })
const minimo = (o) => Math.min(...Object.values(o).filter((v) => v !== null))
ok('CP-486', 'Contraste ≥ 4,5:1 en el resultado (tema por defecto)', minimo(oscuro) >= 4.5, JSON.stringify(oscuro))
ok('CP-486', 'Contraste ≥ 4,5:1 en el resultado (otro tema)', minimo(claro) >= 4.5, JSON.stringify(claro))
ok('CP-479', 'Sin errores de página ni 5xx en PC', pc.errores.length === 0, pc.errores.join(' | '))
await pc.ctx.close()

// ---------- 4. Juego republicado después del intento (CP-480)
const rep = await entrar('trab.qa', { width: 1366, height: 768 })
await abrirPaso(rep.page, d.cursos.sinRepetir, 2)
const lista = await rep.page.locator('ol[aria-label="Posiciones verificadas"] li').allInnerTexts()
const vacios = lista.filter((t) => /·\s+·/.test(t))
ok('CP-480', 'Tras republicar el juego, la lista de posiciones del resultado muestra el texto de cada paso', vacios.length === 0, `${vacios.length} de ${lista.length} posiciones sin texto: ${lista.join(' / ')}`)
await panelResultado(rep.page).screenshot({ path: `${OUT}/cp480-republicado-pc.png` })
await rep.ctx.close()

// ---------- 5. Celular 375 px (CP-486, U8)
const cel = await entrar('trab.qa', { width: 375, height: 812 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 })
await abrirPaso(cel.page, d.cursos.repetir, 10)
await panelResultado(cel.page).scrollIntoViewIfNeeded()
const desborde = await cel.page.evaluate(() => {
  const s = document.querySelector('section[aria-labelledby="resultado-juego"]')
  const r = s.getBoundingClientRect()
  return { ancho: Math.round(r.width), derecha: Math.round(r.right), vista: innerWidth, cortados: [...s.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX !== 'visible').length }
})
ok('CP-486', 'A 375 px el resultado cabe sin cortes ni scroll horizontal', desborde.derecha <= desborde.vista && desborde.cortados === 0, JSON.stringify(desborde))
await cel.page.screenshot({ path: `${OUT}/cp486-resultado-375.png`, fullPage: false })
await panelResultado(cel.page).screenshot({ path: `${OUT}/cp486-resultado-375-panel.png` })
await cel.ctx.close()

// ---------- 6. Autor: explicaciones en «Configurar juego» y vista previa (CP-482, CP-485)
const capB = juegos(borrador)[4] // verdadero/falso de seguridad
const ad = await entrar('admin.qa', { width: 1366, height: 768 })
await ad.page.goto(`${WEB}/admin/capacitaciones/${borrador}/capsulas/${capB}/juego`)
await ad.page.getByLabel('Contenido JSON').waitFor()
const json = await ad.page.getByLabel('Contenido JSON').inputValue()
ok('CP-482', 'El autor ve y puede editar cada explicación en «Configurar juego»', (json.match(/"explanation"/g) || []).length === JSON.parse(json).data.items.length, `${(json.match(/"explanation"/g) || []).length} explicaciones en el JSON`)
await ad.page.screenshot({ path: `${OUT}/cp482-configurar-juego.png` })
// explicación larga (1 200 caracteres) en el 1.er ítem para revisar el diseño
const c = JSON.parse(json)
const larga = 'La explicación larga sirve para revisar el diseño del resultado. '.repeat(19).trim()
c.data.items[0].explanation = larga
await ad.page.getByLabel('Contenido JSON').fill(JSON.stringify(c, null, 2))
await ad.page.getByRole('button', { name: 'Guardar borrador' }).click()
await ad.page.getByRole('status').filter({ hasText: 'Borrador' }).waitFor()
await ad.page.getByRole('button', { name: 'Vista previa' }).click()
await ad.page.locator('fieldset legend').waitFor({ timeout: 15000 })
const n0 = sql('select count(*) from intentos_juego')
const textoB = new Map(c.data.opciones.map((o) => [o.id, o.texto]))
for (let i = 0; i < c.data.items.length; i++) {
  const enunciado = (await ad.page.locator('fieldset legend').innerText()).trim()
  const it = c.data.items.find((x) => x.texto === enunciado)
  await ad.page.locator('fieldset').getByText(textoB.get(it.opcionesIds.find((o) => o !== it.correctaId)), { exact: true }).click()
  await ad.page.getByRole('button', { name: 'Confirmar respuesta' }).click()
  await ad.page.waitForTimeout(700)
}
await panelResultado(ad.page).waitFor()
const resB = await panelResultado(ad.page).innerText()
ok('CP-485', 'La vista previa muestra los fallos con su explicación y no guarda intentos', c.data.items.every((it) => resB.includes(it.explanation)) && sql('select count(*) from intentos_juego') === n0)
const caja = await ad.page.evaluate(() => { const p = document.querySelector('[aria-label="Respuestas para revisar"] p'); return { alto: p.getBoundingClientRect().height, lineas: Math.round(p.getBoundingClientRect().height / parseFloat(getComputedStyle(p).lineHeight)), corta: p.scrollWidth > p.clientWidth } })
ok('CP-486', 'Explicación de 1 200 caracteres: se lee completa, en varias líneas y sin cortes', !caja.corta && caja.lineas > 3, JSON.stringify(caja))
await panelResultado(ad.page).screenshot({ path: `${OUT}/cp486-explicacion-larga.png` })
ok('CP-485', 'Sin errores de página ni 5xx (autor)', ad.errores.length === 0, ad.errores.join(' | '))
await ad.ctx.close()

await browser.close()
console.log(`\n# ${fallos ? fallos + ' verificación(es) fallida(s)' : 'Todas las verificaciones pasan'}`)
process.exit(fallos ? 1 : 0)
