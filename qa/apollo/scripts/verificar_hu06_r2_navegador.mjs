// QA HU-06 (APO-28) · Ronda 2 · Retest de DEF-07: tras «Ingresar», cada rol llega a su inicio y el trabajador
// no ve nunca el panel de Administración (2 empresas), ni escribiendo las rutas administrativas a mano.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu06_r2_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-44 cargado (trabajadores en qa-hu44-a y qa-hu44-b), API :3120 y cliente compilado en :4173.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU06/R2-e51b31f');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const env = leerEnv('.env.qa.ui');
const PASS = env.QA_UI_PASSWORD;
const web = 'http://localhost:4173';
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: false }); return `${nombre}.png`; };
const PANEL_ADMIN = /Gesti[oó]n de Trabajadores|Supervisor Titular|Resumen General/i;

async function entrar(browser, usuario, subdominio) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE', timezoneId: 'America/Lima' });
  const page = await ctx.newPage();
  // El cliente de prueba no fija empresa por host; se la indica en el login como haría un subdominio real.
  await page.route('**/api/auth/login', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    if (subdominio) body.subdominio = subdominio;
    await route.continue({ postData: JSON.stringify(body) });
  });
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await page.getByRole('heading', { level: 1 }).first().waitFor({ timeout: 15000 });
  await page.waitForTimeout(800);
  return { ctx, page };
}
const estado = async (page) => ({
  ruta: new URL(page.url()).pathname,
  h1: (await page.getByRole('heading', { level: 1 }).first().textContent())?.trim(),
  panelAdmin: PANEL_ADMIN.test(await page.locator('body').innerText()),
  texto: (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 220),
});

const browser = await chromium.launch({ channel: 'msedge', headless: true }).catch(() => chromium.launch({ headless: true }));

// CP-089 · trabajador de la empresa A y de la empresa B (DEF-07)
for (const [etiqueta, usuario, sub] of [['A', 'hu44.t1.operario', 'qa-hu44-a'], ['B', 'hu44.tb.operario', 'qa-hu44-b']]) {
  const { ctx, page } = await entrar(browser, usuario, sub);
  const e = await estado(page);
  const img = await foto(page, `ui-r2-worker-${etiqueta.toLowerCase()}`);
  check('CP-089', `trabajador empresa ${etiqueta} llega a su inicio`, '/mis-capacitaciones, sin panel de Administración', `${e.ruta} · h1 «${e.h1}» · panelAdmin=${e.panelAdmin}`,
    e.ruta === '/mis-capacitaciones' && !e.panelAdmin, img);
  // rutas administrativas escritas a mano
  for (const [n, ruta] of [['1', '/admin/usuarios'], ['2', '/supervisor/capacitaciones'], ['3', '/superadmin/empresas']]) {
    await page.goto(web + ruta);
    await page.waitForTimeout(1500);
    const x = await estado(page);
    let evid = '';
    if (etiqueta === 'A' && n === '1') evid = await foto(page, 'ui-r2-worker-a-ruta-admin');
    check('CP-089b', `trabajador ${etiqueta} escribe ${ruta}`, 'vuelve a /mis-capacitaciones sin panel administrativo', `${x.ruta} · panelAdmin=${x.panelAdmin}`,
      x.ruta === '/mis-capacitaciones' && !x.panelAdmin, evid);
  }
  // rutas propias del trabajador: muestran su espacio, su empresa y nunca el panel de Administración
  for (const ruta of ['/trabajador', '/']) {
    await page.goto(web + ruta);
    await page.waitForTimeout(1500);
    const x = await estado(page);
    const cuerpo = await page.locator('body').innerText();
    const empresa = sub === 'qa-hu44-a' ? 'QA HU44 Empresa A' : 'QA HU44 Empresa B';
    const img = etiqueta === 'A' ? await foto(page, `ui-r2-worker-a-${ruta === '/' ? 'raiz' : 'trabajador'}`) : '';
    check('CP-089c', `trabajador ${etiqueta} abre ${ruta}`, 'espacio del trabajador, su empresa visible y sin panel de Administración',
      `${x.ruta} · panelAdmin=${x.panelAdmin} · rol Trabajador=${/Trabajador/.test(cuerpo)} · empresa ${empresa}=${cuerpo.includes(empresa)}`,
      !x.panelAdmin && /Trabajador/.test(cuerpo) && cuerpo.includes(empresa), img);
  }
  await ctx.close();
}

// CP-089d · los demás perfiles siguen en su inicio (el arreglo no los movió)
for (const [rol, usuario, sub, esperada, img] of [
  ['administrador', 'hu44.admin.a', 'qa-hu44-a', '/admin/usuarios', 'ui-r2-admin'],
  ['supervisor', 'hu44.sup.a', 'qa-hu44-a', '/supervisor/capacitaciones', 'ui-r2-supervisor'],
  ['superadministrador', env.QA_UI_USUARIO, null, '/superadmin/empresas', 'ui-r2-superadmin'],
]) {
  const { ctx, page } = await entrar(browser, usuario, sub);
  const e = await estado(page);
  await foto(page, img);
  check('CP-089d', `${rol} llega a su inicio`, esperada, `${e.ruta} · h1 «${e.h1}»`, e.ruta === esperada, `${img}.png`);
  await ctx.close();
}
await browser.close();
writeFileSync(`${salida}/hu06-r2-navegador.json`, JSON.stringify(resultados, null, 2));
const fallos = resultados.filter(r => r.resultado !== 'Aprobado').length;
console.log(`\n${resultados.length - fallos}/${resultados.length} aprobados`);
process.exit(fallos ? 1 : 0);
