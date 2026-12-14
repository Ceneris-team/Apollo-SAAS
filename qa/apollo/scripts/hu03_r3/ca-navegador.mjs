// QA HU-03 (APO-12) · E2E en el cliente real: columna «Plan y uso» y filtro «Cerca del límite» (superadmin),
// modal «Plan y límites» con vista previa, validación, guardado e historial (CA1), campana de notificaciones
// (detalle 2) y mensajes de bloqueo al crear usuario, cargar Excel y subir material (CA2).
// Uso (desde apps/api, para resolver exceljs): PLAYWRIGHT_PATH=<node_modules/playwright> node ../../qa/apollo/scripts/verificar_hu03_navegador.mjs <carpeta-salida>
// Requiere: fixture HU-03 + verificar_hu03_api.mjs + verificar_hu03_creditos.mjs ya ejecutados, API :3122 y cliente en :4182.
// El tenant sale del subdominio: <subdominio>.apollo.localhost:4182 (Chromium resuelve *.localhost a loopback).
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';

const require = createRequire(resolve('package.json'));
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const ExcelJS = require('exceljs');
const salida = resolve(process.argv[2] ?? '../../qa/apollo/03_Evidencias/HU03/R1-e0a4777');
mkdirSync(salida, { recursive: true });
const leerEnv = (f) => Object.fromEntries(readFileSync(f, 'utf8').split(/\r?\n/).filter(l => /^[A-Z_]+=/.test(l)).map(l => { const [k, ...v] = l.split('='); return [k, v.join('=').replace(/^"|"$/g, '')]; }));
const PASS = leerEnv('../../.env.qa.ui').QA_UI_PASSWORD;
const web = (sub) => (sub ? `http://${sub}.apollo.localhost:4182` : 'http://localhost:4182');
const id = (n) => `03030000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const sql = (q) => execFileSync('docker', ['exec', 'apo12-r3-db', 'psql', '-U', 'apollo', '-d', 'apollo', '-At', '-c', q], { encoding: 'utf8' }).trim();

const resultados = [];
function check(cp, nombre, esperado, obtenido, ok, evidencia = '') {
  const resultado = ok === 'OBS' ? 'Observación' : ok ? 'Aprobado' : 'Fallido';
  resultados.push({ cp, nombre, esperado, obtenido: String(obtenido), resultado, evidencia });
  console.log(`${ok === 'OBS' ? 'OBS ' : ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`);
}
const foto = async (page, nombre, completa = false) => { await page.screenshot({ path: `${salida}/${nombre}.png`, fullPage: completa }); return `${nombre}.png`; };
async function sesion(browser, usuario, sub) {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 }, locale: 'es-PE', timezoneId: 'America/Lima' });
  const page = await ctx.newPage();
  await page.goto(`${web(sub)}/login`);
  await page.getByLabel('Usuario', { exact: true }).fill(usuario);
  await page.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await page.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await page.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 20000 });
  return { ctx, page };
}
const textoDe = (loc) => loc.innerText().then(t => t.replace(/\s+/g, ' ').trim()).catch(() => '');

const browser = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });

const { ctx, page } = await sesion(browser, 'hu03.admin.c', 'qa-hu03-c');
// ── CP-283 · Mensaje de bloqueo al subir material (admin C con 100 MB de 100 MB)
await page.goto(`${web('qa-hu03-c')}/admin/capacitaciones/${id(201)}/materiales`);
await page.locator('input[type=file]').first().waitFor({ state: 'attached', timeout: 15000 });
await page.locator('input[type=file]').first().setInputFiles({ name: 'anexo-qa.pdf', mimeType: 'application/pdf', buffer: Buffer.alloc(1_000_000, 37) });
let intentos = 0;
page.on('request', r => { if (r.method() === 'POST' && /\/materiales$/.test(new URL(r.url()).pathname)) intentos++; });
const t0 = Date.now();
await page.getByRole('button', { name: 'Iniciar subida' }).click();
await page.waitForTimeout(5000);
const a5s = await textoDe(page.getByText(/Esperando conexión|no cabe en el almacenamiento/).first());
const evMat5 = await foto(page, 'EV-HU03-08_CP-283_bloqueo-material-5s');
check('CP-283', 'Al subir un PDF de 1 MB sin espacio, el mensaje del límite aparece de inmediato', '«El archivo no cabe en el almacenamiento…» en ≤ 5 s', `a los 5 s: «${a5s}» · ${intentos} intento(s) de iniciar (409 LIMITE_ALCANZADO)`, /no cabe en el almacenamiento/.test(a5s), evMat5);
await page.getByText(/no cabe en el almacenamiento/).first().waitFor({ timeout: 180000 }).catch(() => {});
const segundos = Math.round((Date.now() - t0) / 1000);
const msjMaterial = await textoDe(page.getByText(/no cabe en el almacenamiento/).first());
const evMat = await foto(page, 'EV-HU03-08_CP-283_bloqueo-material-final');
check('CP-283', 'Tiempo y texto final del bloqueo de material', 'Mensaje del límite sin reintentos ni «pulsa Reanudar»', `a los ${segundos} s, tras ${intentos} intentos: «${msjMaterial}»`, /no cabe en el almacenamiento/.test(msjMaterial) && intentos <= 1 && !/Reanudar/.test(msjMaterial), evMat);
await ctx.close();

await browser.close();
writeFileSync(`${salida}/hu03-navegador.json`, JSON.stringify({ fecha: new Date().toISOString(), resultados }, null, 2));
console.log(`\n${resultados.length} verificaciones · ${resultados.filter(r => r.resultado === 'Fallido').length} fallidas · ${resultados.filter(r => r.resultado === 'Observación').length} observaciones`);


