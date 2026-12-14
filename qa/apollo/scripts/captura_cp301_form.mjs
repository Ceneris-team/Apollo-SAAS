// QA HU-14 R2 · captura del mensaje de duplicado por tilde en el formulario «Nueva sede» (1440 y 375 px).
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const browser = await chromium.launch({ channel: 'msedge' });
for (const [w, h] of [[1440, 900], [375, 812]]) {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, locale: 'es-PE', timezoneId: 'America/Lima' })).newPage();
  await page.goto('http://localhost:4173/login');
  await page.getByLabel('Usuario', { exact: true }).fill('hu14.admin.a');
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'));
  await page.goto('http://localhost:4173/admin/sedes');
  await page.getByRole('button', { name: /nueva sede/i }).first().click();
  const d = page.getByRole('dialog').first();
  await d.getByLabel(/nombre/i).first().fill('PLANTA LURIN');
  await d.getByRole('button', { name: /crear sede|guardar/i }).click();
  const m = d.getByText(/ya existe una sede/i);
  await m.waitFor({ timeout: 10000 });
  console.log(`${w}px · mensaje: «${(await m.innerText()).trim()}» · diálogo abierto: ${await d.isVisible()}`);
  await page.screenshot({ path: `${salida}/EV-CP-301_form_mensaje_${w}.png` });
}
await browser.close();
