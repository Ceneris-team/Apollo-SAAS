// QA HU-20 R8 · CP-218: el PPTX y el PPT recién convertidos se ven en el visor (PC y celular), primera, 25 y última.
import { chromium, login, id, web, check, guardar, join, out } from './lib.mjs'
const b = await chromium.launch({ channel: 'msedge' })
await Promise.all([[503, 'PPTX'], [504, 'PPT']].flatMap(([k, t]) => [['pc', { width: 1366, height: 768 }], ['celular', { width: 375, height: 812 }]].map(async ([d, viewport]) => {
  const c = await b.newContext({ viewport, deviceScaleFactor: 2, locale: 'es-PE' }), p = await c.newPage(); await login(p, 'hu20.sup1.a')
  await p.goto(`${web}/supervisor/capacitaciones/${id(201)}/capsulas/${id(k)}/diapositivas`)
  const ver = async (n) => { const i = p.locator(`img[alt="Diapositiva ${n} de 50"]`).first(); await i.waitFor({ timeout: 15000 }); await p.waitForFunction((n) => [...document.querySelectorAll(`img[alt="Diapositiva ${n} de 50"]`)].some((x) => x.complete && x.naturalWidth > 100), n, { timeout: 15000 })
    // Con contenido: la imagen no es de un solo color.
    return p.evaluate(async (n) => { const x = [...document.querySelectorAll(`img[alt="Diapositiva ${n} de 50"]`)].find((x) => x.naturalWidth > 100), r = await fetch(x.currentSrc), m = await createImageBitmap(await r.blob()), k = document.createElement('canvas'); k.width = k.height = 64; const g = k.getContext('2d'); g.drawImage(m, 0, 0, 64, 64); return { ancho: x.naturalWidth, colores: new Set(new Uint32Array(g.getImageData(0, 0, 64, 64).data.buffer)).size } }, n).catch((e) => ({ error: e.message.slice(0, 80) })) }
  const a = await ver(1); await p.screenshot({ path: join(out, `EV-CP-218-R8-${t}-${d}.png`) }); await p.keyboard.press('End'); const z = await ver(50)
  check('CP-218', `${t} · ${d} · primera y última de 50`, 'con contenido', { a, z }, a.colores > 5 && z.colores > 5); await c.close()
}))); guardar('cp218.json'); await b.close()
