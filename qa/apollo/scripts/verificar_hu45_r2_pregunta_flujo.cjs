// R2: responder la pregunta del video y cerrar el curso (DEF-88); encuadre con preguntas y aviso sin red a 1366×768 y 1280×860 (DEF-86); primer reporte perdido.
const { chromium } = require(process.env.PW_CORE)
const fs = require('fs')
const [salida, carpeta, modo] = process.argv.slice(2)
const WEB = 'http://127.0.0.1:5145', id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`
const video = (cap, fin) => (r) => r.fulfill({ json: { capsula: { id: id(cap), titulo: 'Video' }, estado: 'LISTO', motivo: null, url: 'http://127.0.0.1:3146/video.mp4', thumbnailUrl: null, tipo: 'video/mp4', inicioSeg: 0, finSeg: fin, expiraEn: null } })
async function abrir(b, w, h, usuario, curso, cap, fin) {
  const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'es-PE' })
  const p = await c.newPage()
  await c.route('**/api/capacitaciones/*/capsulas/*/video', video(cap, fin))
  await p.goto(`${WEB}/login`)
  await p.getByLabel('Subdominio de la empresa').fill('qa-hu45-a'); await p.locator('#usuario').fill(usuario); await p.locator('input[type=password]').fill(process.env.QA_PASS)
  await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL('**/trabajador')
  await p.goto(`${WEB}/trabajador/capacitaciones/${id(curso)}`)
  await p.getByRole('button', { name: 'Abrir módulo' }).click(); await p.locator('video').waitFor(); await p.waitForTimeout(1500)
  return { c, p }
}
const medir = (p) => p.evaluate(() => {
  const vh = window.innerHeight, v = document.querySelector('video').getBoundingClientRect()
  const barra = document.querySelector('[role=progressbar][aria-label="Parte del video que ya viste"]')?.getBoundingClientRect()
  const s = document.querySelector('.curso-contenido')
  return { alto: vh, video: [Math.round(v.top), Math.round(v.bottom), Math.round(v.width), Math.round(v.height)], barra_bottom: barra ? Math.round(barra.bottom) : null, scroll_px: s ? s.scrollHeight - s.clientHeight : null }
})
;(async () => {
  const res = {}
  const b = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] })
  for (const [etq, w, h] of [['1366x768', 1366, 768], ['1280x860', 1280, 860]]) {
    const { c, p } = await abrir(b, w, h, 'hu45.t1', 208, 509, 20)
    res[`conPregunta_${etq}_inicio`] = await medir(p)
    await p.screenshot({ path: `${carpeta}/r2-${etq}-con-preguntas.png` })
    await p.locator('video').evaluate((v) => { v.muted = true; return v.play() })
    await p.getByText('¿Hay que usar casco en planta?').first().waitFor({ timeout: 20000 })
    res[`conPregunta_${etq}_abierta`] = await medir(p)
    await p.screenshot({ path: `${carpeta}/r2-${etq}-pregunta-abierta.png` })
    if (etq === '1280x860') {
      await p.getByText('Verdadero', { exact: true }).first().click()
      await p.getByRole('button', { name: /Responder|Comprobar|Enviar|Confirmar/ }).first().click()
      await p.waitForTimeout(1500)
      await p.screenshot({ path: `${carpeta}/r2-pregunta-respondida.png` })
      const seguir = p.getByRole('button', { name: /Continuar|Seguir/ }).first()
      if (await seguir.count()) await seguir.click()
      await p.locator('video').evaluate((v) => v.play()).catch(() => {})
      await p.getByText('Video completo', { exact: true }).waitFor({ timeout: 60000 })
      res.videoCompleto = true
      await p.getByRole('button', { name: /Finalizar curso/ }).click()
      await p.getByText(/Nota|aprobaste|Aprobado|constancia/i).first().waitFor({ timeout: 20000 })
      res.cursoFinalizado = true
      await p.screenshot({ path: `${carpeta}/r2-pregunta-curso-finalizado.png` })
    }
    await c.close()
  }
  // aviso «sin conexión» a 1366×768
  {
    const { c, p } = await abrir(b, 1366, 768, 'hu45.t2', 201, 501, 70)
    await p.locator('video').evaluate((v) => { v.muted = true; return v.play() })
    await p.waitForTimeout(3000); await c.setOffline(true)
    await p.getByText('Pausamos el video porque no se pudo guardar tu avance').waitFor({ timeout: 60000 })
    res.sinRed_1366x768 = await medir(p)
    res.sinRed_1366x768.aviso_bottom = Math.round((await p.getByText('Pausamos el video porque no se pudo guardar tu avance').boundingBox()).y + 20)
    await p.screenshot({ path: `${carpeta}/r2-1366x768-sin-red.png` }); await c.close()
  }
  // riesgo APO-409: el reporte que arranca el reloj se pierde
  {
    const { c, p } = await abrir(b, 1280, 860, 'hu45.t3', 203, 503, 600)
    let primero = true; const reportes = []
    await c.route('**/api/mis-capacitaciones/*/capsulas/*/avance', (r) => { if (r.request().method() === 'POST' && primero) { primero = false; reportes.push('perdido'); return r.abort() } return r.continue() })
    p.on('response', async (r) => { if (r.url().endsWith('/avance') && r.request().method() === 'POST') reportes.push(`${r.request().postData()} -> ${r.status()}`) })
    await p.locator('video').evaluate((v) => { v.muted = true; return v.play() })
    await p.waitForTimeout(13000)
    res.primerReportePerdido = { reportes, t: await p.locator('video').evaluate((v) => Math.round(v.currentTime * 10) / 10), aviso: await p.locator('[role=status]').allInnerTexts() }
    await p.screenshot({ path: `${carpeta}/r2-primer-reporte-perdido.png` })
    await p.waitForTimeout(12000)
    res.primerReportePerdido.despues = { t: await p.locator('video').evaluate((v) => Math.round(v.currentTime * 10) / 10), reportes: reportes.slice() }
    await c.close()
  }
  await b.close(); fs.writeFileSync(salida, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res))
})().catch((e) => { console.error(e.message); process.exit(1) })
