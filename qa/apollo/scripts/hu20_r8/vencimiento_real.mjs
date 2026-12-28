// QA HU-20 R8 · CP-1064: vencimiento real del acceso (sin borrar nada): entra, espera más de 5 minutos con la app cerrada y abre el enlace directo en 4G lento.
import { chromium, login, id, web, out, join } from './lib.mjs'; import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ channel: 'msedge' }), F = []
const C = await Promise.all([0, 1, 2].map(async () => { const c = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a'); await p.goto('about:blank'); return c }))
await new Promise((r) => setTimeout(r, 5.3 * 60e3))
for (const c of C) { const hay = (await c.cookies()).map((x) => x.name), p = await c.newPage(), d = await c.newCDPSession(p); await d.send('Network.enable'); await d.send('Network.clearBrowserCache'); await d.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: 2e5, uploadThroughput: 93750 }); await d.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  const S = []; p.on('response', (r) => { if (/auth|diapositivas\?/.test(r.url())) S.push(`${Date.now() - t0} ${r.status()} ${new URL(r.url()).pathname.split('/').pop()}`) })
  const t0 = Date.now(); await p.goto(`${web}/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`, { waitUntil: 'commit' }); const h = await p.waitForFunction(() => { const i = document.querySelector('img[alt="Diapositiva 1 de 12"]'); return i?.complete && i.naturalWidth > 0 ? Date.now() : null }, null, { timeout: 20000 })
  const x = `primera diapositiva ${(await h.jsonValue()) - t0} ms · cookies al abrir: ${hay.join(', ')} · ${S.join(' | ')}`; F.push(x); console.log(x); await c.close() }
writeFileSync(join(out, 'vencimiento-real.log'), F.join('\n')); await b.close()
