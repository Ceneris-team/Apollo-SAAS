const { test, expect, devices, base, course, login, openCourse, play, info, prompt, save, questionData, answer, endpoint } = require('./qa_hu46_lib.cjs')

test('CP-827 a CP-830, CP-833 y CP-834 · pausa, repaso, recarga, nota y curso aprobado', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 } })
  const page = await context.newPage()
  try {
    await login(page, 't038')
    await openCourse(page, 7)
    const video = page.locator('video')
    const initial = await questionData(page, 7)
    expect(initial.preguntas).toHaveLength(5)
    for (const q of initial.preguntas) {
      expect(q).not.toHaveProperty('explicacion')
      for (const option of q.opciones) expect(option).not.toHaveProperty('correcta')
    }

    await play(video)
    await expect(prompt(page, 1)).toBeVisible()
    expect(await info(video)).toMatchObject({ paused: true, controls: false })
    expect((await info(video)).second).toBeCloseTo(3, 1)
    await video.focus()
    await page.keyboard.press('Space')
    await page.keyboard.press('ArrowRight')
    await expect.poll(async () => Math.abs((await info(video)).second - 3)).toBeLessThan(0.05)
    expect((await info(video)).paused).toBe(true)
    const progress = await (await page.request.get(endpoint(7) + '/avance')).json()
    console.log('Progreso en primera pausa:', progress.segundoMaximo, 'Completa:', progress.completada)
    expect(progress.segundoMaximo).toBeLessThanOrEqual(3.5)
    expect(progress.completada).toBe(false)
    await save(page, 'EV-CP-827_pausa_chromium')

    const wrong = await answer(page, /^Falso/, 1, false)
    expect(wrong.numeroIntento).toBe(1)
    await expect(page.getByRole('button', { name: 'Reintentar' })).toBeVisible()
    await save(page, 'EV-CP-830_incorrecta')
    await page.getByRole('button', { name: 'Volver a ver el fragmento' }).click()
    await expect.poll(async () => (await info(video)).second).toBeLessThan(2)
    await expect(prompt(page, 1)).toBeVisible()
    const right = await answer(page, /^Verdadero/, 1, true)
    expect(right.numeroIntento).toBe(2)
    await save(page, 'EV-CP-830_correcta')
    await page.getByRole('button', { name: 'Continuar el video' }).click()
    await expect(prompt(page, 2)).toBeVisible()

    await page.reload()
    await page.getByRole('button', { name: 'Abrir módulo' }).click()
    const restored = await questionData(page, 7)
    console.log('Pregunta 1 y pregunta 2 después de entrar:', restored.preguntas.slice(0, 2).map(q => q.resuelta))
    await expect(prompt(page, 2)).toBeVisible()
    await save(page, 'EV-CP-828_pendiente')
    for (let number = 2; number <= 5; number++) {
      await expect(prompt(page, number)).toBeVisible()
      await answer(page, /^Verdadero/, number, true)
      await page.getByRole('button', { name: 'Continuar el video' }).click()
    }
    await expect(page.getByText('Video completo', { exact: true })).toBeVisible({ timeout: 15000 })
    const [close] = await Promise.all([
      page.waitForResponse(r => r.url().endsWith('/finalizar')),
      page.getByRole('button', { name: 'Finalizar curso', exact: true }).click()
    ])
    const grade = await close.json()
    console.log('Cierre HTTP', close.status(), 'nota', grade.nota, 'aprobada', grade.aprobada)
    expect(close.status()).toBe(201)
    expect(grade.nota).toBe(16)
    expect(grade.aprobada).toBe(true)
    await save(page, 'EV-CP-833_nota_16')
    expect(await questionData(page, 7)).toEqual({ registra: false, preguntas: [] })
  } finally {
    await context.close()
  }
})

test('CP-836 · iPhone 15 simulado con Chromium, tarjeta debajo y respuesta táctil', async ({ browser }) => {
  const { defaultBrowserType, ...device } = devices['iPhone 15']
  const context = await browser.newContext(device)
  const page = await context.newPage()
  try {
    await login(page, 't022')
    await openCourse(page, 8)
    const video = page.locator('video')
    await play(video)
    await expect(prompt(page, 1)).toBeVisible()
    console.log('iPhone simulado:', await info(video))
    const media = await video.boundingBox()
    const message = await prompt(page, 1).boundingBox()
    expect(media.width).toBeLessThan(896)
    expect(message.y).toBeGreaterThan(media.y + media.height)
    expect((await info(video)).paused).toBe(true)
    await save(page, 'EV-CP-836_iphone_simulado')
    await page.getByRole('radio', { name: /^Falso/ }).tap()
    await page.getByRole('button', { name: 'Responder', exact: true }).tap()
    await expect(page.getByText('Retroalimentación de la pregunta 1.', { exact: true })).toBeVisible()
    await page.getByRole('button', { name: 'Reintentar' }).tap()
    await expect(page.getByRole('button', { name: 'Responder', exact: true })).toBeDisabled()
  } finally {
    await context.close()
  }
})

test('CP-836 · tarjeta superpuesta en el reproductor expandido', async ({ browser }) => {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  const page = await context.newPage()
  try {
    await login(page, 't023')
    await openCourse(page, 9)
    await page.getByRole('button', { name: 'Expandir reproductor' }).click()
    const video = page.locator('video')
    await play(video)
    await expect(prompt(page, 1)).toBeVisible()
    const media = await video.boundingBox()
    const message = await prompt(page, 1).boundingBox()
    const rootRem = await page.evaluate(() => Number.parseFloat(getComputedStyle(document.documentElement).fontSize))
    console.log('Ancho real del video:', media.width, 'px, umbral:', 56 * rootRem)
    expect(media.width).toBeGreaterThanOrEqual(56 * rootRem)
    expect(message.y).toBeGreaterThanOrEqual(media.y)
    expect(message.y + message.height).toBeLessThanOrEqual(media.y + media.height)
  } finally {
    await context.close()
  }
})




test('CP-827 · salida de pantalla completa estándar al aparecer la primera pregunta', async ({ page }) => {
  await login(page, 't039')
  await openCourse(page, 7)
  const video = page.locator('video')
  await expect(prompt(page, 1)).toHaveCount(0)
  await page.evaluate(() => {
    window.addEventListener('keydown', event => {
      if (event.key === 'F2') document.querySelector('video').requestFullscreen().catch(() => {})
    }, { once: true })
  })
  await page.keyboard.press('F2')
  await expect.poll(async () => (await info(video)).fullscreen).toBe(true)
  await play(video)
  await expect(prompt(page, 1)).toBeVisible()
  await expect.poll(async () => (await info(video)).fullscreen).toBe(false)
  await save(page, 'EV-CP-827_salida_pantalla_completa')
})


