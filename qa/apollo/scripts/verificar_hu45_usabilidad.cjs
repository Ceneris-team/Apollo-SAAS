// QA HU-45 · usabilidad y accesibilidad del reproductor del trabajador (U1–U10) en escritorio (1280) y celular (375).
// Uso: node verificar_hu45_usabilidad.cjs <salida.json> <carpeta_capturas>  (requiere QA_PASS, PW_CORE y la app + API arriba)
const { chromium } = require(process.env.PW_CORE)
const fs = require('fs')
const [salida, carpeta] = process.argv.slice(2)
const WEB = 'http://127.0.0.1:5145', id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`
const out = []
const luz = (c) => { const v = c.match(/[\d.]+/g).slice(0, 3).map(Number).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2] }
async function correr(ancho, alto, etq) {
  const b = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] })
  const c = await b.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-PE', ...(ancho < 500 ? { hasTouch: true, isMobile: true } : {}) })
  const p = await c.newPage()
  await c.route('**/api/capacitaciones/*/capsulas/*/video', (r) => r.fulfill({ json: { capsula: { id: id(502), titulo: 'Video' }, estado: 'LISTO', motivo: null, url: 'http://127.0.0.1:3146/video.mp4', thumbnailUrl: null, tipo: 'video/mp4', inicioSeg: 0, finSeg: 20, expiraEn: null } }))
  await p.goto(`${WEB}/login`)
  await p.getByLabel('Subdominio de la empresa').fill('qa-hu45-a'); await p.locator('#usuario').fill('hu45.t4'); await p.locator('input[type=password]').fill(process.env.QA_PASS)
  await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL('**/trabajador')
  await p.goto(`${WEB}/trabajador/capacitaciones/${id(202)}`)
  await p.getByRole('button', { name: 'Abrir módulo' }).click(); await p.locator('video').waitFor(); await p.waitForTimeout(1500)
  await p.screenshot({ path: `${carpeta}/usabilidad-${etq}-reproductor.png` })
  const r = {}
  r.sinScrollHorizontal = await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  r.videoAria = await p.locator('video').getAttribute('aria-label')
  r.barra = await p.getByRole('progressbar', { name: 'Parte del video que ya viste' }).evaluate((e) => ({ nombre: e.getAttribute('aria-label'), min: e.getAttribute('aria-valuemin'), max: e.getAttribute('aria-valuemax'), actual: e.getAttribute('aria-valuenow') }))
  const nota = p.getByText('Mira el video completo para terminar la sección')
  r.contraste = await nota.evaluate((e) => { const cs = getComputedStyle(e); let f = e, bg; while (f && (!bg || /rgba\(0, 0, 0, 0\)|transparent/.test(bg))) { bg = getComputedStyle(f).backgroundColor; f = f.parentElement } return { color: cs.color, opacidad: cs.opacity, fondo: bg, px: cs.fontSize } })
  r.destinoTactil = await p.locator('video').boundingBox()
  await p.keyboard.press('Tab'); const foco = []
  for (let i = 0; i < 12; i++) { foco.push(await p.evaluate(() => { const e = document.activeElement; return e ? `${e.tagName.toLowerCase()}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : e.textContent ? ':' + e.textContent.trim().slice(0, 22) : ''}` : '' })); await p.keyboard.press('Tab') }
  r.ordenTab = foco
  await p.locator('video').focus(); await p.screenshot({ path: `${carpeta}/usabilidad-${etq}-foco-video.png` })
  await p.locator('video').evaluate((v) => { v.muted = true; return v.play() }); await p.waitForTimeout(3000)
  await p.locator('video').evaluate((v) => { v.currentTime = 15 }); await p.waitForTimeout(700)
  r.aviso = await p.getByText('Solo puedes retroceder a lo que ya viste').evaluate((e) => ({ texto: e.textContent, rol: e.closest('[role]')?.getAttribute('role'), tamano: getComputedStyle(e).fontSize }))
  r.cerrarAviso = await p.getByRole('button', { name: 'Cerrar aviso' }).boundingBox()
  await p.screenshot({ path: `${carpeta}/usabilidad-${etq}-aviso.png` })
  await b.close(); out.push({ vista: etq, ...r })
}
(async () => { await correr(1280, 860, 'escritorio'); await correr(375, 812, 'celular375'); fs.writeFileSync(salida, JSON.stringify(out, null, 1)); console.log(JSON.stringify(out, null, 1)) })()
