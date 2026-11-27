// Convierte los resultados de Jest (JSON) y los logs de evidencia en HTML y PNG
// (Edge/Chrome headless). Uso: node qa/apollo/scripts/render_evidencias.mjs <carpeta HU>
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const navegador = [
  process.env.QA_NAVEGADOR,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p));

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial,sans-serif;margin:16px;color:#1f2937}h1{font-size:16px;margin:0 0 4px;color:#0b2545}
.sub{color:#6b7280;margin-bottom:10px}table{border-collapse:collapse;width:100%}th{background:#0b2545;color:#fff;text-align:left;padding:4px 6px}
td{padding:3px 6px;border-bottom:1px solid #e5e7eb}tr:nth-child(even) td{background:#f8fafc}.ok{color:#15803d;font-weight:600}.ko{color:#b91c1c;font-weight:600}
pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;white-space:pre-wrap;font:12px Consolas,monospace}`;

function capturar(html, png, alto) {
  writeFileSync(html.replace(/\.png$/, '.html'), '');
  if (!navegador) return console.warn('Sin navegador: no se generó', png);
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${png}`,
    `--window-size=1100,${alto}`, pathToFileURL(html).href], { stdio: 'ignore' });
  console.log('PNG', basename(png));
}

function paginaJest(archivo, titulo, filtro) {
  const r = JSON.parse(readFileSync(join(dir, archivo), 'utf8'));
  const filas = [];
  for (const s of r.testResults) for (const a of s.assertionResults) {
    if (filtro && !filtro(a)) continue;
    filas.push(`<tr><td>${esc(a.ancestorTitles.slice(1).join(' › ') || a.ancestorTitles[0] || '')}</td><td>${esc(a.title)}</td><td class="${a.status === 'passed' ? 'ok' : 'ko'}">${a.status === 'passed' ? 'Aprobada' : 'Fallida'}</td></tr>`);
  }
  const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><h1>${esc(titulo)}</h1>
<div class="sub">${r.numPassedTests} aprobadas · ${r.numFailedTests} fallidas · ${r.numTotalTests} total · ${new Date(r.startTime).toLocaleString('es-PE', { timeZone: 'America/Lima' })}</div>
<table><tr><th>Grupo</th><th>Prueba</th><th>Resultado</th></tr>${filas.join('')}</table>`;
  return { html, n: filas.length };
}

function escribir(nombre, html, filas) {
  const ruta = join(dir, `${nombre}.html`);
  writeFileSync(ruta, html);
  if (!navegador) return;
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${join(dir, nombre + '.png')}`,
    `--window-size=1100,${Math.min(140 + filas * 30, 4000)}`, pathToFileURL(ruta).href], { stdio: 'ignore' });
  console.log('PNG', `${nombre}.png`);
}

