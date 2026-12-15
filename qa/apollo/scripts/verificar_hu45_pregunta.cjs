// QA HU-45 · riesgo 3: curso con una pregunta anclada al video (curso 208, pregunta en el segundo 8).
// ¿El trabajador ve la pregunta en el video? ¿Puede cerrar el curso? Uso: node verificar_hu45_pregunta.cjs <salida.json> <carpeta_capturas>
const { chromium } = require(process.env.PW_CORE)
const fs = require('fs')
const [salida, carpeta] = process.argv.slice(2)
const WEB = 'http://127.0.0.1:5145', API = 'http://127.0.0.1:3145/api', id = (n) => `45450000-0000-4000-8000-${String(n).padStart(12, '0')}`
;(async () => {
  const res = {}
  const b = await chromium.launch({ channel: 'msedge', args: ['--autoplay-policy=no-user-gesture-required'] })
  const c = await b.newContext({ viewport: { width: 1280, height: 860 }, locale: 'es-PE' })
  const p = await c.newPage()
  await c.route('**/api/capacitaciones/*/capsulas/*/video', (r) => r.fulfill({ json: { capsula: { id: id(509), titulo: 'Video con pregunta' }, estado: 'LISTO', motivo: null, url: 'http://127.0.0.1:3146/video.mp4', thumbnailUrl: null, tipo: 'video/mp4', inicioSeg: 0, finSeg: 20, expiraEn: null } }))
  await p.goto(`${WEB}/login`)
  await p.getByLabel('Subdominio de la empresa').fill('qa-hu45-a'); await p.locator('#usuario').fill('hu45.t1'); await p.locator('input[type=password]').fill(process.env.QA_PASS)
  await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL('**/trabajador')
  await p.goto(`${WEB}/trabajador/capacitaciones/${id(208)}`)
  res.textoCurso = await p.getByText('Se detendrá en algunos momentos para hacerte preguntas').count()
  await p.getByRole('button', { name: 'Abrir módulo' }).click(); await p.locator('video').waitFor(); await p.waitForTimeout(1500)
  await p.locator('video').evaluate((v) => { v.muted = true; return v.play() })
  await p.waitForTimeout(12000)
  res.video = await p.locator('video').evaluate((v) => ({ t: Math.round(v.currentTime * 10) / 10, pausado: v.paused }))
  res.preguntaVisible = await p.getByText('¿Hay que usar casco en planta?').count()
  await p.screenshot({ path: `${carpeta}/pregunta-anclada-segundo12.png` })
  // Cierre del curso por API: el video se valida a mano y se intenta finalizar sin responder (no hay dónde responder).
  const login = await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ usuario: 'hu45.t1', password: process.env.QA_PASS, subdominio: 'qa-hu45-a' }) })
  const cookie = login.headers.getSetCookie().map((x) => x.split(';')[0]).filter((x) => x.startsWith('apollo_')).join('; ')
  const h = { Cookie: cookie, 'Content-Type': 'application/json' }
  const rec = await (await fetch(`${API}/mis-capacitaciones/${id(208)}/capsulas`, { headers: h })).json()
  res.recorrido = { version: rec.versionRecorrido, preguntasSueltas: rec.preguntasSueltas ?? 0, capsulas: rec.capsulas?.length }
  let max = res.video.t, av, n = 0
  do { av = await fetch(`${API}/mis-capacitaciones/${id(208)}/capsulas/${id(509)}/avance`, { method: 'POST', headers: h, body: JSON.stringify({ segundo: Math.min(20, max + 2) }) }); const cu = await av.clone().json(); max = cu.segundoMaximo ?? max; n++; if (cu.completada) break } while (n < 40 && av.status === 200)
  res.rafaga = { llamadas: n, maximo: max }
  res.avance = { status: av.status, cuerpo: await av.json() }
  const fin = await fetch(`${API}/mis-capacitaciones/${id(208)}/finalizar`, { method: 'POST', headers: h, body: JSON.stringify({ version: rec.versionRecorrido, secciones: [id(509)], respuestas: {} }) })
  res.finalizar = { status: fin.status, cuerpo: await fin.json() }
  await b.close(); fs.writeFileSync(salida, JSON.stringify(res, null, 1)); console.log(JSON.stringify(res, null, 1))
})()
