// QA HU-50 R1 · E2E en pantalla (Playwright, Edge): alta individual y carga Excel por la UI,
// y el trabajador nuevo ve sus capacitaciones del puesto. Requiere preparar.cjs, api.cjs (3150) y Vite (5350).
const fs = require('fs'), path = require('path');
const { chromium } = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright');
const EV = path.resolve(__dirname, '../../03_Evidencias/HU50/R1-3bc98ea');
const WEB = 'http://localhost:5350';
const pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8');
const NUEVA = 'Hu50!Pantalla2026x';
const log = [];
// Enmascara en pantalla las contraseñas temporales antes de la captura.
const tapar = (p, textos) => p.evaluate(ts => { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let n; while ((n = w.nextNode())) for (const t of ts) if (t && n.nodeValue.includes(t)) n.nodeValue = n.nodeValue.split(t).join('••••••••••••'); }, textos.filter(Boolean));
const foto = (p, n) => p.screenshot({ path: path.join(EV, n), fullPage: true });

async function login(p, usuario, password, sub = 'qa-hu50-a') {
  await p.goto(`${WEB}/login`);
  if (await p.locator('#subdominio').count()) await p.fill('#subdominio', sub);
  await p.fill('#usuario', usuario); await p.fill('#password', password);
  await p.click('button[type=submit]');
  await p.waitForURL(u => !u.pathname.startsWith('/login'), { timeout: 15000 });
}
async function primerIngreso(p, usuario, temporal, nombreFoto) {
  await login(p, usuario, temporal);
  await p.locator('#password-actual').waitFor({ timeout: 10000 });
  await p.fill('#password-actual', temporal); await p.fill('#password-nueva', NUEVA); await p.fill('#password-confirmacion', NUEVA);
  await p.click('button[type=submit]');
  await p.waitForURL(u => !u.pathname.includes('cambiar'), { timeout: 15000 });
  await p.goto(`${WEB}/trabajador/capacitaciones`); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
  await foto(p, nombreFoto);
  return (await p.locator('main').innerText()).replace(/\s+/g, ' ');
}

