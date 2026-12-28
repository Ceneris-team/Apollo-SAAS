// QA HU-20 R8 · CP-998: zoom nítido en la primera y la última página de un PDF largo, en pantallas densas. Args: <salida> <capsula> <paginas>
import { chromium, login, id, web, check, guardar, join, out } from './lib.mjs'
const k = +process.argv[3], N = +process.argv[4], b = await chromium.launch({ channel: 'msedge' })
await Promise.all([['laptop-x2', 1440, 900, 2], ['monitor-x1.5', 2560, 1440, 1.5], ['celular-x3', 375, 812, 3]].map(async ([d, w, h, dpr]) => {
  const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dpr, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.sup1.a')
  await p.goto(`${web}/supervisor/capacitaciones/${id(201)}/capsulas/${id(k)}/diapositivas`)
  for (const n of [1, N]) {
    if (n > 1) await p.keyboard.press('End')
    const lista = () => p.waitForFunction((a) => [...document.querySelectorAll(`img[alt="${a}"]`)].some((x) => x.closest('div.absolute.overflow-hidden') && x.complete && x.naturalWidth > 100), `Diapositiva ${n} de ${N}`, { timeout: 20000 })
    await lista(); await p.waitForTimeout(500)
    const med = () => p.evaluate((a) => { const x = [...document.querySelectorAll(`img[alt="${a}"]`)].filter((x) => x.closest('div.absolute.overflow-hidden')).sort((q, r) => r.naturalWidth - q.naturalWidth)[0], r = x.getBoundingClientRect(); return { px: x.naturalWidth, caja: Math.round(r.width), relacion: +(x.naturalWidth / (r.width * devicePixelRatio)).toFixed(2) } }, `Diapositiva ${n} de ${N}`)
    const a = await med(); for (let i = 0; i < 12; i++) { await p.keyboard.press('+'); await p.waitForTimeout(120) } await p.waitForTimeout(2500); const z = await med()
    // Arrastra hasta la esquina superior izquierda, donde está el texto de 5 a 16 px.
    const v = await p.evaluate(() => { const r = document.querySelector('.visor-diapositivas img[alt^="Diapositiva "]').closest('div.absolute.overflow-hidden').parentElement.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
    for (let i = 0; i < 6; i++) { await p.mouse.move(v.x - 80, v.y - 50); await p.mouse.down(); await p.mouse.move(v.x + 90, v.y + 60, { steps: 5 }); await p.mouse.move(v.x + 400, v.y + 200, { steps: 5 }); await p.mouse.up() }
    await p.waitForTimeout(500)
    await p.screenshot({ path: join(out, `EV-CP-998-R8-${N}-${d}-pagina-${n}.png`) })
    check('CP-998', `${d} · página ${n} de ${N} · ampliar al máximo`, 'amplía y relación ≥ 0,98', `${a.caja} → ${z.caja} px (${Math.round(z.caja / a.caja * 100)} %) · imagen ${z.px} px · relación ${z.relacion}`, z.caja > a.caja * 1.05 && z.relacion >= 0.98)
    await p.keyboard.press('0')
  } await c.close()
})); guardar(`cp998-${N}.json`); await b.close()
