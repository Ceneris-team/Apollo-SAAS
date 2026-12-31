// QA HU-20 · CP-998 en apollo-dev: crea (si falta) la cápsula «QA HU-20 PDF 320» y mide el zoom de la primera y la última página en tres pantallas.
// Cuenta de prueba por variables de entorno (QA_SUB, QA_USUARIO, QA_CLAVE); no se guardan.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('playwright')
const base = 'https://apollo-dev.ceneris.com', curso = '/supervisor/capacitaciones/7f37c4fb-780f-43c6-953e-07aeb3b44cd5', T = 'QA HU-20 PDF 320', N = 320
const dir = new URL('.', import.meta.url).pathname.slice(1), b = await chromium.launch({ channel: 'msedge' }), R = []
try {
  const c0 = await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-PE' }), p0 = await c0.newPage()
  await p0.goto(base + '/login'); await p0.getByLabel('Subdominio de la empresa').fill(process.env.QA_SUB); await p0.getByLabel('Usuario', { exact: true }).fill(process.env.QA_USUARIO)
  await p0.locator('input[type=password]').fill(process.env.QA_CLAVE); await p0.getByRole('button', { name: 'Ingresar' }).click(); await p0.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 }); await p0.waitForTimeout(1000)
  let lista; p0.on('response', async (r) => { if (/\/capsulas$/.test(new URL(r.url()).pathname) && r.ok()) lista = await r.json().catch(() => lista) })
  const buscar = () => { const x = []; JSON.stringify(lista, (k, v) => { if (v && typeof v === 'object' && v.titulo === T && v.id) x.push(v.id); return v }); return x[0] }
  await p0.goto(base + curso + '/capsulas'); await p0.waitForLoadState('networkidle'); let k = buscar()
  if (!k) {
    await p0.getByRole('button', { name: /nueva cápsula/i }).first().click(); await p0.getByRole('button', { name: /diapositivas|pdf/i }).filter({ hasText: /archivo/ }).first().click()
    await p0.locator('#capsula-titulo').fill(T); await p0.locator('#capsula-material').selectOption({ label: 'QA_HU20_320.pdf' })
    await p0.locator('form:has(#capsula-titulo)').evaluate((f) => f.requestSubmit()); await p0.locator('#capsula-titulo').waitFor({ state: 'detached', timeout: 15000 })
    await p0.goto(base + curso + '/capsulas'); await p0.waitForLoadState('networkidle'); k = buscar(); console.log('cápsula creada', !!k)
  }
  if (!k) throw new Error('sin cápsula: ' + (await p0.locator('main').innerText()).slice(0, 400))
  // Una pantalla a la vez y en la misma sesión: la renovación de sesión no admite usarla en paralelo.
  for (const [d, width, height, deviceScaleFactor] of [['laptop-x2', 1440, 900, 2], ['monitor-x1.5', 2560, 1440, 1.5], ['celular-x3', 375, 812, 3]]) {
    const p = await c0.newPage(), s = await c0.newCDPSession(p); await s.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile: false })
    await p.goto(`${base}${curso}/capsulas/${k}/diapositivas`)
    for (const n of [1, N]) {
      const alt = `Diapositiva ${n} de ${N}`; if (n > 1) await p.keyboard.press('End')
      await p.waitForFunction((a) => [...document.querySelectorAll(`img[alt="${a}"]`)].some((x) => x.closest('div.absolute.overflow-hidden') && x.complete && x.naturalWidth > 100), alt, { timeout: 25000 }); await p.waitForTimeout(600)
      const med = () => p.evaluate((a) => { const x = [...document.querySelectorAll(`img[alt="${a}"]`)].filter((x) => x.closest('div.absolute.overflow-hidden')).sort((q, r) => r.naturalWidth - q.naturalWidth)[0], r = x.getBoundingClientRect(); return { px: x.naturalWidth, caja: Math.round(r.width), dpr: devicePixelRatio, relacion: +(x.naturalWidth / (r.width * devicePixelRatio)).toFixed(2) } }, alt)
      const a = await med(); for (let i = 0; i < 12; i++) { await p.keyboard.press('+'); await p.waitForTimeout(120) } await p.waitForTimeout(3500); const z = await med()
      const o = { pantalla: d, pagina: n, antes: a, ampliada: z, ok: z.caja > a.caja * 1.05 && z.relacion >= 0.98 }; R.push(o)
      console.log(o.ok ? 'OK  ' : 'FAIL', `CP-998 · ${d} · página ${n} de ${N} · ${a.caja} → ${z.caja} px (${Math.round(z.caja / a.caja * 100)} %) · imagen ${z.px} px · relación ${z.relacion}`)
      if (n === N) { await s.send('Page.captureScreenshot', { format: 'png' }).then((x) => writeFileSync(`${dir}aws-11-320-${d}-ultima.png`, Buffer.from(x.data, 'base64'))) }
      await p.keyboard.press('0'); await p.waitForTimeout(300)
    }
    await p.close()
  }
  writeFileSync(dir + 'cp998-zoom-320.json', JSON.stringify(R, null, 2)); console.log('FIN')
} finally { await b.close() }
