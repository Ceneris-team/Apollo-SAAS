const path = require('node:path')
const { test, expect, devices } = require('../../../apps/api/node_modules/playwright/test')
const { usuario: password } = require('../_local/ht20/secretos.json')
const base = process.env.HU46_WEB || 'http://127.0.0.1:5141'
const ev = path.resolve(__dirname, process.env.HU46_SALIDA || '../_local/hu46/capturas')
const course = index => '40800000-0000-4000-8000-00000000600' + index
const capsule = index => '40800000-0000-4000-8000-000000600' + index + '01'
const endpoint = index => '/api/mis-capacitaciones/' + course(index) + '/capsulas/' + capsule(index)

async function login(page, user) {
  await page.goto(base + '/login')
  await page.getByLabel('Subdominio de la empresa').fill('qa-ht20-a')
  await page.locator('#usuario').fill(user)
  await page.locator('input[type=password]').fill(password)
  await page.getByRole('button', { name: 'Ingresar' }).click()
  await page.waitForURL('**/trabajador')
}

async function openCourse(page, index) {
  await page.goto(base + '/trabajador/capacitaciones/' + course(index))
  await page.getByRole('button', { name: 'Abrir módulo' }).click()
  await page.locator('video').waitFor()
  await expect.poll(() => page.locator('video').evaluate(v => v.readyState)).toBeGreaterThan(0)
}

const play = video => video.evaluate(v => { v.muted = true; void v.play().catch(() => {}) })
const info = video => video.evaluate(v => ({
  second: Number(v.currentTime.toFixed(2)), paused: v.paused, controls: v.controls,
  fullscreen: Boolean(document.fullscreenElement), width: Math.round(v.getBoundingClientRect().width)
}))
const prompt = (page, number) => page.getByText('Pregunta de control ' + number, { exact: true })
const save = (page, filename) => page.screenshot({ path: path.join(ev, filename + '.png') })
const questionData = async (page, index) => (await page.request.get(endpoint(index) + '/preguntas')).json()

async function answer(page, choice, number, expectedCorrect) {
  await page.getByRole('radio', { name: choice }).click()
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/preguntas/') && r.url().endsWith('/respuesta') && r.status() === 200),
    page.getByRole('button', { name: 'Responder', exact: true }).click()
  ])
  const body = await response.json()
  expect(Object.keys(body).sort()).toEqual(['correcta', 'explicacion', 'numeroIntento'])
  expect(body.correcta).toBe(expectedCorrect)
  await expect(page.getByText('Retroalimentación de la pregunta ' + number + '.', { exact: true })).toBeVisible()
  return body
}

module.exports = { test, expect, devices, base, course, endpoint, login, openCourse, play, info, prompt, save, questionData, answer }
