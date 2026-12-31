// QA HU-20 · CA1 en apollo-dev con 4G SIMULADO (no es 4G real). Abre Edge, espera a que la persona inicie sesión
// y mide desde el toque en «Vista previa» hasta la primera diapositiva, sin caché. Celular 375x812 x2, CPU 4x.
// Mismos perfiles que CP-214 (ronda 8). No lee ni guarda credenciales.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('playwright')
const base = 'https://apollo-dev.ceneris.com', ruta = '/supervisor/capacitaciones/7f37c4fb-780f-43c6-953e-07aeb3b44cd5/recorrido', dir = new URL('.', import.meta.url).pathname.slice(1)
const REDES = { '4G lento (1,6 Mbps, 150 ms)': [150, 2e5, 93750], '4G típico (9 Mbps, 60 ms)': [60, 1125000, 187500] }
const b = await chromium.launch({ channel: 'msedge', headless: false, args: ['--disable-backgrounding-occluded-windows', '--disable-renderer-backgrounding', '--disable-features=CalculateNativeWinOcclusion'] })
try {
  const c = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-PE' }), p = await c.newPage()
  await p.goto(base + ruta); await p.waitForURL(/\/login/, { timeout: 30000 }); console.log('ESPERANDO INICIO DE SESION')
  // Cuenta de prueba por variables de entorno (QA_SUB, QA_USUARIO, QA_CLAVE); sin ellas, entra la persona.
  if (process.env.QA_CLAVE) {
    await p.getByLabel('Subdominio de la empresa').fill(process.env.QA_SUB); await p.getByLabel('Usuario', { exact: true }).fill(process.env.QA_USUARIO)
    await p.locator('input[type=password]').fill(process.env.QA_CLAVE); await p.getByRole('button', { name: 'Ingresar' }).click()
    await p.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 }).catch(async () => { throw new Error('No entró: ' + (await p.locator('[role=alert]').allInnerTexts()).join(' | ')) })
  }
  await p.waitForURL((u) => u.origin === base && !u.pathname.includes('/login'), { timeout: 15 * 60000 }); console.log('SESION INICIADA'); await p.waitForTimeout(2500)
  const d = await c.newCDPSession(p); await d.send('Network.enable')
  const red = ([l, x, y]) => d.send('Network.emulateNetworkConditions', { offline: false, latency: l, downloadThroughput: x, uploadThroughput: y })
  const salida = {}
  for (const [nombre, r] of Object.entries(REDES)) {
    const T = []
    for (let i = 0; i < 7; i++) {
      await red([0, -1, -1]); await d.send('Emulation.setCPUThrottlingRate', { rate: 1 }); await p.goto(base + ruta)
      const v = p.getByRole('button', { name: 'Vista previa', exact: true }); await v.waitFor({ timeout: 20000 }); await p.waitForLoadState('networkidle')
      await p.evaluate(() => { window.t0 = 0; addEventListener('click', (e) => { window.t0 ||= e.timeStamp }, true) })
      await d.send('Network.clearBrowserCache'); await red(r); await d.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      await v.tap()
      const h = await p.waitForFunction(() => { const m = performance.getEntriesByName('apollo:primera-diapositiva')[0], g = document.querySelector('img[alt="Diapositiva 1 de 50"]'); return m && window.t0 && g?.complete && g.naturalWidth ? { ms: Math.round(m.startTime - window.t0), px: g.naturalWidth, deRed: performance.getEntriesByType('resource').some((x) => /\/1-\d+\.webp/.test(x.name) && x.startTime >= window.t0) } : null }, null, { timeout: 30000 })
      const o = await h.jsonValue(); T.push(o); console.log(nombre, i + 1, JSON.stringify(o))
      if (i === 6) await p.screenshot({ path: `${dir}aws-09-4g-simulado-${nombre.includes('lento') ? 'lento' : 'tipico'}.png` })
    }
    const s = T.map((x) => x.ms).sort((a, z) => a - z); salida[nombre] = { intentos: T, mediana: s[3], maximo: s[6], bajo3s: s.filter((x) => x < 3000).length }
    console.log('RESULTADO', nombre, `${salida[nombre].bajo3s} de 7 bajo 3000 ms · mediana ${s[3]} · máximo ${s[6]}`)
  }
  writeFileSync(dir + 'ca1-4g-simulado.json', JSON.stringify({ fecha: new Date().toISOString(), web: '02eb60dc', nota: '4G simulado en Edge; no es 4G real', ...salida }, null, 2)); console.log('FIN')
} finally { await b.close() }