(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  const ctxA = await b.newContext({ viewport: { width: 1366, height: 900 } });
  const p = await ctxA.newPage();

  // Precondición HU-49: matriz por puesto.
  await login(p, 'hu50.admin', pass);
  await p.goto(`${WEB}`+(process.env.RUTA_MATRIZ||'/admin/capacitaciones/matriz-puestos')).catch(() => {});
  await p.waitForLoadState('networkidle'); await p.waitForTimeout(800);
  await foto(p, 'ui-01-matriz-hu49.png');

  // CA1 · alta individual por la UI.
  await p.goto(`${WEB}/admin/usuarios`); await p.waitForLoadState('networkidle');
  await p.getByRole('button', { name: 'Nuevo usuario' }).click();
  await p.fill('#nombres', 'Rosa'); await p.fill('#apellidos', 'Pantalla QA');
  await p.fill('#numeroDocumento', '70509001');
  await p.fill('#usuario', 'hu50.ui.rosa');
  await p.selectOption('#rol', 'TRABAJADOR');
  const ids = require('./ids.json');
  await p.locator('#nuevo-sedes').selectOption(ids.sede.A);
  await p.locator('#nuevo-areas').selectOption(ids.area.A);
  await p.waitForTimeout(300); await p.locator('#nuevo-puestos').selectOption(ids.P.operario);
  await foto(p, 'ui-02-alta-formulario.png');
  await p.getByRole('button', { name: 'Crear usuario' }).click();
  await p.waitForTimeout(1500);
  const textoDialogo = await p.locator('[role=dialog]').innerText().catch(() => '');
  const temporal = (textoDialogo.match(/Contraseña temporal\s+(\S+)/) || [])[1];
  await tapar(p, [temporal]); await foto(p, 'ui-03-alta-creada.png');
  await p.getByRole('button', { name: 'Entendido' }).click().catch(() => {});
  log.push(`CP-922 UI · alta creada; contraseña temporal mostrada en el diálogo: ${temporal ? 'sí (enmascarada)' : 'NO encontrada'}`);

  // CA2 · carga Excel por la UI con el archivo de la prueba de API (filas nuevas para no chocar).
  const ExcelJS = require('module').createRequire(path.resolve(__dirname, '../../../../apps/api/package.json'))('exceljs');
  const wb = new ExcelJS.Workbook(); await wb.xlsx.readFile(path.join(EV, 'api-carga-ca2.xlsx'));
  const h = wb.getWorksheet('Usuarios') ?? wb.worksheets[0];
  const cab = Array.from(h.getRow(1).values, v => String(v ?? ''));
  const iDoc = cab.indexOf('Número de documento'), iUsu = cab.indexOf('Usuario (opcional)');
  let k = 0; h.eachRow((row, n) => { if (n > 2) { row.getCell(iDoc).value = String(70509100 + (++k)); row.getCell(iUsu).value = String(row.getCell(iUsu).value).replace('hu50.xls', 'hu50.uixls'); } });
  const archivo = path.join(EV, 'ui-carga-ca2.xlsx'); await wb.xlsx.writeFile(archivo);
  await p.goto(`${WEB}/admin/usuarios`); await p.waitForLoadState('networkidle');
  await p.getByRole('button', { name: 'Cargar Excel' }).click();
  await p.locator('input[type=file]').setInputFiles(archivo);
  await p.getByRole('button', { name: 'Procesar archivo' }).click();
  await p.waitForTimeout(3000);
  const clave = ((await p.locator('[role=dialog]').innerText().catch(() => '')).match(/podrás ver la clave[^\n]*\n+\s*(\S+)/) || [])[1];
  await tapar(p, [clave]); await foto(p, 'ui-04-carga-resultado.png');
  log.push('CP-928 UI · resultado de la carga: ' + (await p.locator('[role=dialog]').innerText().catch(() => '')).replace(/\s+/g, ' ').replace(/(una vez\.[^.]*\.) \S+ (Descargar)/, '$1 ****** $2').slice(0, 400));
  await ctxA.close();

  // El trabajador nuevo (alta individual) entra por primera vez.
  if (temporal) {
    const c = await b.newContext({ viewport: { width: 1366, height: 900 } }); const t = await c.newPage();
    const texto = await primerIngreso(t, 'hu50.ui.rosa', temporal, 'ui-05-trabajador-alta-mis-capacitaciones.png');
    log.push(`CP-922 UI · «Mis capacitaciones» de hu50.ui.rosa: Bloqueo=${texto.includes('QA HU50 Bloqueo y etiquetado')} EPP=${texto.includes('QA HU50 Uso de EPP')} borrador=${texto.includes('Curso en borrador')}`);
    await c.close();
    // Mismo trabajador en celular (usabilidad).
    const m = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }); const tm = await m.newPage();
    await login(tm, 'hu50.ui.rosa', NUEVA); await tm.goto(`${WEB}/trabajador/capacitaciones`); await tm.waitForLoadState('networkidle'); await tm.waitForTimeout(800);
    await foto(tm, 'ui-06-trabajador-alta-movil.png'); await m.close();
  }

  // Trabajador electricista del API (fecha de la matriz ya pasada) · CP-926 en pantalla.
  const ce = await b.newContext({ viewport: { width: 1366, height: 900 } }); const te = await ce.newPage();
  await login(te, 'hu50.nuevo.electricista', 'Hu50!ApiNueva2026x');
  await te.goto(`${WEB}/trabajador/capacitaciones`); await te.waitForLoadState('networkidle'); await te.waitForTimeout(800);
  await foto(te, 'ui-07-electricista-nace-vencido.png');
  log.push('CP-926 UI · electricista: ' + (await te.locator('main').innerText()).replace(/\s+/g, ' ').slice(0, 500));
  await ce.close();

  await b.close();
  const txt = log.join('\n'); fs.writeFileSync(path.join(EV, 'ui-consola.txt'), txt); console.log(txt);
})().catch(e => { console.error(e); process.exit(1); });
