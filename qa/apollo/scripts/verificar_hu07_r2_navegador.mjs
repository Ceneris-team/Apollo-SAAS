// QA HU-07 (APO-33) · Ronda 2 · Retest de DEF-08 (CP-098) y DEF-07 (CP-099), más CP-288 (enlace directo a /admin con clave temporal).
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu07_r2_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-44 + usuarios qa33.* con clave temporal (debe_cambiar_password=true), API :3120 y cliente compilado en :4173.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU07/R2-e51b31f');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const TEMPORAL = leerEnv('.env.qa.ui').QA_UI_PASSWORD;
const NUEVA = 'QaRonda2Nueva9!'; // valor ficticio de prueba que cumple la política vigente en dev (10+ caracteres, mayúscula, minúscula, dígito y símbolo)
const OCHO = 'Abcd1234'; // 8 caracteres con letras y números: lo mínimo que pide el ticket HU-07
const web = 'http://localhost:4173';
const FORM = '/cambiar-password';
const PANEL_ADMIN = /Gesti[oó]n de Trabajadores|Supervisor Titular|Resumen General/i;
const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido', evidencia });
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre) => { await page.screenshot({ path: `${salida}/${nombre}.png` }); return `${nombre}.png`; };
const ruta = (page) => new URL(page.url()).pathname;
const esperar = (page, ms = 2200) => page.waitForTimeout(ms);
async function vista(page) {
  const cuerpo = await page.locator('body').innerText();
  return {
    ruta: ruta(page),
    formulario: await page.getByLabel('Contraseña temporal', { exact: true }).count() > 0,
    panelAdmin: PANEL_ADMIN.test(cuerpo),
    h1: ((await page.getByRole('heading', { level: 1 }).first().textContent().catch(() => '')) ?? '').trim(),
  };
}
const api = (page, url) => page.evaluate(async (u) => {
  const r = await fetch(u, { credentials: 'include' });
  const t = await r.text();
  let debe = null; try { debe = JSON.parse(t)?.debeCambiarPassword ?? JSON.parse(t)?.user?.debeCambiarPassword ?? null; } catch {}
  return { status: r.status, debe, cuerpo: t.slice(0, 120) };
}, url);

