// QA HU-20 R8 · riesgo 2: con el acceso vencido, dos pestañas a la vez con el enlace directo (DEF-235 de APO-515): ¿el arreglo lo empeora? r7 = 4177, r8 = 4179.
import { chromium, login, id, web, out, join } from './lib.mjs'; import { writeFileSync } from 'node:fs'
const b = await chromium.launch({ channel: 'msedge' }), F = {}
for (let k = 0; k < 10; k++) await Promise.all([['r7', 4177], ['r8', 4179]].map(async ([v, pto]) => {
  const c = await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.trab.a'); await p.goto('about:blank'); await c.clearCookies({ name: 'apollo_access' })
  const u = `http://localhost:${pto}/trabajador/capacitaciones/${id(651)}/capsulas/${id(671)}/diapositivas`, t = [await c.newPage(), await c.newPage()]
  await Promise.all(t.map((x) => x.goto(u).catch(() => 0))); await t[0].waitForTimeout(3500); (F[v] ??= []).push(t.filter((x) => x.url().includes('/login')).length); await c.close()
}))
for (const v in F) console.log(`${v}: intentos con alguna pestaña en el login ${F[v].filter(Boolean).length}/10 · ${F[v].join(' ')}`)
writeFileSync(join(out, 'pestanas.json'), JSON.stringify(F)); await b.close()
