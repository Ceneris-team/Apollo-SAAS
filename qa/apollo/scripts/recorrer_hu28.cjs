// QA HU-28 (APO-133): recorrido en pantalla (API :3133, web :5199). Uso: node qa/apollo/scripts/recorrer_hu28.cjs <dir>
const fs = require('fs'),
  path = require('path')
const {
  chromium,
} = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright-core')
const WEB = 'http://localhost:5199',
  API = 'http://127.0.0.1:3133/api'
const dir = path.resolve(process.argv[2])
fs.mkdirSync(dir, { recursive: true })
const clave = fs.readFileSync(path.join(__dirname, '../_local/hu28/qa.secret'), 'utf8')
const P1 = '28280000-0000-4000-8000-000000000021'
const log = (...a) => console.log(...a)

async function api(usuario) {
  const r = await fetch(`${API}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ usuario, password: clave, subdominio: 'qa-hu28-a' }),
  })
  const cookie = r.headers
    .getSetCookie()
    .map((c) => c.split(';')[0])
    .join('; ')
  return async (m, ruta, body) => {
    const x = await fetch(API + ruta, {
      method: m,
      headers: { cookie, 'Content-Type': 'application/json' },
      body: body && JSON.stringify(body),
    })
    return x.json().catch(() => null)
  }
}
async function crear(sup, admin, titulo, extra = {}) {
  await sup('POST', '/capacitaciones', {
    titulo,
    descripcion: 'Recorrido QA',
    categoria: 'Seguridad',
    duracionMinutos: 10,
    notaMinima: 11,
    intentos: 3,
  })
  const curso =
    (await sup('GET', '/capacitaciones')).items?.find((c) => c.titulo === titulo) ??
    (await sup('GET', '/capacitaciones')).find((c) => c.titulo === titulo)
  await sup('POST', `/capacitaciones/${curso.id}/capsulas`, {
    tipo: 'DIAPOSITIVAS',
    titulo: 'Riesgos en planta',
    pantalla: { texto: 'Antes de intervenir, corta la energía.', ...extra },
  })
  await admin('PUT', `/capacitaciones/${curso.id}/asignaciones`, { puestos: [{ puestoId: P1 }] })
  return curso.id
}

;(async () => {
  const sup = await api('hu28.sup'),
    admin = await api('hu28.admin')
  const sello = new Date().toISOString().slice(11, 19).replace(/:/g, '')
  const titulo = `Bloqueo y etiquetado ${sello}`
  const id = await crear(sup, admin, titulo)
  const idPend = await crear(sup, admin, `Curso con imagen pendiente ${sello}`, {
    imagenRequerida: true,
  })
  await sup('POST', `/capacitaciones/${idPend}/revision/enviar`)

  const browser = await chromium.launch({ channel: 'msedge' })
  const errores = []
  async function sesion(usuario, viewport = { width: 1366, height: 850 }) {
    const ctx = await browser.newContext({ viewport })
    const p = await ctx.newPage()
    p.on(
      'console',
      (m) =>
        m.type() === 'error' && !/401/.test(m.text()) && errores.push(`${usuario}: ${m.text()}`),
    )
    await p.goto(`${WEB}/login`)
    await p.locator('#subdominio').fill('qa-hu28-a')
    await p.locator('#usuario').fill(usuario)
    await p.locator('#password').fill(clave)
    await p.locator('button[type=submit]').click()
    await p.waitForURL((u) => !u.pathname.startsWith('/login'))
    return p
  }
  const foto = async (p, n) => {
    await p.waitForTimeout(700)
    await p.screenshot({ path: path.join(dir, `${n}.png`), fullPage: true })
    log('captura', n)
  }
  const ir = async (p, ruta) => {
    await p.goto(WEB + ruta)
    await p.waitForLoadState('networkidle')
  }
  const textoPagina = async (p) =>
    (await p.locator('main').first().innerText()).replace(/\s+/g, ' ')
  const estadoEnLista = async (p, espacio, nombre) => {
    await ir(p, `/${espacio}/capacitaciones`)
    return (await p.locator('tr', { hasText: nombre }).innerText()).replace(/\s+/g, ' ')
  }

  const s = await sesion('hu28.sup')
  await ir(s, `/supervisor/capacitaciones/${id}/revision`)
  await foto(s, '01-supervisor-borrador')
  await s.getByRole('button', { name: 'Enviar a revisión' }).click()
  await s.getByText('En revisión', { exact: true }).first().waitFor()
  await foto(s, '02-supervisor-en-revision')

  const a = await sesion('hu28.admin')
  await ir(a, `/admin/capacitaciones/${id}/revision`)
  await foto(a, '03-admin-en-revision')
  const devolver = a.getByRole('button', { name: 'Devolver a borrador' })
  log('devolver deshabilitado sin texto:', await devolver.isDisabled())
  await a
    .getByLabel('Observaciones para devolver')
    .fill('Falta explicar el paso de verificación.\nAgrega un ejemplo de planta.')
  await devolver.click()
  await a.waitForTimeout(1200)
  log('admin tras devolver:', (await textoPagina(a)).slice(0, 220))
  await foto(a, '04-admin-tras-devolver')
  log('lista admin tras devolver:', await estadoEnLista(a, 'admin', titulo))
  await foto(a, '05-lista-tras-devolver')

  await ir(s, `/supervisor/capacitaciones/${id}/revision`)
  log('supervisor ve observaciones:', (await s.getByText('Falta explicar el paso').count()) > 0)
  await foto(s, '06-supervisor-observaciones')
  await s.getByRole('button', { name: 'Enviar a revisión' }).click()
  await s.getByText('En revisión', { exact: true }).first().waitFor()

  await ir(a, `/admin/capacitaciones/${id}/revision`)
  await a.getByRole('button', { name: 'Aprobar y publicar' }).click()
  await a.getByText('Publicada', { exact: true }).first().waitFor()
  log('diálogo al publicar:', await a.getByRole('dialog').count())
  log('registro:', (await a.getByText(/Publicada\s+por/).innerText()).replace(/\s+/g, ' '))
  await foto(a, '07-admin-publicada')

  const t = await sesion('hu28.t1')
  await ir(t, '/trabajador/capacitaciones')
  log('trabajador del puesto ve el curso:', (await t.getByText(titulo).count()) > 0)
  await foto(t, '08-trabajador-ve-curso')
  const t2 = await sesion('hu28.t2')
  await ir(t2, '/trabajador/capacitaciones')
  log('trabajador de otro puesto ve el curso:', (await t2.getByText(titulo).count()) > 0)

  await ir(a, `/admin/capacitaciones/${idPend}/revision`)
  log(
    'pendientes · botón deshabilitado:',
    await a.getByRole('button', { name: 'Aprobar y publicar' }).isDisabled(),
  )
  log(
    'pendientes · lista:',
    await a.locator('h3:has-text("Pendientes para publicar") + ul').innerText(),
  )
  await foto(a, '09-admin-pendientes')

  // Modo demo desde En revisión: ¿devuelve sin observaciones?
  await a.getByRole('button', { name: 'Pasar a modo demo' }).click()
  await foto(a, '10-dialogo-demo')
  await a.getByRole('button', { name: 'Pasar a demo' }).click()
  await a.waitForTimeout(1200)
  log('tras modo demo desde En revisión:', (await textoPagina(a)).slice(0, 200))
  await foto(a, '11-tras-demo')

  // Usabilidad: 375 px y teclado
  await sup('POST', `/capacitaciones/${idPend}/revision/enviar`)
  const m = await sesion('hu28.admin', { width: 375, height: 812 })
  await ir(m, `/admin/capacitaciones/${idPend}/revision`)
  log(
    '375 px · desborde horizontal (px):',
    await m.evaluate(() => document.documentElement.scrollWidth - innerWidth),
  )
  await foto(m, '12-movil-375')
  await ir(a, `/admin/capacitaciones/${idPend}/revision`)
  const area = a.getByLabel('Observaciones para devolver')
  await area.focus()
  await a.keyboard.type('Devuelto con teclado')
  await a.keyboard.press('Tab')
  log('foco tras Tab:', await a.evaluate(() => document.activeElement?.textContent))
  await foto(a, '13-teclado-foco')
  await a.keyboard.press('Enter')
  await a.waitForTimeout(1200)
  log('devuelto con teclado:', (await a.getByLabel('Observaciones para devolver').count()) === 0)
  log('errores de consola:', errores.length ? errores.join(' | ') : 'ninguno')
  log('cursos:', id, idPend)
  await browser.close()
})().catch((e) => {
  console.error(e)
  process.exit(1)
})