// Configuración por HU (nombre de la carpeta de evidencias)
const CONFIG = {
  HU01: {
    suites: [['jest-qa-hu01.json', 'APO-2 · HU-01 · Suite QA de API (qa-hu01-empresas.e2e-spec.ts)', 'EV-HU01-01_suite_qa_api']],
    regresion: ['regresion-unitaria.json', 'EV-HU01-02_regresion_unitaria', '795c7d8'],
  },
  HU02: {
    suites: [
      ['jest-qa-hu02-r3.json', 'APO-7 · HU-02 · Suite QA de API (qa-hu02-empresas.e2e-spec.ts) · corrida 3 de 3', 'EV-HU02-01_suite_qa_api'],
      ['regresion-qa-hu01.json', 'Regresión · APO-2 HU-01 (qa-hu01-empresas.e2e-spec.ts) sobre el código de HU-02', 'EV-HU02-03_regresion_qa_hu01'],
    ],
    regresion: ['regresion-unitaria.json', 'EV-HU02-02_regresion_unitaria', '795c7d8'],
  },
  HU08: {
    suites: [
      ['jest-qa-hu08-r3.json', 'APO-38 · HU-08 · Suite QA de API (qa-hu08-usuarios.e2e-spec.ts) · corrida 3 de 3', 'EV-HU08-01_suite_qa_api'],
      ['regresion-qa-hu01.json', 'Regresión · APO-2 HU-01 (qa-hu01-empresas.e2e-spec.ts) sobre el código de HU-08', 'EV-HU08-03_regresion_qa_hu01'],
      ['regresion-qa-hu02.json', 'Regresión · APO-7 HU-02 (qa-hu02-empresas.e2e-spec.ts) sobre el código de HU-08', 'EV-HU08-04_regresion_qa_hu02'],
    ],
    regresion: ['regresion-unitaria.json', 'EV-HU08-02_regresion_unitaria', '795c7d8'],
  },
  // Ronda 2 (retest DEF-01): QA_CONFIG=HU01_R2 node qa/apollo/scripts/render_evidencias.mjs qa/apollo/03_Evidencias/HU01
  HU01_R2: {
    suites: [['jest-qa-hu01-R2-r3.json', 'APO-2 · HU-01 · Ronda 2 · Suite QA de API sin NODE_PATH (qa-hu01-empresas.e2e-spec.ts) · corrida 3 de 3', 'EV-HU01-R2-01_suite_qa_api']],
    regresion: ['regresion-unitaria-R2.json', 'EV-HU01-R2-02_regresion_unitaria', '6ad37c8'],
  },
  // Ronda 2 (retest): QA_CONFIG=HU08_R2 node qa/apollo/scripts/render_evidencias.mjs qa/apollo/03_Evidencias/HU08
  HU08_R2: {
    suites: [
      ['ronda2-jest-qa-hu08-c3.json', 'APO-38 · HU-08 · Ronda 2 · Suite QA de API (qa-hu08-usuarios.e2e-spec.ts) · corrida 3 de 3', 'EV-HU08-R2-01_suite_qa_api'],
      ['ronda2-regresion-qa-hu01.json', 'Ronda 2 · Regresión APO-2 HU-01 (qa-hu01-empresas.e2e-spec.ts)', 'EV-HU08-R2-03_regresion_qa_hu01'],
      ['ronda2-regresion-qa-hu02.json', 'Ronda 2 · Regresión APO-7 HU-02 (qa-hu02-empresas.e2e-spec.ts)', 'EV-HU08-R2-04_regresion_qa_hu02'],
    ],
    regresion: ['ronda2-regresion-unitaria.json', 'EV-HU08-R2-02_regresion_unitaria', '453c05a'],
  },
};
const cfg = CONFIG[process.env.QA_CONFIG ?? basename(dir)];
if (!cfg) throw new Error(`Sin configuración para ${basename(dir)}`);
// 1) Suites QA
for (const [archivo, titulo, nombre] of cfg.suites) {
  const p = paginaJest(archivo, titulo);
  escribir(nombre, p.html, p.n);
}
// 2) Regresión unitaria (resumen por archivo)
const [archReg, nombreReg, commitReg] = cfg.regresion;
const reg = JSON.parse(readFileSync(join(dir, archReg), 'utf8'));
const filasReg = reg.testResults.map((s) => {
  const ok = s.assertionResults.filter((a) => a.status === 'passed').length;
  return `<tr><td>${esc(basename(s.name))}</td><td>${s.assertionResults.length}</td><td class="ok">${ok}</td><td class="${ok === s.assertionResults.length ? 'ok' : 'ko'}">${s.assertionResults.length - ok}</td></tr>`;
});
escribir(nombreReg, `<!doctype html><meta charset="utf-8"><style>${css}</style><h1>Regresión unitaria de la API (Jest, src/**/*.spec.ts)</h1>
<div class="sub">${reg.numPassedTests} aprobadas · ${reg.numFailedTests} fallidas · ${reg.numTotalTests} total · commit ${commitReg}</div>
<table><tr><th>Archivo</th><th>Pruebas</th><th>Aprobadas</th><th>Fallidas</th></tr>${filasReg.join('')}</table>`, filasReg.length + 2);
// 3) Logs de evidencia
for (const log of readdirSync(dir).filter((f) => f.endsWith('.log'))) {
  const texto = readFileSync(join(dir, log), 'utf8');
  const nombre = log.replace(/\.log$/, '');
  escribir(nombre, `<!doctype html><meta charset="utf-8"><style>${css}</style><h1>${esc(nombre)}</h1><pre>${esc(texto)}</pre>`, texto.split('\n').length * 0.7);
}
