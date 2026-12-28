// QA HU-20 R8 · CP-215, CP-1063 y CP-1064: enlace directo sin caché, 4G lento (1,6 Mbps, 150 ms), 375x812 x2, CPU 4x.
// Intercala dev/arreglo y misma pestaña/pestaña nueva para que la carga del equipo afecte igual a todos.
// Args: <salida> [rondas]
import { chromium, login, id, out, join } from './lib.mjs'
import { writeFileSync } from 'node:fs'
const n = +(process.argv[3] ?? 7)
const b = await chromium.launch({ channel: 'msedge' })
const W = { r7: 'http://localhost:4177', r8: 'http://localhost:4179', ensayo: 'http://localhost:4180' }
// Versiones a comparar (6.º argumento); en las vueltas impares se invierte el orden.
const V = (process.argv[6] ?? 'r7,r8').split(',')
const R = {}
// PERFIL_RED=tipico: 4G típico (9 Mbps, 60 ms), el mismo perfil de apps/client/scripts/medir-primera-diapositiva.mjs.
const RED = process.env.PERFIL_RED === 'tipico' ? { offline: false, latency: 60, downloadThroughput: 1125000, uploadThroughput: 187500 } : { offline: false, latency: 150, downloadThroughput: 2e5, uploadThroughput: 93750 }
const ctx = await b.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'es-PE' })
await ctx.addInitScript(() => {
  const F = (window.__f = [])
  let u = ''
  const ver = () => {
    const i = document.querySelector('img[alt="Diapositiva 1 de 12"]')
    const t = i?.complete && i.naturalWidth ? 'IMAGEN' : (document.body?.innerText || 'vacío').replace(/\s+/g, ' ').slice(0, 40)
    if (t !== u) { F.push([Math.round(performance.now()), t]); u = t }
    requestAnimationFrame(ver)
  }
  ver()
})
// La cookie es de localhost: vale para los dos puertos. sessionStorage es por pestaña y origen.
const base = await ctx.newPage()
await login(base, 'hu20.trab.a')
const usuario = await base.evaluate(() => sessionStorage.getItem('apollo-usuario-sesion'))
if (!usuario) throw new Error('sin usuario guardado')
// Sin otra pestaña de la app abierta: consulta notificaciones y compite por renovar la sesión (DEF-235, APO-515).
await base.goto('about:blank')
for (let k = 0; k < n; k++)
  for (const pestana of (process.argv[4] ?? 'misma,nueva,vencida').split(','))
    for (const v of k % 2 ? [...V].reverse() : V) {
      const p = await ctx.newPage(), d = await ctx.newCDPSession(p)
      if (pestana === 'misma') {
        await p.goto(W[v] + '/favicon.svg')
        await p.evaluate((u) => sessionStorage.setItem('apollo-usuario-sesion', u), usuario)
        await p.goto('about:blank')
      }
      // Acceso vencido (más de 5 min): se borra solo esa cookie; la de renovación sigue.
      if (pestana === 'vencida') await ctx.clearCookies({ name: 'apollo_access' })
      await d.send('Network.enable')
      await d.send('Network.clearBrowserCache')
      await d.send('Network.emulateNetworkConditions', RED)
      await d.send('Emulation.setCPUThrottlingRate', { rate: 4 })
      const t0 = Date.now()
      await p.goto(`${W[v]}/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`, { waitUntil: 'commit' })
      const h = await p.waitForFunction(() => { const i = document.querySelector('img[alt="Diapositiva 1 de 12"]'); return i && i.complete && i.naturalWidth > 0 ? Date.now() : null }, null, { timeout: 20000 })
      const x = (R[`${pestana} pestaña · ${v}`] ??= { t: [], fases: [] })
      x.t.push((await h.jsonValue()) - t0)
      if (k === 0 && v === 'r8') await p.screenshot({ path: join(out, `EV-CP-215-R8-${process.env.PERFIL_RED ?? 'lento'}-${pestana}.png`) })
      x.fases.push(await p.evaluate(() => window.__f))
      await p.close()
    }
await b.close()
for (const [k, x] of Object.entries(R)) {
  const s = [...x.t].sort((a, c) => a - c)
  console.log(k.padEnd(26), `mediana ${s[s.length >> 1]} · máx ${s.at(-1)} · bajo 3 s ${s.filter((t) => t < 3000).length}/${s.length} ·`, x.t.join(' / '))
  console.log('   ', JSON.stringify(x.fases.at(-1)))
}
writeFileSync(join(out, `cp215-r8-${process.argv[5] ?? 'serie1'}.json`), JSON.stringify(R, null, 1))
