// QA HT-20 (APO-408) · manipulación desde una sesión real del navegador, como con las herramientas del desarrollador. Datos ficticios.
const { test, expect } = require(process.env.PW_TEST), path = require('path')
const L = require('./qa_ht20_lib.cjs'), { id, real, sql, crearCurso, cap, publicar, sec } = L
const nom = () => test.info().project.name.split(' ')[0].toLowerCase()
const W = { laptop: 't034', iphone: 't035', pixel: 't036' }
const shot = async (p, n) => { await p.waitForTimeout(800); await p.screenshot({ path: path.join(process.env.HT20_SALIDA, `${n}-${nom()}.png`) }) }
let base
test('CP-800 · Sin ver el video no se puede completar el curso (Celular y laptop)', async ({ page }) => {
  base ??= (await sql("select greatest(6000,coalesce(max(right(id::text,12))::bigint,0))::int n from capacitaciones where id::text like '40800000-%'"))[0].n
  const u = W[nom()], c = await crearCurso(++base, { titulo: `Trabajo en altura ${nom()}`, caps: [['video', 1]], evaluacion: 1 })
  await sql('update preguntas set segundo=18 where capsula_id=$1', [cap(c, 1)]); await publicar(c)
  await page.goto('/login'); await page.getByRole('textbox', { name: 'Subdominio de la empresa' }).fill('qa-ht20-a'); await page.getByLabel(/^Usuario/).first().fill(real(u)); await page.getByLabel('Contraseña', { exact: true }).fill(sec.usuario); await page.getByRole('button', { name: 'Ingresar' }).click(); await page.waitForURL((x) => !x.pathname.includes('login'))
  await page.goto('/trabajador/capacitaciones'); await expect(page.getByText(`Trabajo en altura ${nom()}`).first()).toBeVisible(); await shot(page, 'CP-800_antes')
  const [p] = await sql('select id from preguntas where capsula_id=$1', [cap(c, 1)]), [ev] = await sql('select id from preguntas where capacitacion_id=$1 and capsula_id is null', [id(c)])
  const t0 = Date.now()
  const r = await page.evaluate(async ({ curso, capsula, p, ev }) => {
    const h = async (metodo, ruta, json) => { const x = await fetch(`/api/mis-capacitaciones/${curso}${ruta}`, { method: metodo, headers: { 'content-type': 'application/json' }, body: json && JSON.stringify(json) }); return { status: x.status, cuerpo: await x.json() } }
    const respuesta = await h('POST', `/capsulas/${capsula}/preguntas/${p}/respuesta`, { clave: crypto.randomUUID(), opciones: ['v'] })
    const avance = await h('POST', `/capsulas/${capsula}/avance`, { segundo: 20 })
    const m = (await h('GET', '/capsulas')).cuerpo
    await h('POST', '/examen')
    const fin = await h('POST', '/finalizar', { version: m.versionRecorrido, ...(m.intento ? { intento: m.intento } : {}), secciones: [capsula], respuestas: { [ev]: ['v'] } })
    return { respuesta, avance, fin }
  }, { curso: id(c), capsula: cap(c, 1), p: p.id, ev: ev.id })
  const texto = `Segundos transcurridos: ${(Date.now() - t0) / 1000}\nResponder pregunta del segundo 18: ${r.respuesta.status} ${JSON.stringify(r.respuesta.cuerpo)}\nMarcar 20 de 20 s: ${r.avance.status} ${JSON.stringify(r.avance.cuerpo)}\nFinalizar: ${r.fin.status} nota ${r.fin.cuerpo.nota} aprobada ${r.fin.cuerpo.aprobada}`
  console.log(`${nom()}\n${texto}`); await test.info().attach('peticiones desde la consola del navegador', { body: texto, contentType: 'text/plain' })
  await page.goto('/trabajador/progreso'); await expect(page.getByText(`Trabajo en altura ${nom()}`).first()).toBeVisible(); await page.getByText(`Trabajo en altura ${nom()}`).first().scrollIntoViewIfNeeded(); await shot(page, 'CP-800_despues')
  expect(r.respuesta.status, 'aceptó la respuesta sin ver el video').toBeGreaterThanOrEqual(400)
  expect(r.fin.cuerpo.aprobada, 'aprobó el curso sin ver el video').not.toBe(true)
})
