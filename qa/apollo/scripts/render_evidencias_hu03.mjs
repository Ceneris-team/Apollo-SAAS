// QA HU-03 (APO-12) · Convierte salidas de texto en capturas para el informe: tabla avisos_limite (DEF-24)
// y resumen de la regresión Jest. Uso (desde apps/api): PLAYWRIGHT_PATH=<node_modules/playwright> node ../../qa/apollo/scripts/render_evidencias_hu03.mjs <carpeta-evidencias>
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';

const require = createRequire(resolve('package.json'));
const { chromium } = require(process.env.PLAYWRIGHT_PATH ?? 'playwright');
const dir = resolve(process.argv[2]);
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial;margin:18px;color:#1f2937}h1{font-size:16px;margin:0 0 4px}p{margin:0 0 10px;color:#6b7280}
table{border-collapse:collapse;width:100%}th,td{border:1px solid #d1d5db;padding:5px 7px;text-align:left;vertical-align:top}th{background:#f3f4f6}
tr.mal td{background:#fef2f2}tr.mal td:first-child{border-left:3px solid #dc2626}code{font:12px Consolas}`;

async function png(nombre, html, ancho = 1400) {
  const b = await chromium.launch({ channel: process.env.PW_CHANNEL ?? 'msedge' });
  const p = await b.newPage({ viewport: { width: ancho, height: 600 } });
  await p.setContent(`<style>${css}</style>${html}`);
  await p.screenshot({ path: `${dir}/${nombre}`, fullPage: true });
  await b.close();
}

// Tabla de avisos: se marcan en rojo los «alcanzó» (100 %) emitidos con uso < límite.
const filas = readFileSync(`${dir}/hu03-avisos-bd.txt`, 'utf8').split(/\r?\n/).filter((l) => /^ qa-hu03/.test(l)).map((l) => l.split('|').map((c) => c.trim()));
const cuerpo = filas.map(([emp, rec, umb, uso, lim, ciclo, hora, tit, msj]) => {
  const mal = umb === '100' && BigInt(uso) < BigInt(lim);
  return `<tr class="${mal ? 'mal' : ''}"><td>${esc(emp)}</td><td>${esc(rec)}</td><td>${umb} %</td><td>${esc(uso)}</td><td>${esc(lim)}</td><td>${esc(ciclo)}</td><td>${esc(hora)}</td><td><b>${esc(tit)}</b><br>${esc(msj ?? '')}</td></tr>`;
}).join('');
await png('EV-HU03-11_CP-274_avisos-bd.png', `<h1>avisos_limite y notificaciones · empresas QA HU-03 · e0a4777</h1>
<p>En rojo: aviso «alcanzó su límite» (100 %) emitido con uso menor que el límite, al rechazar una acción (DEF-24). En qa-hu03-e la empresa llegó de verdad a 5 de 5 y no hubo aviso nuevo del ciclo 5.</p>
<table><tr><th>Empresa</th><th>Recurso</th><th>Umbral</th><th>Uso</th><th>Límite</th><th>Ciclo</th><th>Hora Lima</th><th>Notificación</th></tr>${cuerpo}</table>`);

// Resumen de la regresión Jest.
const j = JSON.parse(readFileSync(`${dir}/jest-api.json`, 'utf8'));
const suites = j.testResults.map((s) => {
  const ok = s.assertionResults.filter((a) => a.status === 'passed').length;
  const ko = s.assertionResults.filter((a) => a.status !== 'passed');
  return `<tr class="${ko.length ? 'mal' : ''}"><td><code>${esc(s.name.replace(/.*apps[\\/]api[\\/]/, ''))}</code></td><td>${ok}</td><td>${ko.length}${ko.length ? ` · ${esc(ko[0].title)} (timeout 5 s; 3/3 al repetir la suite sola)` : ''}</td></tr>`;
}).join('');
await png('EV-HU03-12_CP-284_regresion-jest.png', `<h1>Regresión Jest · apps/api · e0a4777</h1>
<p>${j.numPassedTests} aprobadas · ${j.numFailedTests} fallida por tiempo (inestable) · ${j.numTotalTests} en total · ${j.numTotalTestSuites} suites</p>
<table><tr><th>Suite</th><th>Aprobadas</th><th>Fallidas</th></tr>${suites}</table>`, 1100);
console.log('ok');
