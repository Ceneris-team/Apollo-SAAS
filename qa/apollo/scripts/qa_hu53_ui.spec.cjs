// QA HU-53 (APO-243) · evaluación final en la app real: trabajador (laptop, iPhone y Android) y configuración del administrador. Datos ficticios.
const { test, expect } = require(process.env.PW_TEST), path = require('path'), fs = require('fs')
const L = require('./qa_hu53_lib.cjs'), { id, sql, crearCurso, publicar, cantidad, sec } = L
const nom = () => test.info().project.name.split(' ')[0].toLowerCase()
const W = { laptop: 't031', iphone: 't032', pixel: 't033' }
const shot = async (p, n, o) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(process.env.HU53_SALIDA, `${n}-${nom()}.png`), ...o }) }
async function entrar(p, u) { await p.goto('/login'); await p.getByRole('textbox', { name: 'Subdominio de la empresa' }).fill('qa-hu53-a'); await p.getByLabel(/^Usuario/).first().fill(u); await p.getByLabel('Contraseña', { exact: true }).fill(sec.usuario); await p.getByRole('button', { name: 'Ingresar' }).click(); await p.waitForURL((x) => !x.pathname.includes('login')) }
const BANCO = ['¿A partir de qué altura se exige sistema anticaídas?', '¿Qué se revisa en el arnés antes de usarlo?', 'El arnés con costuras rotas se puede usar una vez más', '¿Quién autoriza el permiso de trabajo en altura?', '¿Dónde se ancla la línea de vida?', 'Con viento fuerte se suspende el trabajo en altura', '¿Qué hacer si un compañero queda suspendido?', '¿Cada cuánto se inspecciona la línea de vida?', 'La escalera se coloca con tres puntos de contacto', '¿Qué señal delimita la zona de caída de objetos?']
const UNICA = JSON.stringify([{ id: 'v', texto: 'La opción que indica el procedimiento de trabajo en altura de la empresa', correcta: true }, { id: 'f', texto: 'La que decida cada trabajador', correcta: false }, { id: 'g', texto: 'Ninguna de las anteriores', correcta: false }])
const MULT = JSON.stringify([{ id: 'v', texto: 'Costuras y correas', correcta: true }, { id: 'w', texto: 'Argollas y hebillas', correcta: true }, { id: 'f', texto: 'El color', correcta: false }])
/** Curso con 2 módulos y un banco realista; cada llamada usa un número nuevo. */
async function nuevo(titulo, k, banco = 10, o = {}) {
  await sql('delete from asignaciones_trabajador where usuario_id=$1', [L.uid(W[nom()])]) // solo el curso de esta prueba
  const [{ n }] = await sql(`select greatest(20000,coalesce(max(right(id::text,12))::bigint,0))::int n from capacitaciones where id::text like '24300000-%'`)
  const c = n + 1 + ['laptop', 'iphone', 'pixel'].indexOf(nom()); await crearCurso(c, { titulo, caps: [['pantalla', 1, 'Riesgos de caída'], ['pantalla', 0, 'Uso del arnés']], evaluacion: banco, min: 20, intentos: 3, ...o })
  const ps = await sql('select id from preguntas where capacitacion_id=$1 and capsula_id is null order by orden', [id(c)])
  for (const [i, p] of ps.entries()) await sql(`update preguntas set enunciado=$1, tipo=$2::"TipoPregunta", opciones=$3 where id=$4`, [BANCO[i], ...(i === 1 ? ['OPCION_MULTIPLE', MULT] : [2, 5, 8].includes(i) ? ['VERDADERO_FALSO', JSON.stringify([{ id: 'v', texto: 'Verdadero', correcta: true }, { id: 'f', texto: 'Falso', correcta: false }])] : ['OPCION_UNICA', UNICA]), p.id])
  if (k) await cantidad(c, k); if (!o.borrador) await publicar(c); return c
}
const dlg = (p) => p.getByRole('dialog'), ev = (p) => p.getByRole('region', { name: 'Evaluación final' })
const irCurso = async (p, t) => { await p.goto('/trabajador/capacitaciones'); await p.getByRole('article').filter({ hasText: t }).last().getByRole('button').first().click(); await expect(p.getByRole('button', { name: /Abrir módulo|Continuar curso/ }).first()).toBeVisible() }
const modulo = async (p) => { await p.getByRole('button', { name: /Abrir módulo|Continuar curso/ }).first().click(); await expect(dlg(p)).toBeVisible() }
const sig = (p) => dlg(p).getByRole('button', { name: 'Siguiente', exact: true })
/** Completa los módulos en pantalla y llega a la evaluación. */
async function llegar(p) { await dlg(p).getByRole('radio').first().check(); await dlg(p).getByRole('button', { name: 'Responder' }).click(); await sig(p).click(); await expect(dlg(p).getByRole('heading', { name: 'Uso del arnés' })).toBeVisible(); await sig(p).click(); await expect(ev(p).getByText(/Pregunta 1 de/)).toBeVisible() }
const enun = (p) => ev(p).getByRole('heading', { level: 3 }).innerText()
async function responder(p, falla = true) { const t = await enun(p), g = ev(p).getByRole('group'); await (falla ? g.getByText(/^(Falso|El color|La que decida cada trabajador)$/) : g.getByText(/^(Verdadero|La opción que)/)).first().click(); return t }
async function rendir(p) { const total = Number((await ev(p).getByText(/Pregunta \d+ de/).innerText()).match(/de (\d+)/)[1]), r = []; for (let i = 0; i < total; i++) { await expect(ev(p).getByText(`Pregunta ${i + 1} de ${total}`)).toBeVisible(); r.push(await responder(p)); if (i < total - 1) await ev(p).getByRole('button', { name: 'Siguiente pregunta' }).click() } return r }
const nota = (n, t) => { console.log(`[${nom()}] ${n}: ${t}`); return test.info().attach(n, { body: t, contentType: 'text/plain' }) }

