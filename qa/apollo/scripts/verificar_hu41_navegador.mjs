// QA HU-41 · pantallas (CP-459 a CP-466, CP-471). API :3141, web :5241.
// Uso: node qa/apollo/scripts/verificar_hu41_navegador.mjs <carpeta de evidencias>
import { mkdirSync } from 'node:fs'
import { chromium, entrar, juegos, datos, sql, WEB } from './hu41_navegador_lib.mjs'

const EV = process.argv[2]
mkdirSync(EV, { recursive: true })
const { borradorAdmin, borradorSuper } = datos.cursos
let fallos = 0
const ok = (cp, nombre, cond, detalle = '') => { if (!cond) fallos++; console.log(`${cond ? 'PASA ' : 'FALLA'} ${cp} · ${nombre}${detalle ? ' · ' + detalle : ''}`) }
const tablas = () => sql("select tablename from pg_tables where schemaname='public' and tablename not in ('sesiones','intentos_login','_prisma_migrations') order by 1").split('\n')
const foto = () => Object.fromEntries(tablas().map((t) => [t, sql(`select count(*) || ':' || coalesce(md5(string_agg(x::text, '|' order by x::text)),'') from "${t}" x`)]))
const antes = foto()

async function jugar(page, plantilla) {
  const act = page.getByRole('region', { name: 'Actividad interactiva' })
  await act.waitFor()
  const fin = act.getByRole('region', { name: 'Resultado' })
  if (plantilla === 'drag_drop_blocks') await act.getByRole('button', { name: 'Verificar orden' }).click()
  else if (plantilla === 'document_viewer') {
    for (let i = 0; i < 6 && !(await fin.isVisible()); i++) {
      const sig = act.getByRole('button', { name: 'Siguiente' })
      if (await sig.isEnabled().catch(() => false)) await sig.click()
      await page.waitForTimeout(700)
    }
  } else if (plantilla === 'classify_blocks' || plantilla === 'match_pairs') {
    const piezas = act.getByRole('list', { name: plantilla === 'classify_blocks' ? 'Tarjetas' : 'Piezas', exact: true })
    await piezas.getByRole('button').first().waitFor()
    const nombres = (await piezas.getByRole('button').evaluateAll((bs) => bs.map((b) => b.getAttribute('aria-label') || b.textContent.trim()))).filter((n) => !n.startsWith('Arrastrar'))
    const destinos = act.getByRole('list', { name: plantilla === 'classify_blocks' ? 'Columnas' : 'Opciones', exact: true })
    for (const [i, n] of nombres.entries()) {
      await act.getByRole('button', { name: n, exact: true }).first().click()
      const d = destinos.locator('button:enabled')
      await d.nth(plantilla === 'match_pairs' ? i % (await d.count()) : i % 2).click()
    }
    await act.getByRole('button', { name: /^Comprobar/ }).click()
  } else {
    for (let i = 0; i < 12 && !(await fin.isVisible()); i++) {
      const radio = act.getByRole('radio').first()
      if (!(await radio.isVisible().catch(() => false))) { await page.waitForTimeout(500); continue }
      await radio.check()
      await act.getByRole('button', { name: 'Confirmar respuesta' }).click()
      await page.waitForTimeout(300)
    }
  }
  await fin.waitFor({ timeout: 15000 })
  return (await fin.getByRole('status').first().textContent())?.trim()
}
const desborde = (page) =>
  page.evaluate(() => {
    const d = document.querySelector('[role=dialog]')
    const fuera = [...d.querySelectorAll('button, input, p, h2, h3, label')]
      .filter((e) => { const r = e.getBoundingClientRect(); return r.width > 0 && (r.right > innerWidth + 1 || r.left < -1) })
      .map((e) => (e.getAttribute('aria-label') || e.textContent).trim().slice(0, 40))
    return { fuera: fuera.slice(0, 5), scroll: document.documentElement.scrollWidth - innerWidth }
  })

