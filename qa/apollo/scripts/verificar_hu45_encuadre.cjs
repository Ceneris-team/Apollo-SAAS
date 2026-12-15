// QA HU-45 · usabilidad (U8): ¿cabe el reproductor y sus controles en pantallas de laptop y celular? Curso 202 (video 20 s), trabajador hu45.t4.
const { chromium } = require(process.env.PW_CORE)
const fs = require('fs')
const [salida, carpeta] = process.argv.slice(2)
const WEB = 'http://127.0.0.1:5145', id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`
;(async () => {
  const out = []
  const b = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] })
  for (const [etq, w, h] of [['1366x768', 1366, 768], ['1280x860', 1280, 860], ['1920x1080', 1920, 1080], ['375x812', 375, 812]]) {
    const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'es-PE', ...(w < 500 ? { hasTouch: true, isMobile: true } : {}) })
    const p = await c.newPage()
    await c.route('**/api/capacitaciones/*/capsulas/*/video', (r) => r.fulfill({ json: { capsula: { id: id(502), titulo: 'Video' }, estado: 'LISTO', motivo: null, url: 'http://127.0.0.1:3146/video.mp4', thumbnailUrl: null, tipo: 'video/mp4', inicioSeg: 0, finSeg: 20, expiraEn: null } }))
    await p.goto(`${WEB}/login`)
    await p.getByLabel('Subdominio de la empresa').fill('qa-hu45-a'); await p.locator('#usuario').fill('hu45.t4'); await p.locator('input[type=password]').fill(process.env.QA_PASS)
    await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL('**/trabajador')
    await p.goto(`${WEB}/trabajador/capacitaciones/${id(202)}`)
    await p.getByRole('button', { name: 'Abrir módulo' }).click(); await p.locator('video').waitFor(); await p.waitForTimeout(1500)
    const r = await p.evaluate(() => {
      const v = document.querySelector('video'), bb = v.getBoundingClientRect(), vh = window.innerHeight
      let e = v.parentElement, scroller = null
      while (e) { const o = getComputedStyle(e).overflowY; if ((o === 'auto' || o === 'scroll') && e.scrollHeight > e.clientHeight + 1) { scroller = e; break } e = e.parentElement }
      const barra = document.querySelector('[role=progressbar][aria-label="Parte del video que ya viste"]')?.getBoundingClientRect()
      return { alto_viewport: vh, video_top: Math.round(bb.top), video_bottom: Math.round(bb.bottom), video_oculto_px: Math.max(0, Math.round(bb.bottom - vh)), contenedor_con_scroll: !!scroller, scroll_recorrido_px: scroller ? scroller.scrollHeight - scroller.clientHeight : 0, barra_avance_visible: !!barra && barra.bottom <= vh }
    })
    await p.screenshot({ path: `${carpeta}/encuadre-${etq}.png` })
    out.push({ pantalla: etq, ...r }); await c.close()
  }
  await b.close(); fs.writeFileSync(salida, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1))
})()
