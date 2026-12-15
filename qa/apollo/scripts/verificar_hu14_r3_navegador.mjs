// QA HU-14 (APO-68) ronda 3 · E2E de DEF-59 en la app real: mensaje del límite al crear y reactivar sedes (1440 y 375 px)
// y campo «Sedes activas» en «Plan y límites» del superadmin.
// Uso: PLAYWRIGHT_PATH=<playwright-core> node qa/apollo/scripts/verificar_hu14_r3_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-14 recién cargado, API :3120 y cliente :4173 (VITE_APOLLO_DEFAULT_TENANT=qa-hu14-a).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU14/R3');
mkdirSync(salida, { recursive: true });
const env = readFileSync('.env.qa.ui', 'utf8');
const PASS = env.match(/^QA_UI_PASSWORD=(.*)$/m)[1].replace(/^"|"\r?$|\r$/g, '');
const web = 'http://localhost:4173';
const BD = process.env.QA_BD ?? 'apo68_hu14_r3';
const sql = (q) => execFileSync('docker', ['exec', '-i', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', BD, '-At', '-v', 'ON_ERROR_STOP=1', '-c', q], { encoding: 'utf8' }).trim();
const A = '68680000-0000-4000-8000-000000000001';
// Empresa A en plan Básico (3): 2 activas (Sede Central, Sede Solo Hoy) y 3 no disponibles; la vencida y la programada se desactivan para que cuenten solo 2.
sql(`UPDATE empresas SET plan_id='BASICO', limite_sedes=NULL WHERE id='${A}'; UPDATE sedes SET activa=false WHERE empresa_id='${A}' AND nombre IN ('Obra Programada','Obra Vencida')`);

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const MSJ = 'Tu empresa alcanzó el límite de 3 sedes activas del plan Básico';
const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
const texto = async (l) => (await l.innerText()).replace(/\s+/g, ' ').trim();
const errores = [];

async function sesion(ancho, alto, usuario) {
  const ctx = await browser.newContext({ viewport: { width: ancho, height: alto }, locale: 'es-PE', timezoneId: 'America/Lima' });
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errores.push(e.message));
  page.on('console', (m) => m.type() === 'error' && !/favicon|status of 4\d\d/.test(m.text() + '') && errores.push(m.text()));
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}

for (const [ancho, alto, tag] of [[1440, 900, '1440'], [375, 812, '375']]) {
  if (tag === '375') sql(`DELETE FROM sedes WHERE empresa_id='${A}' AND nombre IN ('Planta Cupo','Planta Excedida'); UPDATE sedes SET activa=false WHERE empresa_id='${A}' AND nombre='Almacén Inactivo'`);
  const { ctx, page } = await sesion(ancho, alto, 'hu14.admin.a');
  const filas = () => page.locator('tbody tr, [role=listitem]');
  const fila = (n) => page.locator('tbody tr, article, li').filter({ has: page.getByText(n, { exact: true }) }).first();
  const dialogo = () => page.getByRole('dialog').first();
  await page.goto(`${web}/admin/sedes`);
  await page.getByText('Sede Central', { exact: true }).first().waitFor();
  const nueva = async (nombre) => {
    await page.getByRole('button', { name: /nueva sede/i }).first().click();
    await dialogo().waitFor();
    await page.locator('#sede-nombre').fill(nombre);
    await page.getByRole('button', { name: 'Crear sede', exact: true }).click();
  };
  await nueva('Planta Cupo');
  await page.getByText('Planta Cupo', { exact: true }).first().waitFor();
  check('CP-312', `[${tag}] Con cupo la sede se crea y aparece en el listado (3 de 3)`, 'Planta Cupo en el listado', 'visible', true, '');
  await nueva('Planta Excedida');
  await page.getByText(MSJ).waitFor({ timeout: 8000 }).catch(() => {});
  const t = await texto(dialogo());
  const abierto = await dialogo().isVisible();
  await page.screenshot({ path: `${salida}/EV-CP-312_limite_crear_${tag}.png` });
  check('CP-312', `[${tag}] La 4.ª sede muestra el mensaje del plan y el diálogo sigue abierto`, `«${MSJ}…» sin cerrar`, `${abierto ? 'abierto' : 'cerrado'} · ${t.match(/Tu empresa alcanzó[^.]*\./)?.[0] ?? t.slice(0, 120)}`, abierto && t.includes(MSJ), `EV-CP-312_limite_crear_${tag}.png`);
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: /descartar|cancelar|sí/i }).first().click({ timeout: 2000 }).catch(() => {});
  await page.goto(`${web}/admin/sedes`);
  await page.getByText('Sede Central', { exact: true }).first().waitFor();
  const quedo = await page.getByText('Planta Excedida', { exact: true }).count();
  check('CP-312', `[${tag}] La sede rechazada no aparece en el listado`, '0', quedo, quedo === 0);
  // reactivar con el cupo lleno
  await page.getByRole('button', { name: 'Acciones para Almacén Inactivo' }).click();
  await page.getByRole('menuitem', { name: /reactivar sede/i }).click();
  await page.getByRole('button', { name: 'Reactivar', exact: true }).click();
  await page.waitForTimeout(1500);
  const cuerpo = await texto(page.locator('body'));
  await page.screenshot({ path: `${salida}/EV-CP-312_limite_reactivar_${tag}.png` });
  check('CP-312', `[${tag}] Reactivar con el cupo lleno muestra el mensaje y la sede sigue inactiva`, `«${MSJ}…» y fila Inactiva`, `${cuerpo.includes(MSJ) ? 'mensaje visible' : 'sin mensaje'} · ${(await texto(fila('Almacén Inactivo'))).slice(0, 60)}`, cuerpo.includes(MSJ) && /Inactiva/.test(await texto(fila('Almacén Inactivo'))), `EV-CP-312_limite_reactivar_${tag}.png`);
  await page.goto(`${web}/admin/sedes`);
  await page.getByText('Sede Central', { exact: true }).first().waitFor();
  // desactivar libera el cupo
  await page.getByRole('button', { name: 'Acciones para Planta Cupo' }).click();
  await page.getByRole('menuitem', { name: /desactivar sede/i }).click();
  await page.getByRole('button', { name: 'Desactivar', exact: true }).click();
  await page.waitForTimeout(1500);
  await page.getByRole('button', { name: 'Acciones para Almacén Inactivo' }).click();
  await page.getByRole('menuitem', { name: /reactivar sede/i }).click();
  await page.getByRole('button', { name: 'Reactivar', exact: true }).click();
  await page.waitForTimeout(1500);
  const tReac = await texto(fila('Almacén Inactivo'));
  await page.screenshot({ path: `${salida}/EV-CP-312_liberar_${tag}.png` });
  check('CP-312', `[${tag}] Al desactivar otra, la reactivación pasa`, 'Almacén Inactivo Activa', tReac.slice(0, 80), /Activa/.test(tReac) && !/Inactiva/.test(tReac), `EV-CP-312_liberar_${tag}.png`);
  await ctx.close();
}

