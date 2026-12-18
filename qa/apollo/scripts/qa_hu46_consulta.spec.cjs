const { test, expect, base, course, endpoint, login, play, info, prompt, save, questionData } = require('./qa_hu46_lib.cjs')

for (const state of [{ user: 't030', index: 8, label: 'solo_consulta' }, { user: 't028', index: 7, label: 'aprobado' }]) {
  test('CP-834 · abre el video en ' + state.label, async ({ page }) => {
    await login(page, state.user)
    await page.goto(base + '/trabajador/capacitaciones/' + course(state.index))
    const module = page.getByRole('button', { name: /^Módulo 1: Video 1/ })
    await module.click({ timeout: 10000 })
    expect(await questionData(page, state.index)).toEqual({ registra: false, preguntas: [] })

    const registros = []
    page.on('request', request => {
      const ruta = new URL(request.url()).pathname
      if (
        request.method() === 'POST' &&
        ruta.startsWith(endpoint(state.index) + '/') &&
        (ruta.endsWith('/avance') || ruta.endsWith('/respuesta'))
      ) {
        registros.push(ruta)
      }
    })

    await page.getByRole('link', { name: /^(Ver video|Repasar)$/ }).click()
    await expect(page).toHaveURL(/\/video\?consulta=1$/)
    const video = page.locator('video')
    await expect(video).toBeVisible()
    await expect.poll(() => video.evaluate(element => element.readyState)).toBeGreaterThan(0)
    await play(video)
    // En los datos de la ronda 1, la primera pregunta detiene el recorrido en el segundo 3.
    await expect.poll(async () => (await info(video)).second).toBeGreaterThan(4)
    expect(await info(video)).toMatchObject({ paused: false, controls: true })
    await expect(prompt(page, 1)).toHaveCount(0)
    await save(page, 'EV-CP-834_' + state.label)
    await page.getByRole('link', { name: 'Volver al curso' }).click()
    await expect(page).toHaveURL(base + '/trabajador/capacitaciones/' + course(state.index))
    expect(registros).toEqual([])
  })
}
