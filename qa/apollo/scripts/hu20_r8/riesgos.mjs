// QA HU-20 R8 · riesgos del arreglo: imágenes sin sesión, imagen caída, curso aprobado/otros roles, contraseña por cambiar, sesión vencida.
import { chromium, login, id, web, check, guardar, join, out, PASS } from './lib.mjs'
const b = await chromium.launch({ channel: 'msedge' }), U = (c, k, q = '') => `${web}/trabajador/capacitaciones/${id(c)}/capsulas/${id(k)}/diapositivas${q}`
const nueva = async () => { const c = await b.newContext({ viewport: { width: 375, height: 812 }, locale: 'es-PE' }); return [c, await c.newPage()] }
const oye = (p) => { const L = []; p.on('request', (r) => { if (r.resourceType() === 'image') L.push(r.url().split('?')[0]) }); return L }
const esDia = (u) => /\/render|\d+-\d+\.webp|apollo-qa-hu20/.test(u)
await Promise.all([
  (async () => { const [c, p] = await nueva(), L = oye(p); await p.goto(U(651, 671)); await p.waitForURL(/login/, { timeout: 15000 }).catch(() => 0); await p.waitForTimeout(1500)
    check('Seguridad', 'Sin sesión: va al login sin pedir diapositivas', '/login · 0 diapositivas', `${new URL(p.url()).pathname} · ${L.filter(esDia).length} diapositivas · otras: ${[...new Set(L.map((x) => x.split('/').pop()))].join(', ')}`, /login/.test(p.url()) && !L.some(esDia)); await c.close() })(),
  (async () => { const [c, p] = await nueva(); await login(p, 'hu20.trab.a'); await c.clearCookies(); const L = oye(p); await p.goto(U(651, 671)); await p.waitForURL(/login/, { timeout: 15000 }).catch(() => 0); await p.waitForTimeout(1500); const t = await p.locator('body').innerText()
    check('Seguridad', 'Usuario guardado pero sesión perdida: va al login sin diapositivas ni datos del curso', '/login · 0 diapositivas', `${new URL(p.url()).pathname} · ${L.filter(esDia).length} diapositivas · otras: ${[...new Set(L.map((x) => x.split('/').pop()))].join(', ')} · curso a la vista: ${/HU20 R2/.test(t)}`, /login/.test(p.url()) && !L.some(esDia) && !/HU20 R2/.test(t)); await c.close() })(),
  (async () => { const [c, p] = await nueva(); await login(p, 'hu20.sup1.a'); const L = oye(p); await p.goto(U(651, 671)); await p.waitForTimeout(4000)
    check('Seguridad', 'Supervisor abre el enlace del trabajador', 'no entra al espacio del trabajador', `${new URL(p.url()).pathname.slice(0, 60)} · ${L.filter(esDia).length} diapositivas`, !p.url().includes('/trabajador/')); await p.screenshot({ path: join(out, 'EV-HU20-R8-otro-rol.png') }); await c.close() })(),
  (async () => { const [c, p] = await nueva(); await login(p, 'hu20.trab.a'); await p.route((u) => /\d+-\d+\.webp/.test(u.pathname), (r) => r.abort()); const t = Date.now(); await p.goto(U(651, 671)); let f = null
    while (Date.now() - t < 12000) { const x = await p.locator('body').innerText(); if (/contenido del curso|módulo 1/i.test(x)) { f = Date.now() - t; break } await p.waitForTimeout(100) }
    await p.waitForTimeout(1500); await p.screenshot({ path: join(out, 'EV-HU20-R8-imagen-caida.png') }); check('Riesgo 3', 'Si la diapositiva no carga, el curso aparece igual', 'antes de 6 s', f === null ? 'no aparece en 12 s' : `aparece a los ${f} ms`, f !== null && f < 6000); await c.close() })(),
  (async () => { const [c, p] = await nueva(); await login(p, 'hu20.trab.a'); await p.goto(U(651, 671, '?consulta=1')); const ok = await p.waitForFunction(() => [...document.querySelectorAll('img[alt^="Diapositiva "]')].some((x) => x.naturalWidth > 0), null, { timeout: 12000 }).then(() => 1, () => 0); check('Riesgo 4', 'Enlace con ?consulta=1 (página propia)', 'abre la diapositiva', ok ? 'abre' : 'no abre', !!ok); await c.close() })(),
])
guardar('riesgos.json'); await b.close()
