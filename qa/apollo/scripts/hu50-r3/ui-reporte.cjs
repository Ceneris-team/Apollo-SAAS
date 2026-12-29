// QA HU-50 R3 · pantalla: Reportes de formación (admin) frente a «Mis capacitaciones» del trabajador (CP-926, CP-980).
const fs = require('fs'), path = require('path');
const { chromium } = require('C:/Users/Elliot/AppData/Local/qa-tools/playwright/node_modules/playwright');
const EV = path.resolve(__dirname, '../../03_Evidencias/HU50/R3-e6208538'), WEB = 'http://localhost:5350', NUEVA = 'Hu50!ApiNueva2026x';
const pass = fs.readFileSync(path.join(__dirname, 'secreto.txt'), 'utf8'), log = [];
const plano = async p => (await p.locator('main').innerText()).replace(/\s+/g, ' ');
async function abrir(b, u, clave, ruta, movil) {
  const c = await b.newContext(movil ? { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } : { viewport: { width: 1366, height: 900 } }), p = await c.newPage();
  await p.goto(`${WEB}/login`); if (await p.locator('#subdominio').count()) await p.fill('#subdominio', 'qa-hu50-a');
  await p.fill('#usuario', u); await p.fill('#password', clave); await p.click('button[type=submit]');
  await p.waitForURL(x => !x.pathname.startsWith('/login'), { timeout: 15000 });
  await p.goto(WEB + ruta); await p.waitForLoadState('networkidle'); await p.waitForTimeout(800); return p;
}
(async () => {
  const b = await chromium.launch({ channel: 'msedge' });
  const reporte = async () => { const p = await abrir(b, 'hu50.admin', pass, '/admin/reportes');
    await p.selectOption('#reporte-estado', 'VENCIDA'); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(EV, 'ui-08-reporte-solo-vencidas.png'), fullPage: true });
    const t = await plano(p); log.push(`CP-926 UI · reporte «Solo vencidas» incluye electricistas nuevos: ${t.includes('Trabajo eléctrico seguro') ? 'SÍ (falla)' : 'no (pasa)'}`);
    for (const h of ['10:00', '13:59', '14:00', '15:00', '20:00']) log.push(`CP-980 UI · reporte «Solo vencidas» incluye «Alta ${h}»: ${t.includes(`Alta ${h}`) ? 'sí (pasa)' : 'NO (falla)'}`); };
  const trab = async (u, foto, movil) => { const p = await abrir(b, u, NUEVA, '/trabajador/capacitaciones', movil); await p.screenshot({ path: path.join(EV, foto), fullPage: true });
    const des = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth); log.push(`${u}${movil ? ' (390 px)' : ''} · desborde=${des} · ${(await plano(p)).slice(0, 420)}`); };
  // CP-1144 y CP-1146 · supervisor en laptop y administrador a 390 px.
  const otro = async (u, ruta, foto, movil) => { const p = await abrir(b, u, pass, ruta, movil);
    await p.selectOption('#reporte-estado', 'VENCIDA'); await p.waitForTimeout(1500); await p.screenshot({ path: path.join(EV, foto), fullPage: true });
    const t = await plano(p), des = await p.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    const faltan = ['10:00', '13:59', '14:00', '15:00', '20:00'].filter(h => !t.includes(`Alta ${h}`));
    log.push(`${u}${movil ? ' (390 px)' : ''} · «Solo vencidas»: faltan altas=${faltan.length ? faltan : 'ninguna'} · fila de Mantenimiento=${t.includes('Vencido de Mantenimiento')} · desborde=${des}`); };
  await Promise.all([otro('hu50.sup', '/supervisor/reportes', 'ui-11-reporte-supervisor.png'), otro('hu50.admin', '/admin/reportes', 'ui-12-reporte-movil.png', true), reporte(), trab('hu50.r2.alta1500', 'ui-09-trabajador-alta-1500-vencido.png'), trab('hu50.nuevo.electricista', 'ui-10-electricista-movil.png', true)]);
  await b.close(); fs.writeFileSync(path.join(EV, 'ui-reporte-consola.txt'), '$ node ui-reporte.cjs\n' + log.join('\n')); console.log(log.join('\n'));
})().catch(e => { console.error(e); process.exit(1); });