// Superadmin · «Plan y límites»
{
  const { ctx, page } = await sesion(1440, 900, 'qa.superadmin');
  await page.goto(`${web}/superadmin/empresas`);
  await page.getByRole('search', { name: 'Buscar empresas' }).locator('input').first().fill('QA HU14 Empresa A');
  const boton = page.getByRole('button', { name: /de QA HU14 Empresa A SAC/ }).first();
  await boton.waitFor({ timeout: 15000 });
  await boton.click();
  const modal = page.getByRole('dialog');
  await modal.waitFor();
  await modal.locator('#limite-sedes').waitFor({ timeout: 15000 });
  const t = await texto(modal);
  await page.screenshot({ path: `${salida}/EV-CP-522_plan_limites_sedes.png` });
  check('CP-522', 'El modal muestra «Sedes activas» con el uso y cada plan con sus sedes', '«Sedes activas», «3 sedes», «10 sedes», «50 sedes»', `${/Sedes activas/.test(t)} · ${[...t.matchAll(/(\d+) sedes/g)].map((m) => m[0]).join(', ')}`, /Sedes activas/.test(t) && /\b3 sedes/.test(t) && /\b10 sedes/.test(t) && /\b50 sedes/.test(t), 'EV-CP-522_plan_limites_sedes.png');
  const campo = modal.locator('#limite-sedes');
  await campo.fill('0');
  await modal.getByRole('button', { name: 'Guardar cambios' }).click();
  const tErr = await texto(modal);
  check('CP-522', 'Un límite de sedes en 0 se rechaza con mensaje', '«Ingresa un número entero mayor que cero.»', /mayor que cero/.test(tErr), /mayor que cero/.test(tErr), '');
  await campo.fill('4');
  await modal.getByRole('button', { name: 'Guardar cambios' }).click();
  await modal.waitFor({ state: 'detached', timeout: 15000 });
  const guardado = sql(`SELECT limite_sedes FROM empresas WHERE id='${A}'`);
  check('CP-522', 'Guardar una excepción de 4 sedes', 'limite_sedes = 4', guardado, guardado === '4');
  await ctx.close();
}
check('CP-311', 'Sin errores de consola ni de página', '0', errores.length ? errores.slice(0, 3).join(' | ') : 0, errores.length === 0);
await browser.close();
writeFileSync(`${salida}/hu14-r3-navegador.json`, JSON.stringify(resultados, null, 2));
const fallos = resultados.filter((x) => x.resultado === 'Fallido');
console.log(`\n${resultados.length - fallos.length}/${resultados.length} aprobadas · ${fallos.length} fallidas`);
process.exit(fallos.length ? 1 : 0);
