// QA HU-19 (APO-93) · RONDA 5 · navegador: payloads reales del editor (crear diapositivas sin «hasta», juego, editar),
// vista del trabajador y DEF-110 (PDF de 1 página). Uso: node ... <salida>  (fixture recién cargado, API :3000, web :5173)
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PLAYWRIGHT_PATH);
const salida = process.argv[2];
const PASS = readFileSync('.env.qa.ui', 'utf8').match(/QA_UI_PASSWORD=(.*)/)[1].trim();
const web = 'http://qa-hu19-a.app.localhost:5173';
const C = '19190000-0000-4000-8000-000000000208';
execFileSync('docker', ['exec', 'apollo-qa-db', 'psql', '-U', 'apollo', '-d', 'apollo_hu19r5', '-qc', `INSERT INTO materiales_capacitacion (id,empresa_id,capacitacion_id,creado_por_id,cliente_id,nombre,extension,bytes,hashes,clave_s3,estado,metadatos,actualizado_en) SELECT '19190000-0000-4000-8000-000000000389',empresa_id,id,creado_por_id,gen_random_uuid(),'Una pagina.pdf','pdf',1000,'["AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA="]','qa-hu19/389.pdf','LISTO','{"paginas":1}',now() FROM capacitaciones WHERE id='${C}'`]);
const res = [], rechazos = [];
const check = (cp, nombre, obtenido, ok) => { res.push({ cp, nombre, obtenido: String(obtenido), resultado: ok ? 'Aprobado' : 'Fallido' }); console.log(`${ok ? 'OK  ' : 'FAIL'} ${cp} · ${nombre} → ${obtenido}`); };
const b = await chromium.launch({ channel: 'msedge' });
try {
  const p = await (await b.newContext({ viewport: { width: 1440, height: 900 }, locale: 'es-PE' })).newPage();
  p.on('response', r => { if (/capsulas/.test(r.url()) && r.status() >= 400) rechazos.push(`${r.request().method()} ${r.status()} ${r.request().postData()}`); });
  await p.goto(`${web}/login`);
  await p.getByLabel('Usuario', { exact: true }).fill('hu19.admin.a');
  await p.getByLabel('Contraseña', { exact: true }).fill(PASS);
  await p.getByRole('button', { name: /ingresar|iniciar/i }).click();
  await p.waitForURL(u => !u.pathname.startsWith('/login'));
  await p.goto(`${web}/admin/capacitaciones/${C}/capsulas`);
  await p.getByRole('heading', { name: 'Así lo verá el trabajador' }).waitFor();
  const guardar = async (cp, nombre, boton, foto) => {
    const espera = p.waitForResponse(r => /capsulas/.test(r.url()) && ['POST', 'PATCH'].includes(r.request().method()), { timeout: 8000 });
    await p.getByRole('button', { name: boton }).click();
    const r = await espera; await p.waitForTimeout(600);
    await p.screenshot({ path: `${salida}/${foto}.png` });
    check(cp, nombre, `${r.request().method()} ${r.status()} · envía ${r.request().postData()}`, r.status() < 300);
  };
  await p.getByRole('button', { name: 'Nueva cápsula' }).click();
  await p.getByRole('button', { name: /^Diapositivas/ }).click();
  await p.locator('#capsula-titulo').fill('Grupo sin hasta');
  await p.locator('#capsula-material').selectOption({ label: 'Reglamento interno.pdf' });
  await guardar('CP-584', 'Editor: crear diapositivas sin acotar «hasta»', 'Agregar al recorrido', 'EV-CP-584-A_diapositivas-sin-hasta');
  await p.getByRole('button', { name: 'Nueva cápsula' }).click();
  await p.getByRole('button', { name: /^Juego/ }).click();
  await p.locator('#capsula-titulo').fill('Juego R5');
  await guardar('CP-584', 'Editor: crear juego (sin material)', 'Agregar al recorrido', 'EV-CP-584-B_juego');
  for (const [t, f] of [['Bienvenida', 'C_editar-video'], ['Grupo sin hasta', 'D_editar-diapositivas'], ['Juego R5', 'E_editar-juego']]) {
    await p.getByRole('button', { name: `Acciones de «${t}»` }).click();
    await p.getByRole('menuitem', { name: 'Editar' }).click();
    await p.locator('#capsula-titulo').fill(`${t} (editada)`);
    await guardar('CP-584', `Editor: editar «${t}»`, /guardar/i, `EV-CP-584-${f}`);
  }
  await p.getByRole('button', { name: 'Nueva cápsula' }).click();
  await p.getByRole('button', { name: /^Diapositivas/ }).click();
  await p.locator('#capsula-titulo').fill('Una sola');
  await p.locator('#capsula-material').selectOption({ label: 'Una pagina.pdf' });
  const texto = await p.getByText(/^El archivo tiene/).innerText();
  await p.getByText(/^El archivo tiene/).scrollIntoViewIfNeeded();
  await p.screenshot({ path: `${salida}/EV-DEF-110_capsula-1-pagina.png` });
  check('DEF-110', 'Modal con un PDF de 1 página concuerda en singular', texto, /1 página(?!s)/.test(texto));
  console.log('rechazos 4xx/5xx en cápsulas:', rechazos.length, rechazos);
} catch (e) { check('ERROR', 'interrumpida', e.message.split('\n')[0], false); }
await b.close();
writeFileSync(`${salida}/hu19-navegador-r5.json`, JSON.stringify({ fecha: new Date().toISOString(), resultados: res, rechazos }, null, 2));
