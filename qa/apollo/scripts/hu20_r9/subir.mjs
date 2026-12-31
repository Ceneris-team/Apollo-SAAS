// QA HU-20 · CP-998 en apollo-dev: sube un PDF a la capacitación de QA y mide la conversión. Args: <archivo> [soloMirar]
// Cuenta de prueba por variables de entorno (QA_SUB, QA_USUARIO, QA_CLAVE); no se guardan.
import { createRequire } from 'node:module'
import { writeFileSync } from 'node:fs'
const { chromium } = createRequire('C:/Proyectos/APOLO/Apollo-SAAS/apps/api/package.json')('playwright')
const base = 'https://apollo-dev.ceneris.com', ruta = '/supervisor/capacitaciones/7f37c4fb-780f-43c6-953e-07aeb3b44cd5/materiales'
const dir = new URL('.', import.meta.url).pathname.slice(1), [archivo, soloMirar] = process.argv.slice(2), hora = () => new Date().toLocaleTimeString('es-PE', { hour12: false })
const b = await chromium.launch({ channel: 'msedge' }), log = [], lat = []
try {
  const p = await (await b.newContext({ viewport: { width: 1280, height: 900 }, locale: 'es-PE' })).newPage()
  await p.goto(base + ruta); await p.waitForURL(/\/login/)
  await p.getByLabel('Subdominio de la empresa').fill(process.env.QA_SUB); await p.getByLabel('Usuario', { exact: true }).fill(process.env.QA_USUARIO)
  await p.locator('input[type=password]').fill(process.env.QA_CLAVE); await p.getByRole('button', { name: 'Ingresar' }).click()
  await p.waitForURL((u) => !u.pathname.includes('/login'), { timeout: 20000 }); await p.waitForTimeout(1500); await p.goto(base + ruta); await p.getByText('Archivos cargados').waitFor()
  const fila = () => p.evaluate((a) => { const n = [...document.querySelectorAll('main *')].filter((e) => !e.children.length && e.textContent.trim() === a).pop(); if (!n) return 'sin fila'; let f = n; while (f.parentElement && f.parentElement.innerText.length < 300 && !/QA_HU18|QA_HU20_101/.test(f.parentElement.innerText)) f = f.parentElement; return f.innerText.replace(/\s+/g, ' ') }, archivo)
  if (!soloMirar) {
    if ((await fila()) !== 'sin fila') throw new Error('ya existe ' + archivo)
    await p.locator('input[type=file]').setInputFiles(dir + archivo); await p.getByRole('button', { name: 'Iniciar subida' }).click()
  }
  const ini = Date.now(); let t0 = 0, previo = '', n = 0
  while (Date.now() - ini < 25 * 60000) {
    const t = await fila()
    if (t !== previo) { log.push([hora(), t]); console.log(hora(), t); previo = t }
    if (!t0 && /Preparando las diapositivas/.test(t)) t0 = Date.now()
    if (/Diapositivas listas|Error|No se pud|excedió/.test(t)) { console.log('FIN', t0 ? `conversión ${Math.floor((Date.now() - t0) / 60000)} min ${Math.round(((Date.now() - t0) / 1000) % 60)} s` : ''); break }
    if (n++ % 20 === 0) { const a = Date.now(), r = await fetch(base + '/api').then((r) => r.status, () => 0); lat.push([hora(), r, Date.now() - a]); console.log(hora(), `api ${r} en ${Date.now() - a} ms`) }
    await p.waitForTimeout(3000)
  }
  await p.getByText(archivo, { exact: true }).last().scrollIntoViewIfNeeded(); await p.screenshot({ path: `${dir}aws-10-${archivo}.png` })
  writeFileSync(`${dir}cp998-${archivo}.json`, JSON.stringify({ log, lat }, null, 2))
} finally { await b.close() }
