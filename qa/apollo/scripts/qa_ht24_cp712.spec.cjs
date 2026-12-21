const { test, expect } = require(process.env.PW_TEST);
const { sec, dibujo, limpiar, envio, objetos } = require('./qa_ht24_lib.cjs');
const path = require('node:path');
test('CP-712 · trabajador recibe un aviso comprensible si no hay bucket', async ({ page }) => {
  await limpiar(118);
  await page.goto('http://localhost:5225/login');
  await page.getByRole('textbox', { name: 'Subdominio de la empresa' }).fill('qa-ht24-a');
  await page.getByLabel(/^Usuario/).first().fill('irma');
  await page.getByLabel('Contraseña', { exact: true }).fill(sec.usuario);
  await page.getByRole('button', { name: 'Ingresar' }).click();
  await page.waitForURL(u => !u.pathname.includes('login'));
  await page.goto('http://localhost:5225/perfil#seguridad');
  await page.getByRole('checkbox').first().check();
  await page.getByRole('button', { name: 'Registrar consentimiento' }).click();
  for (const [campo, color] of [['Anverso del documento', '#cfe3ff'], ['Reverso del documento', '#d7f5d0'], ['Selfie', '#ffe2c4']]) {
    await page.locator(`input[type=file][aria-label="${campo}"]`).setInputFiles({ name: 'f.jpg', mimeType: 'image/jpeg', buffer: await dibujo(campo, color) });
  }
  const respuesta = page.waitForResponse(r => r.url().includes('/api/perfil/identidad') && r.request().method() === 'POST');
  await page.getByRole('button', { name: /^Enviar/ }).click();
  const r = await respuesta;
  expect(r.status()).toBe(503);
  expect(await envio(118)).toBeUndefined();
  expect(await objetos(118)).toEqual([]);
  const mensaje = (await r.json()).message;
  console.log('HTTP', r.status(), 'mensaje visible:', mensaje, 'envío ausente, 0 objetos');
  await expect(page.getByText(mensaje, { exact: true })).toBeVisible();
  await page.getByText(mensaje, { exact: true }).scrollIntoViewIfNeeded();
  await page.screenshot({path: path.join(process.env.HT24_SALIDA, 'cp712-mensaje-bucket.png')});
  expect(mensaje).toBe('El almacenamiento de identidad no está disponible.');
});