const browser = await chromium.launch({ channel: 'msedge' })
const vistas = [
  { nombre: 'PC', viewport: { width: 1366, height: 768 }, extra: {} },
  { nombre: 'celular', viewport: { width: 375, height: 812 }, extra: { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } },
]
const unicos = [...new Map(juegos(borradorAdmin).map((j) => [j.plantilla, j])).values()]
const todos = { escrituras: [], errores: [] }
for (const v of vistas) {
  const { ctx, page, registro } = await entrar(browser, 'admin.qa', v.viewport, v.extra)
  for (const j of unicos) {
    const cp = v.nombre === 'PC' ? 'CP-459' : 'CP-460'
    try {
      await page.goto(`${WEB}/admin/capacitaciones/${borradorAdmin}/capsulas/${j.id}/juego`)
      const boton = page.getByRole('button', { name: 'Vista previa', exact: true })
      await boton.waitFor()
      if (v.nombre === 'PC' && j.plantilla === 'drag_drop_blocks') await page.screenshot({ path: `${EV}/editor-boton-vista-previa.png` })
      await boton.click()
      await page.getByRole('dialog').waitFor()
      await page.waitForTimeout(1200)
      if (v.nombre === 'celular') await page.screenshot({ path: `${EV}/celular-${j.plantilla}.png` })
      const res = await jugar(page, j.plantilla)
      await page.waitForTimeout(600)
      await page.screenshot({ path: `${EV}/${v.nombre}-${j.plantilla}-resultado.png` })
      const d = await desborde(page)
      ok(cp, `${v.nombre} · ${j.plantilla} · se juega desde el editor`, !!res && d.fuera.length === 0, `${res}${d.fuera.length ? ' · fuera de pantalla: ' + d.fuera.join(' | ') : ''}`)
    } catch (e) {
      await page.screenshot({ path: `${EV}/${v.nombre}-${j.plantilla}-error.png` })
      ok(cp, `${v.nombre} · ${j.plantilla}`, false, e.message.split('\n')[0])
    }
  }
  todos.escrituras.push(...registro.escrituras); todos.errores.push(...registro.errores)
  await ctx.close()
}

// CP-460: botón «Vista móvil» en PC.
{
  const { ctx, page, registro } = await entrar(browser, 'admin.qa', vistas[0].viewport)
  const j = unicos.find((x) => x.plantilla === 'classify_blocks')
  await page.goto(`${WEB}/admin/capacitaciones/${borradorAdmin}/capsulas/${j.id}/juego/vista-previa`)
  await page.getByRole('region', { name: 'Actividad interactiva' }).waitFor()
  const ancho = () => page.locator('.curso-actividad').first().evaluate((e) => Math.round(e.getBoundingClientRect().width))
  const antesAncho = await ancho()
  const b = page.getByRole('button', { name: 'Vista móvil' })
  await b.click()
  await page.waitForTimeout(500)
  const despuesAncho = await ancho()
  await page.screenshot({ path: `${EV}/pc-boton-vista-movil.png` })
  ok('CP-460', 'botón «Vista móvil» reduce la actividad a ancho de celular', despuesAncho <= 390 && (await b.getAttribute('aria-pressed')) === 'true', `${antesAncho}px → ${despuesAncho}px`)
  await jugar(page, j.plantilla)
  await page.screenshot({ path: `${EV}/pc-vista-movil-resultado.png` })

  // CP-461: entradas desde Recorrido y /vista-previa.
  await page.goto(`${WEB}/admin/capacitaciones/${borradorAdmin}/recorrido`)
  await page.getByRole('button', { name: 'Abrir vista previa' }).waitFor()
  await page.screenshot({ path: `${EV}/recorrido.png` })
  const pendientes = await page.getByText('Juego · Configuración pendiente').count()
  console.log(`      info: el recorrido muestra «Juego · Configuración pendiente» en ${pendientes} de ${juegos(borradorAdmin).length} juegos ya configurados`)
  await page.getByRole('button', { name: 'Vista previa', exact: true }).nth(1).click()
  await page.getByRole('dialog').waitFor()
  await page.getByRole('region', { name: 'Actividad interactiva' }).waitFor()
  ok('CP-461', 'Recorrido → «Vista previa» de la cápsula abre el juego', true)
  for (const url of [`/admin/capacitaciones/${borradorAdmin}/vista-previa`, `/admin/capacitaciones/${borradorAdmin}/capsulas/${unicos[0].id}/juego/vista-previa`]) {
    await page.goto(WEB + url)
    const d = page.getByRole('dialog')
    await d.waitFor()
    ok('CP-461', `abre por la ruta ${url.replace(borradorAdmin, '{curso}').replace(unicos[0].id, '{capsula}')}`, await d.getByText('Vista previa del curso').isVisible())
  }
  todos.escrituras.push(...registro.escrituras); todos.errores.push(...registro.errores)
  await ctx.close()
}

// CP-463: supervisor creador.
{
  const { ctx, page, registro } = await entrar(browser, 'super.qa', vistas[0].viewport)
  const j = juegos(borradorSuper).find((x) => x.plantilla === 'drag_drop_blocks')
  await page.goto(`${WEB}/supervisor/capacitaciones/${borradorSuper}/capsulas/${j.id}/juego`)
  await page.getByRole('button', { name: 'Vista previa', exact: true }).click()
  await page.getByRole('dialog').waitFor()
  const res = await jugar(page, j.plantilla)
  await page.screenshot({ path: `${EV}/supervisor-resultado.png` })
  ok('CP-463', 'supervisor creador juega desde el editor', !!res, res)
  todos.escrituras.push(...registro.escrituras); todos.errores.push(...registro.errores)
  await ctx.close()
}