async function nuevaSesion(browser, usuario, sub, pass) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE', timezoneId: 'America/Lima' });
  const page = await ctx.newPage();
  await page.route('**/api/auth/login', async (route) => {
    const body = JSON.parse(route.request().postData() ?? '{}');
    body.subdominio = sub;
    await route.continue({ postData: JSON.stringify(body) });
  });
  await page.goto(`${web}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(pass);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL((u) => !u.pathname.startsWith('/login'), { timeout: 20000 });
  await esperar(page, 1500);
  return { ctx, page };
}

const browser = await chromium.launch({ channel: 'msedge', headless: true }).catch(() => chromium.launch({ headless: true }));

for (const [e, usuario, sub, nombre] of [['A', 'qa33.ta.temp', 'qa-hu44-a', 'Temp A'], ['B', 'qa33.tb.temp', 'qa-hu44-b', 'Temp B']]) {
  const { ctx, page } = await nuevaSesion(browser, usuario, sub, TEMPORAL);
  const L = e.toLowerCase();

  // ---- CP-098 · formulario obligatorio antes de navegar (DEF-08) ----
  let v = await vista(page);
  let img = await foto(page, `cp098-${L}-1-login-formulario`);
  check('CP-098', `empresa ${e} · tras ingresar con clave temporal`, `${FORM} con el formulario`, `${v.ruta} · formulario=${v.formulario} · panelAdmin=${v.panelAdmin}`, v.ruta === FORM && v.formulario && !v.panelAdmin, img);

  await page.reload(); await esperar(page);
  v = await vista(page);
  check('CP-098', `empresa ${e} · recarga del formulario`, `sigue en ${FORM}`, `${v.ruta} · formulario=${v.formulario}`, v.ruta === FORM && v.formulario);

  for (const destino of ['/', '/mis-capacitaciones', '/trabajador']) {
    await page.goto(web + destino); await esperar(page);
    v = await vista(page);
    const evid = destino === '/' ? await foto(page, `cp098-${L}-2-abrir-inicio`) : '';
    check('CP-098', `empresa ${e} · abre ${destino} con la marca temporal activa`, `vuelve a ${FORM}, sin Administración ni Mis capacitaciones`, `${v.ruta} · formulario=${v.formulario} · panelAdmin=${v.panelAdmin} · h1 «${v.h1}»`, v.ruta === FORM && v.formulario && !v.panelAdmin, evid);
  }

  // control HTTP: mientras la marca siga activa el servidor bloquea la ruta protegida
  const antes = await api(page, '/api/mis-capacitaciones');
  check('CP-098', `empresa ${e} · API protegida con la marca activa`, 'HTTP 403', `HTTP ${antes.status}`, antes.status === 403, '');

  // ---- CP-099 · Guardar lleva a Mis capacitaciones (DEF-07) ----
  await page.goto(web + FORM); await esperar(page, 1200);
  await page.getByLabel('Contraseña temporal', { exact: true }).fill(TEMPORAL);
  await page.getByLabel('Nueva contraseña', { exact: true }).fill(NUEVA);
  await page.getByLabel('Repite la nueva contraseña', { exact: true }).fill(NUEVA);
  if (e === 'A') {
    // Control de política (no es parte del retest): ¿una clave de 8 caracteres con letras y números, como pide el ticket, se acepta?
    await page.getByLabel('Nueva contraseña', { exact: true }).fill(OCHO);
    await page.getByLabel('Repite la nueva contraseña', { exact: true }).fill(OCHO);
    await page.getByRole('button', { name: 'Guardar' }).click();
    await esperar(page, 1500);
    const rechazada = ruta(page) === FORM;
    const imgO = await foto(page, 'obs-politica-a-8-caracteres');
    resultados.push({ cp: 'OBS-politica', nombre: 'clave de 8 caracteres con letras y números (mínimo del ticket)', esperado: 'Aceptada según el ticket HU-07', obtenido: rechazada ? 'Rechazada: la política vigente en dev exige 10+ caracteres, mayúscula, minúscula, dígito y símbolo' : 'Aceptada', resultado: rechazada ? 'Divergencia' : 'Aprobado', evidencia: imgO });
    console.log(`INFO OBS-politica · 8 caracteres con letras y números → ${rechazada ? 'rechazada (política más estricta que el ticket)' : 'aceptada'}`);
    await page.getByLabel('Nueva contraseña', { exact: true }).fill(NUEVA);
    await page.getByLabel('Repite la nueva contraseña', { exact: true }).fill(NUEVA);
  }
  await foto(page, `cp099-${L}-1-formulario-lleno`);
  await page.getByRole('button', { name: 'Guardar' }).click();
  await page.waitForURL((u) => u.pathname !== FORM, { timeout: 20000 }).catch(() => {});
  await esperar(page, 2500);
  v = await vista(page);
  img = await foto(page, `cp099-${L}-2-despues-de-guardar`);
  const cuerpo = await page.locator('body').innerText();
  check('CP-099', `empresa ${e} · tras Guardar`, '/mis-capacitaciones, saludo del trabajador y sin Administración', `${v.ruta} · h1 «${v.h1}» · panelAdmin=${v.panelAdmin}`, v.ruta === '/mis-capacitaciones' && !v.panelAdmin && /Hola/.test(v.h1), img);

  const despues = await api(page, '/api/mis-capacitaciones');
  const me = await api(page, '/api/auth/me');
  check('CP-099', `empresa ${e} · marca retirada y API protegida`, 'debeCambiarPassword=false y API HTTP 200', `me.debe=${me.debe} · API HTTP ${despues.status}`, me.debe === false && despues.status === 200, '');

  await page.goto(web + FORM); await esperar(page);
  v = await vista(page);
  check('CP-099', `empresa ${e} · abrir ${FORM} ya con clave definitiva`, 'no se queda en el formulario', `${v.ruta} · formulario=${v.formulario}`, v.ruta !== FORM && !v.formulario);

  await page.goto(web + '/'); await esperar(page);
  v = await vista(page);
  check('CP-099', `empresa ${e} · abre / ya con clave definitiva`, 'espacio del trabajador sin Administración', `${v.ruta} · h1 «${v.h1}» · panelAdmin=${v.panelAdmin}`, !v.panelAdmin && !v.formulario);
  await ctx.close();

  // persistencia: la clave nueva ingresa y la temporal ya no
  const nuevo = await nuevaSesion(browser, usuario, sub, NUEVA);
  v = await vista(nuevo.page);
  const imgP = await foto(nuevo.page, `cp099-${L}-3-login-clave-nueva`);
  check('CP-099', `empresa ${e} · nuevo ingreso con la clave nueva`, '/mis-capacitaciones sin formulario', `${v.ruta} · formulario=${v.formulario} · panelAdmin=${v.panelAdmin}`, v.ruta === '/mis-capacitaciones' && !v.formulario && !v.panelAdmin, imgP);
  await nuevo.ctx.close();
  const viejo = await browser.newContext(); const pv = await viejo.newPage();
  await pv.route('**/api/auth/login', async (r) => { const b = JSON.parse(r.request().postData() ?? '{}'); b.subdominio = sub; await r.continue({ postData: JSON.stringify(b) }); });
  await pv.goto(`${web}/login`);
  await pv.getByLabel('Usuario', { exact: true }).fill(usuario);
  await pv.getByLabel('Contraseña', { exact: true }).fill(TEMPORAL);
  await pv.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await esperar(pv, 2500);
  check('CP-099', `empresa ${e} · la clave temporal ya no ingresa`, 'permanece en /login', `${ruta(pv)}`, ruta(pv).startsWith('/login'), '');
  await viejo.close();
}

// ---- CP-288 · enlaces directos a pantallas de administración con la marca activa ----
for (const [e, usuario, sub, rutas] of [['A', 'qa33.ta2.temp', 'qa-hu44-a', ['/admin/usuarios', '/supervisor/capacitaciones', '/superadmin/empresas']], ['B', 'qa33.tb2.temp', 'qa-hu44-b', ['/admin/usuarios']]]) {
  const { ctx, page } = await nuevaSesion(browser, usuario, sub, TEMPORAL);
  for (const r of rutas) {
    await page.goto(web + r); await esperar(page, 2600);
    const v = await vista(page);
    const evid = e === 'A' && r === '/admin/usuarios' ? await foto(page, 'cp288-a-enlace-directo-admin') : '';
    check('CP-288', `empresa ${e} · enlace directo a ${r} con clave temporal`, `termina en ${FORM}, sin Administración`, `${v.ruta} · formulario=${v.formulario} · panelAdmin=${v.panelAdmin}`, v.ruta === FORM && v.formulario && !v.panelAdmin, evid);
  }
  await ctx.close();
}

await browser.close();
writeFileSync(`${salida}/hu07-r2-navegador.json`, JSON.stringify(resultados, null, 2));
const fallos = resultados.filter(r => r.resultado === 'Fallido').length;
console.log(`\n${resultados.length - fallos}/${resultados.length} aprobados`);
process.exit(fallos ? 1 : 0);
