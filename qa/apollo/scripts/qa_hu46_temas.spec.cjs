const { test, expect, login, openCourse, play, prompt, save } = require('./qa_hu46_lib.cjs')

test('CP-836 · límites de 56rem y temas claro y oscuro', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  try {
    await login(page, 't023')
    await openCourse(page, 9)
    await page.getByRole('button', { name: 'Expandir reproductor' }).click()
    const video = page.locator('video')
    await play(video)
    await expect(prompt(page, 1)).toBeVisible()
    const box = () => video.boundingBox()
    const questionBox = () => prompt(page, 1).boundingBox()
    const threshold = await page.evaluate(() => 56 * Number.parseFloat(getComputedStyle(document.documentElement).fontSize))
    let low = 700
    let high = 1920
    const resize = width => page.setViewportSize({ width, height: 1080 })
    while (high - low > 1) {
      const mid = Math.floor((high + low) / 2)
      await resize(mid)
      if ((await box()).width < threshold) low = mid
      else high = mid
    }
    await resize(low)
    const below = await box()
    expect(below.width).toBeLessThan(threshold)
    expect((await questionBox()).y).toBeGreaterThan(below.y + below.height)
    await resize(high)
    const above = await box()
    expect(above.width).toBeGreaterThanOrEqual(threshold)
    expect((await questionBox()).y).toBeLessThan(above.y + above.height)
    console.log('Umbral:', threshold, 'px. Debajo:', below.width, 'px. Superpuesta:', above.width, 'px.')
    await resize(1500)
    await expect(page.getByRole('button', { name: 'Usar tema claro' })).toBeVisible()
    await save(page, 'EV-CP-836_superpuesta_oscuro')
    await page.getByRole('button', { name: 'Usar tema claro' }).click()
    await expect(page.getByRole('button', { name: 'Usar tema oscuro' })).toBeVisible()
    await expect(prompt(page, 1)).toBeVisible()
    await save(page, 'EV-CP-836_superpuesta')
  } finally { await context.close() }
})
