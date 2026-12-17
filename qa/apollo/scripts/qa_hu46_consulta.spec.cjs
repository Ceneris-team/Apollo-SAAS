const { test, expect, devices, base, course, login, openCourse, play, info, prompt, save, questionData, answer, endpoint } = require('./qa_hu46_lib.cjs')

for (const state of [{ user: 't030', index: 8, label: 'solo_consulta' }, { user: 't028', index: 7, label: 'aprobado' }]) {
  test('CP-834 · abre el video en ' + state.label, async ({ page }) => {
    await login(page, state.user)
    await page.goto(base + '/trabajador/capacitaciones/' + course(state.index))
    const module = page.getByRole('button', { name: /^Módulo 1: Video 1/ })
    await module.click({ timeout: 10000 })
    const player = page.getByRole('button', { name: /^(Abrir módulo|Repasar)$/ })
    const response = await questionData(page, state.index)
    console.log('Estado:', state.label, 'preguntas:', response, 'botones de reproducción:', await player.count(), 'videos:', await page.locator('video').count())
    await save(page, 'EV-CP-834_' + state.label)
    expect(response).toEqual({ registra: false, preguntas: [] })
    await expect(player.or(page.locator('video'))).toBeVisible({ timeout: 3000 })
  })
}
