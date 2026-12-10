// CP-387 · flujo real del trabajador: curso → cápsula JUEGO. Uso: HT18_SALIDA, PW_TEST, HT18_CLAVE_ARCHIVO.
const { chromium } = require(process.env.PW_TEST);
const fs = require('fs');
(async () => {
  const salida = process.env.HT18_SALIDA;
  const clave = fs.readFileSync(process.env.HT18_CLAVE_ARCHIVO, 'utf8');
  const b = await chromium.launch({ channel: 'msedge' });
  const p = await b.newPage({ viewport: { width: 1280, height: 900 }, locale: 'es-PE' });
  const log = [];
  await p.goto('http://localhost:5173/login?empresa=qa-ht18');
  await p.waitForLoadState('networkidle');
  await p.getByLabel('Subdominio de la empresa').fill('qa-ht18');
  await p.getByLabel('Usuario', { exact: true }).fill('ht18.trab');
  await p.getByRole('textbox', { name: 'Contraseña' }).or(p.locator('input[type=password]')).first().fill(clave);
  await p.getByRole('button', { name: /ingresar|iniciar|entrar/i }).click();
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(1500);
  log.push(`Tras iniciar sesión: ${new URL(p.url()).pathname}`);
  await p.goto('http://localhost:5173/trabajador/capacitaciones/39900000-0000-4000-8000-000000000201');
  await p.waitForLoadState('networkidle');
  await p.waitForTimeout(1500);
  if (!(await p.getByRole('button', { name: 'Disponible pronto' }).count())) {
    await p.screenshot({ path: `${salida}/CP-387_diagnostico.png` });
    await p.goto('http://localhost:5173/');
    await p.waitForLoadState('networkidle');
    await p.getByText('Inducción con juegos (QA HT18)').first().click().catch(() => {});
    await p.getByRole('link', { name: /iniciar|continuar|empezar|ver curso/i }).first().click().catch(() => {});
    await p.waitForTimeout(2000);
  }
  const boton = p.getByRole('button', { name: 'Disponible pronto' });
  log.push(`Ruta del curso: ${new URL(p.url()).pathname}`);
  log.push(`Botón «Disponible pronto»: ${await boton.count()} · deshabilitado: ${(await boton.count()) ? await boton.isDisabled() : '-'}`);
  log.push(`Controles de juego (.ht18-control): ${await p.locator('.ht18-control').count()}`);
  await p.screenshot({ path: `${salida}/CP-387_curso_real.png`, fullPage: true });
  fs.writeFileSync(`${salida}/CP-387_flujo_real.txt`, log.join('\n') + '\n');
  console.log(log.join('\n'));
  await b.close();
})();
