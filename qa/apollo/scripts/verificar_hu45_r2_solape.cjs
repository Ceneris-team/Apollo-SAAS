// R2: ¿se puede responder la pregunta del video? Mide por tamaño de pantalla y compara sin las reglas CSS del arreglo de DEF-86.
const { chromium } = require(process.env.PW_CORE)
const fs = require('fs')
const [salida, carpeta] = process.argv.slice(2)
const WEB = 'http://127.0.0.1:5145', id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`
;(async () => {
  const out = []
  const b = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] })
  for (const [w, h, usuario] of [[1366, 768, 'hu45.t2'], [1280, 720, 'hu45.t3'], [1280, 860, 'hu45.t4'], [1920, 1080, 'hu45.t5'], [375, 812, 'hu45.t1']]) {
    for (const sinArreglo of [false, true]) {
      const c = await b.newContext({ viewport: { width: w, height: h }, locale: 'es-PE', ...(w < 500 ? { hasTouch: true, isMobile: true } : {}) })
      const p = await c.newPage()
      await c.route('**/api/capacitaciones/*/capsulas/*/video', (r) => r.fulfill({ json: { capsula: { id: id(509), titulo: 'Video' }, estado: 'LISTO', motivo: null, url: 'http://127.0.0.1:3146/video.mp4', thumbnailUrl: null, tipo: 'video/mp4', inicioSeg: 0, finSeg: 20, expiraEn: null } }))
      await p.goto(`${WEB}/login`)
      await p.getByLabel('Subdominio de la empresa').fill('qa-hu45-a'); await p.locator('#usuario').fill(usuario); await p.locator('input[type=password]').fill(process.env.QA_PASS)
      await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL('**/trabajador')
      await p.goto(`${WEB}/trabajador/capacitaciones/${id(208)}`)
      await p.getByRole('button', { name: 'Abrir módulo' }).click(); await p.locator('video').waitFor(); await p.waitForTimeout(1500)
      if (sinArreglo) await p.evaluate(() => { const limpiar = (g) => { for (let i = g.cssRules.length - 1; i >= 0; i--) { const r = g.cssRules[i]; if (r.selectorText && r.selectorText.includes('.curso-video')) g.deleteRule(i); else if (r.cssRules) limpiar(r) } }; for (const s of document.styleSheets) { try { limpiar(s) } catch {} } })
      await p.locator('video').evaluate((v) => { v.muted = true; return v.play() })
      await p.getByText('¿Hay que usar casco en planta?').first().waitFor({ timeout: 20000 })
      await p.getByText('Verdadero', { exact: true }).first().click({ timeout: 5000 }).catch(() => {})
      await p.waitForTimeout(800)
      const boton = p.getByRole('button', { name: 'Responder' })
      await boton.scrollIntoViewIfNeeded()
      const m = await boton.evaluate((e) => {
        const r = e.getBoundingClientRect(), puntos = []
        for (const fx of [0.15, 0.5, 0.85]) for (const fy of [0.2, 0.5, 0.8]) { const t = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy); puntos.push(t === e || e.contains(t)) }
        return { puntos_libres: puntos.filter(Boolean).length + '/9' }
      })
      await p.screenshot({ path: `${carpeta}/r2-pregunta-${w}x${h}${sinArreglo ? '-sin-css-def86' : ''}.png` })
      out.push({ pantalla: `${w}x${h}`, css_def86: !sinArreglo, ...m })
      await c.close()
    }
  }
  await b.close(); fs.writeFileSync(salida, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out))
})().catch((e) => { console.error(e.message); process.exit(1) })
