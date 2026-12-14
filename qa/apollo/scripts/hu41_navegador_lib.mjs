// QA HU-41 · utilidades de navegador (Playwright + Edge).
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
export const { chromium } = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright-core')
export const WEB = 'http://localhost:5241'
export const sec = JSON.parse(readFileSync('qa/apollo/_local/hu41/secrets.json'))
export const datos = JSON.parse(readFileSync('qa/apollo/_local/hu41/datos.json'))
export const sql = (q) =>
  execFileSync('docker', ['exec', 'apollo-qa-hu41', 'psql', '-U', 'apollo', '-d', 'apollo', '-Atc', q], { encoding: 'utf8' }).trim()
export const juegos = (curso) =>
  sql(`select c.id||'|'||c.titulo||'|'||(select j.contenido->>'templateId' from juegos_revisiones j where j.capsula_id=c.id limit 1) from capsulas c where c.capacitacion_id='${curso}' and c.tipo='JUEGO' order by c.orden`)
    .split('\n')
    .map((l) => { const [id, titulo, plantilla] = l.split('|'); return { id, titulo, plantilla } })

export async function entrar(browser, usuario, viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, locale: 'es-PE', ...extra })
  const page = await ctx.newPage()
  const registro = { escrituras: [], errores: [] }
  page.on('pageerror', (e) => registro.errores.push(e.message))
  page.on('console', (m) => m.type() === 'error' && registro.errores.push(m.text()))
  page.on('response', (r) => r.status() >= 400 && registro.errores.push(r.status() + ' ' + r.request().method() + ' ' + new URL(r.url()).pathname.replace(/[0-9a-f-]{36}/g, '{id}')))
  await page.goto(WEB + '/login')
  await page.getByPlaceholder('mi-empresa').fill('andinaqa')
  await page.getByPlaceholder('Tu nombre de usuario').fill(usuario)
  await page.getByPlaceholder('Tu contraseña').fill(sec.user)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 15000 })
  page.on('request', (r) => {
    if (r.url().includes('/api/') && r.method() !== 'GET' && !r.url().includes('/api/auth/'))
      registro.escrituras.push(`${r.method()} ${new URL(r.url()).pathname}`)
  })
  return { ctx, page, registro }
}
