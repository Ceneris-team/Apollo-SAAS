// QA HU-20 · CP-1243 (DEF-283), CP-222 y CP-223 en apollo-dev: flechas laterales con clic real, arrastre y zoom en la cápsula PPTX de 50.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('playwright')
const base = 'https://apollo-dev.ceneris.com', curso = '/supervisor/capacitaciones/7f37c4fb-780f-43c6-953e-07aeb3b44cd5', dir = new URL('.', import.meta.url).pathname.slice(1)
const b = await chromium.launch({ channel: 'msedge' }), R = [], check = (cp, t, v, ok) => { R.push({ cp, t, v, ok }); console.log(ok ? 'OK  ' : 'FAIL', `${cp} · ${t} → ${v}`) }
try {
  const p = await (await b.newContext({ viewport: { width: 1366, height: 768 }, locale: 'es-PE' })).newPage(); let lista
  p.on('response', async (r) => { if (/\/capsulas$/.test(new URL(r.url()).pathname) && r.ok()) lista = await r.json().catch(() => lista) })
  await p.goto(base + '/login'); await p.getByLabel('Subdominio de la empresa').fill(process.env.QA_SUB); await p.getByLabel('Usuario', { exact: true }).fill(process.env.QA_USUARIO)
  await p.locator('input[type=password]').fill(process.env.QA_CLAVE); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 }); await p.waitForTimeout(1000)
  await p.goto(base + curso + '/capsulas'); await p.waitForLoadState('networkidle'); let k; JSON.stringify(lista, (q, v) => { if (v?.titulo === 'QA HU-20 PPTX 50') k = v.id; return v })
  await p.goto(`${base}${curso}/capsulas/${k}/diapositivas`)
  const est = () => p.evaluate(() => { const g = [...document.querySelectorAll('.visor-diapositivas img[alt^="Diapositiva "]')].filter((x) => x.closest('div.absolute.overflow-hidden') && x.naturalWidth).sort((q, r) => r.naturalWidth - q.naturalWidth)[0], r = g?.getBoundingClientRect(); return { n: +(document.querySelector('.visor-diapositivas').innerText.match(/(\d+)\s*\/\s*50/)?.[1] ?? 0), caja: Math.round(r?.width ?? 0), x: Math.round(r?.x ?? 0), px: g?.naturalWidth ?? 0 } })
  await p.waitForFunction(() => [...document.querySelectorAll('img[alt="Diapositiva 1 de 50"]')].some((x) => x.naturalWidth > 100), null, { timeout: 25000 }); await p.waitForTimeout(800)
  const caja = await p.locator('.visor-diapositivas').evaluate((v) => { const e = v.querySelector('img[alt^="Diapositiva "]').closest('div.absolute.overflow-hidden').parentElement.getBoundingClientRect(); return { x: e.x, y: e.y, w: e.width, h: e.height } })
  const lateral = async (lado) => { const bs = await p.locator('.visor-diapositivas button').all(); for (const q of bs) { const r = await q.boundingBox(); if (r && r.y > caja.y + caja.h * 0.25 && r.y + r.height < caja.y + caja.h * 0.75 && (lado > 0 ? r.x > caja.x + caja.w * 0.7 : r.x < caja.x + caja.w * 0.3)) return { x: r.x + r.width / 2, y: r.y + r.height / 2 } } throw new Error('sin flecha lateral') }
  const d = await lateral(1), i0 = await est()
  await p.mouse.click(d.x, d.y); await p.waitForTimeout(700); const a = await est(); check('CP-1243', 'clic en la flecha lateral derecha', `${i0.n} → ${a.n}`, a.n === i0.n + 1); await p.screenshot({ path: dir + 'aws-12-flecha-lateral.png' })
  const iz = await lateral(-1); await p.mouse.click(iz.x, iz.y); await p.waitForTimeout(700); const c = await est(); check('CP-1243', 'clic en la flecha lateral izquierda', `${a.n} → ${c.n}`, c.n === a.n - 1)
  await p.mouse.dblclick(d.x, d.y); await p.waitForTimeout(900); const e = await est(); check('CP-1243', 'doble clic en la flecha: avanza dos y no amplía', `${c.n} → ${e.n} · ancho ${c.caja} → ${e.caja} px`, e.n === c.n + 2 && Math.abs(e.caja - c.caja) < 3)
  for (let i = 0; i < 12; i++) { await p.keyboard.press('+'); await p.waitForTimeout(100) } await p.waitForTimeout(2500); const z = await est(); check('CP-223', 'zoom máximo en PC', `${e.caja} → ${z.caja} px · imagen ${z.px} px · relación ${(z.px / z.caja).toFixed(2)}`, z.caja > e.caja * 4.9 && z.px / z.caja >= 0.98)
  const m = { x: caja.x + caja.w / 2, y: caja.y + caja.h / 2 }; await p.mouse.move(m.x, m.y); await p.mouse.down(); await p.mouse.move(m.x + 150, m.y, { steps: 6 }); await p.mouse.up(); await p.waitForTimeout(400); const w = await est(); check('CP-222', 'arrastrar la imagen ampliada', `se movió ${w.x - z.x} px`, Math.abs(w.x - z.x) > 50 && w.n === z.n)
  writeFileSync(dir + 'cp1243-flecha.json', JSON.stringify(R, null, 2)); console.log('FIN')
} finally { await b.close() }
