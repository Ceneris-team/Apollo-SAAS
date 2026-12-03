// QA HU-06 (APO-28) · Ronda 2 · Regresión de la pantalla de login: mensaje genérico (CA-2), bloqueo tras cinco fallos (CA-3),
// campos obligatorios y ausencia de correo (Detalle 3). Usa una cuenta de trabajador del fixture HU-44 y limpia su bloqueo al terminar.
// Uso: PLAYWRIGHT_PATH=<node_modules/playwright> node qa/apollo/scripts/verificar_hu06_r2_login_ui.mjs <carpeta-salida>
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const salida = resolve(process.argv[2] ?? 'qa/apollo/03_Evidencias/HU06/R2-e51b31f');
mkdirSync(salida, { recursive: true });
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/QA_UI_PASSWORD=(.*)/)[1].replace(/^"|"$/g, '');
const web = 'http://localhost:4173', CUENTA = 'hu44.t6.operario2', SUB = 'qa-hu44-a';
const sql = (q) => execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();
const resultados = [];
const check = (cp, nombre, esperado, obtenido, ok, evidencia = '') => { resultados.push({ cp, nombre, esperado, obtenido, resultado: ok ? 'Aprobado' : 'Fallido', evidencia }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`); };
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const nueva = async () => { const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE' }); const p = await ctx.newPage();
  await p.route('**/api/auth/login', r => { const j = JSON.parse(r.request().postData() ?? '{}'); j.subdominio = SUB; r.continue({ postData: JSON.stringify(j) }); }); await p.goto(`${web}/login`); return { ctx, p }; };
const intentar = async (p, usuario, clave) => { await p.getByLabel('Usuario', { exact: true }).fill(usuario); await p.getByLabel('Contraseña', { exact: true }).fill(clave);
  await p.getByRole('button', { name: /ingresar|iniciar/i }).click(); const alerta = p.getByRole('alert').first(); await alerta.waitFor({ timeout: 10000 }); await p.waitForTimeout(300); return (await alerta.innerText()).trim(); };
try {
  sql(`delete from intentos_login where usuario in ('${CUENTA}','inexistente.qa.r2')`);
  // CP-091 · mismo mensaje para usuario inexistente y clave incorrecta
  let { ctx, p } = await nueva();
  const mUsuario = await intentar(p, 'inexistente.qa.r2', 'ClaveQa-Incorrecta-9');
  await p.screenshot({ path: `${salida}/ui-r2-login-usuario-inexistente.png` });
  const mClave = await intentar(p, 'hu44.t1.operario', 'ClaveQa-Incorrecta-9');
  await p.screenshot({ path: `${salida}/ui-r2-login-clave-incorrecta.png` });
  check('CP-091', 'mismo mensaje para usuario inexistente y clave incorrecta', 'mensajes idénticos, sin indicar cuál dato falló', `«${mUsuario}» / «${mClave}»`, mUsuario === mClave && !/no existe|inexistente|solo la contraseña/i.test(mUsuario), 'ui-r2-login-clave-incorrecta.png');
  // CP-090 · sin campo de correo
  const etiquetas = await p.locator('label').allInnerTexts();
  check('CP-090', 'el formulario no pide correo electrónico', 'solo usuario y contraseña', etiquetas.join(' | '), !etiquetas.some(t => /correo|e-?mail/i.test(t)));
  await ctx.close();
  // CP-092 · cinco fallos bloquean 15 minutos
  ({ ctx, p } = await nueva());
  let ultimo = '';
  for (let i = 1; i <= 5; i++) ultimo = await intentar(p, CUENTA, `ClaveQa-Mala-${i}`);
  const sexto = await intentar(p, CUENTA, PASS);   // incluso con la clave correcta
  await p.screenshot({ path: `${salida}/ui-r2-login-bloqueo.png` });
  const hasta = sql(`select bloqueado_hasta is not null and bloqueado_hasta > now() + interval '14 minutes' and bloqueado_hasta <= now() + interval '15 minutes 5 seconds' from intentos_login where usuario='${CUENTA}'`);
  check('CP-092', 'cinco fallos seguidos bloquean la cuenta 15 minutos', 'mensaje de bloqueo; con clave correcta sigue bloqueada; bloqueo persistido ≈15 min', `5.º: «${ultimo}» · intento con clave correcta: «${sexto}» · bloqueo 15 min=${hasta}`,
    /15 minutos|bloquead/i.test(sexto) && hasta === 't', 'ui-r2-login-bloqueo.png');
  await ctx.close();
  // CP-097 · campos obligatorios
  ({ ctx, p } = await nueva());
  let llamadasLogin = 0; p.on('request', r => { if (r.url().includes('/api/auth/login')) llamadasLogin++; });
  await p.getByRole('button', { name: /ingresar|iniciar/i }).click(); await p.waitForTimeout(800);
  await p.screenshot({ path: `${salida}/ui-r2-login-obligatorios.png` });
  const campos = await p.locator('input[type=text], input[type=password], input:not([type])').evaluateAll(els => els.filter(e => e.id || e.name).map(e => ({ campo: e.id || e.name, vacioInvalido: e.validity.valueMissing, mensaje: e.validationMessage })));
  const requeridos = campos.filter(c => c.vacioInvalido);
  check('CP-097', 'el formulario exige usuario y contraseña', 'ambos campos vacíos se marcan obligatorios y no se llama al login', `${requeridos.length} campos obligatorios (${requeridos.map(c => c.campo).join(', ')}) · mensaje «${requeridos[0]?.mensaje}» · llamadas a login=${llamadasLogin}`, requeridos.length >= 2 && llamadasLogin === 0, 'ui-r2-login-obligatorios.png');
  await ctx.close();
} finally {
  sql(`delete from intentos_login where usuario in ('${CUENTA}','inexistente.qa.r2','hu44.t1.operario')`);
  await browser.close();
}
writeFileSync(`${salida}/hu06-r2-login-ui.json`, JSON.stringify(resultados, null, 2));
const f = resultados.filter(r => r.resultado !== 'Aprobado').length; console.log(`\n${resultados.length - f}/${resultados.length} aprobados`); process.exit(f ? 1 : 0);