test('CP-801, CP-806 y CP-810 · Completa módulos, rinde, recarga y repite con otras preguntas (Celular y laptop)', async ({ page }) => {
  const t = `Trabajo en altura ${nom()}`, c = await nuevo(t, 4), err = []; page.on('pageerror', (e) => err.push(e.message)); await entrar(page, W[nom()]); await irCurso(page, t)
  if (nom() === 'laptop') await expect(page.getByText('Se desbloquea al completar los 2 módulos').first()).toBeVisible(); await shot(page, 'CP-801_bloqueada')
  await modulo(page); await expect(sig(page)).toBeDisabled(); await llegar(page); await expect(ev(page).getByText('Pregunta 1 de 4')).toBeVisible(); await shot(page, 'CP-801_evaluacion')
  const una = await responder(page); await ev(page).getByRole('button', { name: 'Siguiente pregunta' }).click(); const dos = await enun(page)
  await page.waitForTimeout(6000); await page.reload(); if (!(await dlg(page).count())) await modulo(page).catch(() => {}); await expect(ev(page)).toBeVisible(); await expect(ev(page).getByText('Pregunta 2 de 4')).toBeVisible(); expect(await enun(page)).toBe(dos); await shot(page, 'CP-810_recarga')
  const resto = []; for (let i = 1; i < 4; i++) { resto.push(await responder(page)); if (i < 3) await ev(page).getByRole('button', { name: 'Siguiente pregunta' }).click() } const a = [una, ...resto]
  await dlg(page).getByRole('button', { name: 'Finalizar curso' }).click(); await expect(dlg(page).getByText('Curso completado')).toBeVisible(); await shot(page, 'CP-806_resultado')
  await dlg(page).getByRole('button', { name: 'Empezar un nuevo intento' }).click(); await expect(dlg(page).getByRole('heading', { name: 'Riesgos de caída' })).toBeVisible(); await llegar(page); const b = await rendir(page); await shot(page, 'CP-806_intento2')
  await nota('CP-806', `banco 10, 4 por intento\nIntento 1: ${a.join(' | ')}\nIntento 2: ${b.join(' | ')}\nRepetidas: ${a.filter((x) => b.includes(x)).length}`); expect(a.filter((x) => b.includes(x))).toEqual([]); expect(err).toEqual([])
})
test('CP-807 · Con la configuración por defecto, el intento nuevo trae preguntas distintas (Celular y laptop)', async ({ page }) => {
  const t = `Arnés y línea de vida ${nom()}`; await nuevo(t, null, 4); await entrar(page, W[nom()]); await irCurso(page, t); await modulo(page); await llegar(page); await shot(page, 'CP-807_intento1'); const a = await rendir(page)
  await dlg(page).getByRole('button', { name: 'Finalizar curso' }).click(); await dlg(page).getByRole('button', { name: 'Empezar un nuevo intento' }).click(); await expect(dlg(page).getByRole('heading', { name: 'Riesgos de caída' })).toBeVisible(); await llegar(page); await shot(page, 'CP-807_intento2'); const b = await rendir(page)
  await nota('CP-807', `«Preguntas por intento» vacío, banco de 4\nIntento 1: ${a.join(' | ')}\nIntento 2: ${b.join(' | ')}\nRepetidas: ${a.filter((x) => b.includes(x)).length} de ${a.length}`); expect(a.filter((x) => b.includes(x)), 'preguntas que ya salieron en el intento anterior').toEqual([])
})
test('CP-804 · Con las diapositivas sin ver, la sesión del navegador no obtiene las preguntas', async ({ page }) => {
  const t = 'Bloqueo y etiquetado'; const c = await nuevo(t, 3); await entrar(page, W[nom()]); await irCurso(page, t); await expect(page.getByText('Se desbloquea al completar los 2 módulos').first()).toBeVisible(); await shot(page, 'CP-804_bloqueada')
  const r = await page.evaluate(async (c) => { const x = await fetch(`/api/mis-capacitaciones/${c}/examen`, { method: 'POST' }); return { status: x.status, cuerpo: await x.json() } }, id(c))
  await nota('CP-804', `Pantalla: 0 de 2 módulos, evaluación bloqueada\nPOST /examen: ${r.status}\n${(r.cuerpo.preguntas ?? []).map((q, i) => `${i + 1}. ${q.enunciado}`).join('\n') || r.cuerpo.message}`); expect(r.status, 'entregó las preguntas con 0 de 2 módulos completos').toBe(409)
})
test('CP-817 y CP-819 · El administrador configura «Preguntas por intento»', async ({ page }) => {
  const t = 'Espacios confinados', c = await nuevo(t, null, 4, { borrador: true }); await entrar(page, 'admin.a'); await page.goto('/admin/evaluacion'); await expect(page.getByRole('heading', { name: 'Evaluación', level: 1 })).toBeVisible()
  const campo = page.locator(`#preguntas-${id(c)}`), f = page.locator('form').filter({ has: campo }); await campo.scrollIntoViewIfNeeded(); await expect(campo).toHaveValue(''); await shot(page, 'CP-817_config')
  await campo.fill('0'); await f.getByRole('button', { name: 'Guardar evaluación' }).click(); await nota('CP-817 valor 0', await campo.evaluate((e) => e.validationMessage)); expect(await campo.evaluate((e) => e.validity.valid)).toBe(false)
  await campo.fill('3'); await f.getByRole('button', { name: 'Guardar evaluación' }).click(); await expect(f.getByText('Evaluación guardada.')).toBeVisible()
  await campo.fill('50'); await f.getByRole('button', { name: 'Guardar evaluación' }).click(); await expect(f.getByText('Evaluación guardada.')).toBeVisible(); const x = await f.innerText(); await shot(page, 'CP-817_banco-corto'); await nota('CP-817 · 50 por intento con banco de 4', x)
  expect((await sql('select preguntas_evaluacion q from capacitaciones where id=$1', [id(c)]))[0].q).toBe(50)
})
test('CP-819 · Teclado, foco y reglas de accesibilidad (axe) en la evaluación', async ({ page }) => {
  const t = 'Manejo defensivo'; await nuevo(t, 3); await entrar(page, W[nom()]); await irCurso(page, t); await modulo(page); await llegar(page)
  await page.addScriptTag({ content: fs.readFileSync(process.env.AXE, 'utf8') }); const v = await page.evaluate(async () => (await window.axe.run('[role=dialog]', { runOnly: ['wcag2a', 'wcag2aa'] })).violations.map((x) => `${x.id} (${x.impact}): ${x.nodes.length} · ${x.nodes[0].target} · ${x.nodes[0].any[0]?.message ?? ''}`))
  const rec = []; for (let i = 0; i < 25; i++) { await page.keyboard.press('Tab'); const a = await page.evaluate(() => { const e = document.activeElement; return e.tagName + ' ' + (e.type ?? '') + ' ' + (e.closest('label')?.innerText ?? e.innerText ?? '').slice(0, 30) }); rec.push(a); if (/^INPUT/.test(a)) break }
  const llega = /^INPUT/.test(rec.at(-1)); if (llega) { await page.keyboard.press('Space'); await shot(page, 'CP-819_foco'); } const puede = await ev(page).getByRole('button', { name: 'Siguiente pregunta' }).isEnabled()
  await nota('CP-819', `axe: ${v.length ? v.join('\n') : 'sin incumplimientos'}\nTab hasta la opción: ${rec.length} pasos; Espacio responde: ${puede}`); expect.soft(v).toEqual([]); expect(llega && puede).toBe(true)
})
test('CP-820 · Exploratoria: corte de red, dos pestañas, cerrar a mitad y vista previa', async ({ page, context }) => {
  const t = 'Izaje de cargas', c = await nuevo(t, 4); await entrar(page, W[nom()]); await irCurso(page, t); await modulo(page); await page.route('**/examen', (r) => r.abort()); await dlg(page).getByRole('radio').first().check(); await dlg(page).getByRole('button', { name: 'Responder' }).click(); await sig(page).click(); await sig(page).click()
  await expect(dlg(page).getByRole('alert')).toBeVisible(); await shot(page, 'CP-820_sin-red'); await nota('CP-820 sin red', await dlg(page).getByRole('alert').innerText()); await page.unroute('**/examen'); await dlg(page).getByRole('button', { name: 'Reintentar' }).click(); await expect(ev(page).getByText('Pregunta 1 de 4')).toBeVisible()
  const a = await responder(page); await page.waitForTimeout(6000); const otra = await context.newPage(); await irCurso(otra, t); await modulo(otra); await shot(otra, 'CP-820_segunda-pestana'); await nota('CP-820 segunda pestaña abre en', await dlg(otra).getByText(/Sección \d+ de/).innerText()); await dlg(otra).getByRole('button', { name: /Evaluación final/ }).first().click(); await expect(ev(otra)).toBeVisible(); await nota('CP-820 segunda pestaña', await ev(otra).getByText(/Pregunta \d+ de/).innerText())
  await rendir(otra).catch(() => {}); await page.bringToFront(); const ctx = await page.context().browser().newContext({ baseURL: 'http://localhost:5253', viewport: { width: 1366, height: 768 } }), ad = await ctx.newPage(); await entrar(ad, 'admin.a')
  const pr = await ad.evaluate(async (c) => (await fetch(`/api/capacitaciones/${c}/practica`)).status, id(c)); await nota('CP-820 práctica del administrador', String(pr)); await ctx.close(); expect(pr).toBe(200)
})
