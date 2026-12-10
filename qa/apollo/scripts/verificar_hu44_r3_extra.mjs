// QA HU-44 R3 · comprobaciones extra de DEF-23: «Ver diapositivas», constancia, navegación y «X» de un modal de administración.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2]);
mkdirSync(salida, { recursive: true });
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/^QA_UI_PASSWORD=(.*)$/m)[1].trim().replace(/^"|"$/g, '');
const web = 'http://localhost:4173';
const id = (n) => `44440000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', process.env.QA_DB_CONTAINER, 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
// Una cápsula de diapositivas en «En curso 50 %» para que aparezca «Ver diapositivas».
sql(`INSERT INTO materiales_capacitacion (id, empresa_id, capacitacion_id, creado_por_id, cliente_id, nombre, extension, bytes, hashes, clave_s3, estado, actualizado_en) VALUES ('${id(601)}','${id(1)}','${id(206)}','${id(101)}', gen_random_uuid(), 'qa-hu44.pdf', 'pdf', 1000, '[]', 'qa/hu44.pdf', 'LISTO', now()) ON CONFLICT (id) DO NOTHING`);
sql(`UPDATE capsulas SET tipo='DIAPOSITIVAS', material_id='${id(601)}' WHERE capacitacion_id='${id(206)}' AND orden=1`);
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const browser = await chromium.launch({ channel: 'msedge' });
async function sesion(usuario, vp, tactil) {
  const ctx = await browser.newContext({ viewport: vp, locale: 'es-PE', timezoneId: 'America/Lima', isMobile: tactil, hasTouch: tactil, deviceScaleFactor: tactil ? 2 : 1 });
  const page = await ctx.newPage();
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}
const caja = async (loc) => { const b = await loc.boundingBox(); return b ? { w: Math.round(b.width), h: Math.round(b.height) } : null; };
const txt = (c) => (c ? `${c.w}×${c.h}` : 'no visible');
const ok44 = (c) => !!c && c.w >= 44 && c.h >= 44;
for (const [nombre, vp, tactil] of [['celular_375', { width: 375, height: 812 }, true], ['tablet_768', { width: 768, height: 1024 }, true], ['pc_1440', { width: 1440, height: 900 }, false]]) {
  let { ctx, page } = await sesion('hu44.t1.operario', vp, tactil);
  await page.goto(`${web}/trabajador/capacitaciones`);
  await page.locator('article').first().waitFor();
  if (tactil) {
    await page.getByRole('button', { name: /Aprobadas \(/ }).click();
    const c = await caja(page.getByRole('button', { name: 'Constancia de muestra' }).first());
    check('CP-258', `${nombre}: «Constancia de muestra» ≥ 44 px`, '≥ 44 × 44 px', txt(c), ok44(c));
    const nav = await page.locator('header a, nav a').evaluateAll(els => els.filter(e => e.offsetParent).map(e => ({ t: e.textContent.trim().slice(0, 25), w: Math.round(e.getBoundingClientRect().width), h: Math.round(e.getBoundingClientRect().height) })));
    const chicos = nav.filter(b => b.h < 44 || b.w < 44);
    check('CP-258', `${nombre}: pestañas de navegación ≥ 44 px`, `0 de ${nav.length} por debajo`, `${chicos.length} de ${nav.length}${chicos.length ? ': ' + chicos.map(b => `${b.t} ${b.w}×${b.h}`).join(', ') : ''}`, chicos.length === 0);
  }
  await page.locator('article', { hasText: 'En curso 50' }).first().getByRole('button', { name: /Continuar/ }).click();
  const dlg = page.getByRole('dialog');
  const ver = dlg.getByRole('link', { name: 'Ver diapositivas' });
  await ver.waitFor({ timeout: 8000 });
  await page.waitForTimeout(1500);
  const cv = await caja(ver);
  const cx = await caja(dlg.getByRole('button', { name: 'Cerrar' }));
  await page.screenshot({ path: `${salida}/EV-CP-258_diapositivas_${nombre}.png` });
  if (tactil) check('CP-258', `${nombre}: «Ver diapositivas» ≥ 44 px`, '≥ 44 × 44 px', txt(cv), ok44(cv), `EV-CP-258_diapositivas_${nombre}.png`);
  check('CP-258', `${nombre}: «X» del recorrido`, tactil ? '≥ 44 × 44 px' : '32 × 32 (PC sin cambio)', txt(cx), tactil ? ok44(cx) : cx?.w === 32, `EV-CP-258_diapositivas_${nombre}.png`);
  await ctx.close();
  // Riesgo 3: la «X» del modal compartido en una pantalla de administración.
  ({ ctx, page } = await sesion('hu44.admin.a', vp, tactil));
  await page.goto(`${web}/admin/usuarios`);
  await page.getByRole('button', { name: /Nuevo usuario/ }).first().click();
  const da = page.getByRole('dialog');
  await da.waitFor({ timeout: 8000 });
  await page.waitForTimeout(800);
  const ca = await caja(da.getByRole('button', { name: 'Cerrar' }));
  await page.screenshot({ path: `${salida}/EV-CP-258_modal_admin_${nombre}.png` });
  const desborde = await da.evaluate(e => e.scrollWidth - e.clientWidth);
  check('CP-258', `${nombre}: «X» del modal «Nuevo usuario» (compartido)`, tactil ? '≥ 44 × 44 px, sin desborde' : '32 × 32, sin desborde', `${txt(ca)} · desborde ${desborde} px`, (tactil ? ok44(ca) : ca?.w === 32) && desborde <= 0, `EV-CP-258_modal_admin_${nombre}.png`);
  await ctx.close();
}
await browser.close();
writeFileSync(`${salida}/hu44-extra.json`, JSON.stringify(resultados, null, 2));
console.log(`\n${resultados.filter(r => r.resultado === 'Aprobado').length}/${resultados.length} aprobadas`);
