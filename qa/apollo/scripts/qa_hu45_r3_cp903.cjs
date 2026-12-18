const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const { chromium } = require(process.env.PW_CORE)
const root = 'http://127.0.0.1:5145'
const id = (n) => '45450000-0000-4000-8000-' + String(n).padStart(12, '0')
const [phase, out] = process.argv.slice(2)
const fixtures = {
  main: [[1366, 768, 'hu45.t2'], [1280, 720, 'hu45.t3']],
  smoke: [[1366, 768, 'hu45.t1']],
  sanity: [[1366, 768, 'hu45.t1']],
  regression: [[1280, 860, 'hu45.t4']],
}

async function run(browser, [width, height, user]) {
  const label = width + 'x' + height
  const page = await browser.newPage({ viewport: { width, height }, locale: 'es-PE' })
  const video = page.locator('video')
  try {
    await page.route('**/api/capacitaciones/*/capsulas/*/video', (route) =>
      route.fulfill({ json: { capsula: { id: id(509), titulo: 'Video' },
        estado: 'LISTO', motivo: null, url: 'http://127.0.0.1:3146/video.mp4',
        thumbnailUrl: null, tipo: 'video/mp4', inicioSeg: 0, finSeg: 20, expiraEn: null } }))
    await page.goto(root + '/login')
    await page.getByLabel('Subdominio de la empresa').fill('qa-hu45-a')
    await page.locator('#usuario').fill(user)
    await page.locator('input[type=password]').fill(process.env.QA_PASS)
    await page.getByRole('button', { name: 'Ingresar' }).click()
    await page.waitForURL('**/trabajador', { timeout: 15000 })
    await page.goto(root + '/trabajador/capacitaciones/' + id(208))
    await page.getByRole('button', { name: 'Abrir módulo' }).click()
    await video.waitFor()
    await page.waitForFunction(() => document.querySelector('video')?.readyState >= 1)
    if (phase === 'smoke') return { label, openedCourse: true, loadedVideo: true }

    const layout = await page.evaluate(() => {
      const video = document.querySelector('video').getBoundingClientRect()
      const bar = document.querySelector('[role=progressbar][aria-label="Parte del video que ya viste"]').getBoundingClientRect()
      const content = document.querySelector('.curso-contenido')
      return { visible: video.height > 0 && video.top >= 0 && bar.bottom <= innerHeight, scroll: content.scrollHeight - content.clientHeight, videoBottom: Math.round(video.bottom), barBottom: Math.round(bar.bottom) }
    })
    assert(layout.visible, JSON.stringify(layout))
    if (phase !== 'sanity') await page.screenshot({ path: path.join(out, phase + '-' + label + '-video-y-avance.png') })
    await video.evaluate((v) => { v.muted = true; return v.play() })
    const result = { label, layoutBeforeQuestion: layout }
    if (phase === 'regression') {
      await page.waitForFunction(() => document.querySelector('video').currentTime >= 2)
      await video.evaluate((v) => { v.currentTime = 17 })
      await page.getByText('Solo puedes retroceder a lo que ya viste').waitFor({ timeout: 5000 })
      const time = await video.evaluate((v) => v.currentTime)
      assert(time < 8, 'El video adelantó hasta ' + time)
      result.seek = { attemptedSeconds: 17, actualSeconds: time }
      await page.screenshot({ path: path.join(out, 'regression-' + label + '-adelanto-bloqueado.png') })
      await page.getByRole('button', { name: 'Cerrar aviso' }).click()
    }
    await page.getByText('¿Hay que usar casco en planta?', { exact: true }).waitFor({ timeout: 20000 })
    const button = page.getByRole('button', { name: 'Responder', exact: true })
    assert(await button.isDisabled(), 'Responder debe requerir una opción')
    const paused = await video.evaluate((v) => ({ paused: v.paused, time: v.currentTime }))
    assert(paused.paused && Math.abs(paused.time - 8) < 1, JSON.stringify(paused))
    await page.getByText('Verdadero', { exact: true }).click({ timeout: 5000 })
    assert(await button.isEnabled())
    if (phase === 'sanity') return { ...result, paused, needsSelection: true, enabledAfterSelection: true }

    const click = await button.evaluate((el) => {
      const bounds = el.getBoundingClientRect()
      const overlay = document.querySelector('.curso-video-pregunta')
      const visible = bounds.left >= 0 && bounds.top >= 0 && bounds.right <= innerWidth && bounds.bottom <= innerHeight
      let hitPoints = 0
      for (const u of [0.15, 0.5, 0.85]) {
        for (const v of [0.2, 0.5, 0.8]) {
          const target = document.elementFromPoint(bounds.left + bounds.width * u, bounds.top + bounds.height * v)
          if (el.contains(target)) hitPoints++
        }
      }
      return { x: bounds.left + bounds.width / 2, y: bounds.top + bounds.height / 2, visible, hitPoints, position: getComputedStyle(overlay).position }
    })
    await page.screenshot({ path: path.join(out, phase + '-' + label + '-antes.png') })
    assert(click.visible && click.hitPoints === 9, JSON.stringify(click))
    assert.equal(click.position, phase === 'regression' ? 'absolute' : 'static')
    const [response] = await Promise.all([
      page.waitForResponse((r) => r.request().method() === 'POST' && r.url().endsWith('/respuesta'), { timeout: 8000 }),
      page.mouse.click(click.x, click.y),
    ])
    assert(response.ok(), 'POST respuesta: ' + response.status())
    await page.getByText('¡Correcto!', { exact: true }).waitFor({ timeout: 8000 })
    await page.screenshot({ path: path.join(out, phase + '-' + label + '-despues.png') })
    await page.getByRole('button', { name: 'Continuar el video' }).click()
    await page.waitForFunction(() => document.querySelector('video').currentTime > 8.25)
    return { ...result, paused, click, answerStatus: response.status(), feedback: '¡Correcto!', resumed: true }
  } catch (error) {
    await page.screenshot({ path: path.join(out, phase + '-' + label + '-error.png') }).catch(() => {})
    return { label, error: error.message }
  } finally {
    await page.close()
  }
}

;(async () => {
  fs.mkdirSync(out, { recursive: true })
  const browser = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] })
  try {
    const results = await Promise.all(fixtures[phase].map((fixture) => run(browser, fixture)))
    console.log(JSON.stringify(results, null, 2))
    fs.writeFileSync(path.join(out, phase + '.json'), JSON.stringify(results, null, 2))
    if (results.some((item) => item.error)) process.exitCode = 1
  } finally {
    await browser.close()
  }
})().catch((error) => { console.error(error.message); process.exitCode = 1 })

