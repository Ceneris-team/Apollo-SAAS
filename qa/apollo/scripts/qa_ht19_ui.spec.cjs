// QA HT-19 (APO-404) · el recorrido real del trabajador deja sus eventos. Requiere la base de qa_ht19_preparar.cjs. Datos ficticios.
const { test, expect } = require(process.env.PW_TEST), path = require('path')
const L = require('./qa_ht19_lib.cjs'), { id, real, sql, crearCurso, cap, publicar, eventos, preguntasDe, nota, sec } = L
const nom = () => test.info().project.name.split(' ')[0].toLowerCase()
let base; const curso = async (o) => { base ??= (await sql('select greatest(3000,max(right(id::text,12))::bigint)::int n from capacitaciones where id::text like \'40400000-%\''))[0].n; const c = await crearCurso(++base, o); await publicar(c); return c }
const shot = async (p, n) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(process.env.HT19_SALIDA, `${n}-${nom()}.png`) }) }
const entrar = async (p, u) => { await p.goto('/login'); await p.getByRole('textbox', { name: 'Subdominio de la empresa' }).fill('qa-ht19-a'); await p.getByLabel(/^Usuario/).first().fill(real(u)); await p.getByLabel('Contraseña', { exact: true }).fill(sec.usuario); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL((x) => !x.pathname.includes('login')) }
const abrir = async (p, c) => { await p.goto(`/trabajador/capacitaciones/${id(c)}`); await p.getByRole('button', { name: 'Abrir módulo' }).first().click(); const d = p.getByRole('dialog'); await expect(d).toBeVisible(); return d }
const sig = (d) => d.getByRole('button', { name: 'Siguiente', exact: true })
const responder = async (d, texto) => { await d.getByText(texto, { exact: true }).first().click(); await d.getByRole('button', { name: 'Responder', exact: true }).click() }
const tabla = async (titulo, e) => { const t = `${titulo}\n` + (e.length ? e.map((x) => [new Date(x.ocurrido_en).toISOString(), x.tipo, 'intento ' + x.numero_intento, x.opciones_elegidas.join(','), 'correcta ' + x.correcta, JSON.stringify(x.datos)].join(' | ')).join('\n') : '(sin eventos)'); console.log(t); await test.info().attach('eventos en la base', { body: t, contentType: 'text/plain' }) }
const W = { laptop: 't021', iphone: 't022', pixel: 't023' }

test('CP-765 · Smoke: el trabajador entra y abre su curso sin errores', async ({ page }) => { const e = []; page.on('pageerror', (x) => e.push(x.message)); const c = await curso({ titulo: 'Smoke HT-19', caps: [['pantalla', 0, 'Introducción']], evaluacion: 1 }); await entrar(page, 't020'); await abrir(page, c); expect(e).toEqual([]) })

test('CP-768 · Cada diapositiva vista queda registrada (Celular y laptop)', async ({ page }) => {
  const u = W[nom()], c = await curso({ titulo: 'Diapositivas de seguridad', caps: [['slides', 5, 'Uso de EPP']], evaluacion: 1 }); await page.route('**/*.webp*', (r) => r.fulfill({ path: path.resolve(__dirname, '../_local/ht19/hoja.webp'), contentType: 'image/webp' }))
  await entrar(page, u); const d = await abrir(page, c), vistas = []
  for (let i = 1; i <= 5; i++) { if (i > 1) { await page.waitForTimeout(1500); await d.getByRole('button', { name: 'Diapositiva siguiente' }).last().click() } await expect(d.getByText(new RegExp(`${i}\\s*(/|de)\\s*5`)).first()).toBeVisible(); vistas.push([i, Date.now()]) }
  await shot(page, 'CP-768_ultima_diapositiva'); await page.waitForTimeout(12000); const e = await eventos(u, c, 'DIAPOSITIVA_VISTA'); await tabla('Vistas: ' + vistas.map(([i, t]) => `${i} (${new Date(t).toISOString()})`).join(', '), e)
  expect([...new Set(e.map((x) => x.datos.diapositiva))]).toEqual([1, 2, 3, 4, 5])
})

test('CP-769 · Ver una pantalla de texto deja un evento (Celular y laptop)', async ({ page }) => {
  const u = W[nom()], c = await curso({ titulo: 'Normas de seguridad', caps: [['pantalla', 0, 'Normas básicas']], evaluacion: 1 }); await entrar(page, u); const d = await abrir(page, c); await expect(d.getByText('Lee y continúa.')).toBeVisible(); await expect(sig(d)).toBeEnabled(); await shot(page, 'CP-769_pantalla_vista'); await sig(d).click(); await page.waitForTimeout(12000)
  const a = (await sql('select capsulas_completadas n from avances_capacitacion where capacitacion_id=$1', [id(c)]))[0], e = await eventos(u, c); await tabla(`Avance guardado: ${a?.n} cápsula completada`, e); expect(a.n).toBe(1); expect(e.length).toBeGreaterThan(0)
})