// CP-465/466: recorrer el curso completo en vista previa y cerrar; reabrir empieza de cero.
{
  const { ctx, page, registro } = await entrar(browser, 'admin.qa', vistas[0].viewport)
  await page.goto(`${WEB}/admin/capacitaciones/${borradorAdmin}/vista-previa`)
  const dlg = page.getByRole('dialog')
  await dlg.waitFor()
  const plant = new Map(juegos(borradorAdmin).map((j) => [j.titulo, j.plantilla]))
  let pasos = 0
  for (; pasos < 20; pasos++) {
    await page.waitForTimeout(900)
    const titulo = (await dlg.getByRole('banner').getByRole('heading', { level: 2 }).textContent()).trim()
    if (plant.has(titulo)) await jugar(page, plant.get(titulo))
    else {
      // Pantalla propia o preguntas de práctica: completar lo que pida.
      for (let i = 0; i < 12; i++) {
        const sig = dlg.getByRole('navigation', { name: 'Navegación entre secciones' }).getByRole('button', { name: 'Siguiente' })
        const fin = dlg.getByRole('button', { name: 'Cerrar curso' })
        if ((await sig.isEnabled().catch(() => false)) || (await fin.isEnabled().catch(() => false))) break
        const radio = dlg.locator('input[type=radio]:enabled, input[type=checkbox]:enabled').first()
        if (await radio.isVisible().catch(() => false)) await radio.check()
        const conf = dlg.getByRole('button', { name: /Confirmar|Comprobar|Enviar|Responder|Continuar|Siguiente pregunta|Verificar/ }).first()
        if (await conf.isEnabled().catch(() => false)) await conf.click()
        await page.waitForTimeout(400)
      }
    }
    if (await dlg.getByRole('button', { name: 'Cerrar curso' }).isVisible()) break
    await dlg.getByRole('navigation', { name: 'Navegación entre secciones' }).getByRole('button', { name: 'Siguiente' }).click()
  }
  await page.screenshot({ path: `${EV}/ultimo-paso.png` })
  const avance = (await dlg.locator('.curso-pie').textContent()).match(/\d+\/\d+/)?.[0]
  await dlg.getByRole('button', { name: 'Cerrar curso' }).click()
  await page.waitForTimeout(1500)
  const almacenado = await page.evaluate(() => Object.keys(localStorage).filter((k) => /curso|progreso|avance|capsulas|mis-/i.test(k)))
  ok('CP-465', '«Cerrar curso» solo cierra: sin peticiones de guardado', !registro.escrituras.some((e) => /avance|finalizar|intentos|reintentar/.test(e)), `avance en pantalla ${avance}`)
  await page.goto(`${WEB}/admin/capacitaciones/${borradorAdmin}/vista-previa`)
  await dlg.waitFor()
  await page.waitForTimeout(1500)
  const reabierto = (await dlg.locator('.curso-pie').textContent()).match(/\d+\/\d+/)?.[0]
  await page.screenshot({ path: `${EV}/reabierto-desde-cero.png` })
  ok('CP-466', 'al reabrir empieza de cero y no hay avance en localStorage', reabierto?.startsWith('0/') && almacenado.length === 0, `reabierto ${reabierto} · claves: ${almacenado.join(',') || 'ninguna'}`)
  todos.escrituras.push(...registro.escrituras); todos.errores.push(...registro.errores)
  await ctx.close()
}

const despues = foto()
const cambiadas = Object.keys(antes).filter((t) => antes[t] !== despues[t])
console.log(`      peticiones no-GET durante las vistas previas: ${todos.escrituras.length} → ${[...new Set(todos.escrituras.map((e) => e.replace(/[0-9a-f-]{36}/g, '{id}')))].join(' , ')}`)
ok('CP-464', 'base sin cambios tras todas las partidas en pantalla', cambiadas.length === 0, cambiadas.join(',') || `0 de ${Object.keys(antes).length} tablas cambiaron`)
ok('CP-465', 'todas las peticiones POST son de corrección (juego, pantalla y práctica)', todos.escrituras.every((e) => /\/vista-previa$|\/preguntas\/[0-9a-f-]+$/.test(e)))
console.log(`      errores de consola: ${todos.errores.length ? [...new Set(todos.errores)].join(' | ') : 'ninguno'}`)
console.log(`\nResultado: ${fallos} comprobaciones fallidas`)
await browser.close()
process.exitCode = fallos ? 1 : 0