test('CP-770, CP-771 y CP-778 · Recorrido completo: responde, juega y termina (Celular y laptop)', async ({ page }) => {
  const u = W[nom()], c = await curso({ titulo: 'Bloqueo y etiquetado', caps: [['vf', 2, 'Verdadero o falso'], ['pantalla', 1, 'Repaso']], evaluacion: 1 }); await entrar(page, u); const d = await abrir(page, c)
  for (let i = 0; i < 2; i++) { const t = (await d.locator('legend').innerText()).trim(); await d.getByText(i ? 'Falso' : 'Verdadero', { exact: true }).click(); await d.getByRole('button', { name: 'Confirmar respuesta' }).click(); if (!i) await expect(d.locator('legend')).not.toHaveText(t) }
  await expect(sig(d)).toBeEnabled(); await sig(d).click(); await responder(d, 'Verdadero'); await expect(sig(d)).toBeEnabled(); await sig(d).click(); await responder(d, 'Falso'); await d.getByRole('button', { name: 'Finalizar curso' }).click(); await expect(page.getByText(/ de 20$/)).toBeVisible(); await shot(page, 'CP-778_resultado')
  const e = await eventos(u, c); await tabla('Recorrido completo', e); expect(e.map((x) => x.tipo)).toEqual(['JUEGO_TERMINADO', 'RESPUESTA_PREGUNTA', 'RESPUESTA_PREGUNTA', 'CURSO_CALIFICADO']); expect(await L.recalcular(u, c, e[3].id)).toBe(await nota(u, c))
})

test('CP-775 · Doble clic en «Responder» deja un solo evento', async ({ page }) => { const c = await curso({ titulo: 'Doble clic', caps: [['pantalla', 1, 'Repaso']], evaluacion: 1 }); await entrar(page, 't024'); const d = await abrir(page, c); await d.getByText('Falso', { exact: true }).click(); await d.getByRole('button', { name: 'Responder', exact: true }).dblclick(); await page.waitForTimeout(1500); const e = await eventos('t024', c); await tabla('Doble clic', e); expect(e).toHaveLength(1) })

test('CP-775 · Si se corta la red al responder y reintenta, queda un solo evento por respuesta', async ({ page }) => {
  const c = await curso({ titulo: 'Corte de red', caps: [['pantalla', 1, 'Repaso']], evaluacion: 1 }); await entrar(page, 't025'); const d = await abrir(page, c); let k = 0
  await page.route('**/pantalla/preguntas/*', async (r) => { if (!k++) { await r.fetch(); await r.abort() } else await r.continue() }); await responder(d, 'Falso'); await expect(d.getByRole('alert')).toBeVisible(); await shot(page, 'CP-775_corte_de_red'); await d.getByRole('button', { name: 'Responder', exact: true }).click(); await page.waitForTimeout(1500)
  const e = await eventos('t025', c); await tabla('Una respuesta, con un corte de red', e); expect(e).toHaveLength(1)
})

test('CP-781 · Curso abierto en dos equipos: la nota se puede reconstruir desde las respuestas', async ({ browser }) => {
  const c = await curso({ titulo: 'Dos equipos', caps: [['pantalla', 1, 'Repaso']], evaluacion: 1 }), reglas = { primera: true, 'última': true }, p = await preguntasDe(c), lineas = []
  // t026: primero falla en el equipo A y luego acierta en el B, donde termina. t027: acierta en el B, falla después en el A y termina en el B.
  for (const [u, orden] of [['t026', 'AB'], ['t027', 'BA']]) {
    const x = await browser.newContext(test.info().project.use), A = await x.newPage(), B = await x.newPage(); await entrar(A, u); const eq = { A: await abrir(A, c), B: await abrir(B, c) }
    for (const k of orden) { const d = eq[k], t = k === 'A' ? 'Falso' : 'Verdadero'; await responder(d, t); await expect(sig(d)).toBeEnabled(); await sig(d).click(); await responder(d, t); await (k === 'A' ? A : B).waitForTimeout(800) }
    if (u === 't027') await shot(A, 'CP-781_equipo_A_falla'); await eq.B.getByRole('button', { name: 'Finalizar curso' }).click(); await expect(B.getByText(/ de 20$/)).toBeVisible(); await shot(B, `CP-781_equipo_B_nota_${u}`)
    const e = await eventos(u, c, 'RESPUESTA_PREGUNTA'), reg = await nota(u, c), calc = (f) => (20 * p.filter((q) => f(e.filter((y) => y.pregunta_id === q.id)).correcta).length) / p.length, n = { primera: calc((s) => s[0]), 'última': calc((s) => s.at(-1)) }
    await tabla(`${u} · orden ${orden} · nota registrada ${reg} · con la primera respuesta ${n.primera} · con la última ${n['última']}`, e); lineas.push(`${u}: ${reg} / ${n.primera} / ${n['última']}`); for (const r in reglas) reglas[r] &&= n[r] === reg; await x.close()
  }
  expect(Object.values(reglas).some(Boolean), `ninguna regla (primera o última respuesta) da la nota registrada en los dos casos · registrada / primera / última → ${lineas.join(' · ')}`).toBe(true)
})

test('CP-784 · Exploratoria: la flecha lateral del visor avanza en PC', async ({ page }) => {
  const c = await curso({ titulo: 'Diapositivas de seguridad', caps: [['slides', 5, 'Uso de EPP']], evaluacion: 1 }); await page.route('**/*.webp*', (r) => r.fulfill({ path: path.resolve(__dirname, '../_local/ht19/hoja.webp'), contentType: 'image/webp' })); await entrar(page, 't028'); const d = await abrir(page, c); await page.waitForTimeout(2500)
  const b = d.getByRole('button', { name: 'Diapositiva siguiente' }); await b.first().hover(); await page.mouse.down(); await page.waitForTimeout(80); await page.mouse.up(); await page.waitForTimeout(800); const lateral = await d.getByRole('slider', { name: 'Ir a la diapositiva' }).inputValue(); await shot(page, 'CP-784_flecha_lateral'); await b.last().click(); await page.waitForTimeout(800); const inferior = await d.getByRole('slider', { name: 'Ir a la diapositiva' }).inputValue()
  console.log(`tras la flecha lateral: diapositiva ${lateral} · tras la flecha inferior: ${inferior}`); expect(lateral, 'la flecha lateral no pasó a la diapositiva 2').toBe('2')
})
