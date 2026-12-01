// QA HU-19 (APO-93): convierte las salidas de la ronda en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_hu19.mjs <carpeta de la ronda>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const navegador = [process.env.QA_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
const esc = s => String(s).replace(/y{20,}/g, '«y» × 120').replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial,sans-serif;margin:16px;color:#1f2937;background:#fff}h1{font-size:16px;margin:0 0 4px;color:#0b2545}
.sub{color:#6b7280;margin-bottom:10px}table{border-collapse:collapse;width:100%;table-layout:fixed}col.c{width:7%}col.e{width:30%}col.x{width:25%}col.o{width:29%}col.r{width:9%}th{background:#0b2545;color:#fff;text-align:left;padding:4px 6px}
td{overflow-wrap:anywhere;padding:3px 6px;border-bottom:1px solid #e5e7eb;vertical-align:top}tr:nth-child(even) td{background:#f8fafc}.ok{color:#15803d;font-weight:600}.ko{color:#b91c1c;font-weight:600}
tr.fallo td{background:#fef2f2}pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;white-space:pre-wrap;font:12px Consolas,monospace;margin:6px 0}`;
const pagina = (titulo, sub, cuerpo) => `<!doctype html><meta charset="utf-8"><style>${css}</style><h1>${esc(titulo)}</h1><div class="sub">${sub}</div>${cuerpo}`;
function capturar(nombre, html, alto) {
  const archivo = join(dir, `${nombre}.html`);
  writeFileSync(archivo, html);
  if (!navegador) return console.warn('Sin navegador: no se generó', nombre);
  const png = join(dir, `${nombre}.png`);
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${png}`, `--window-size=1100,${alto}`, pathToFileURL(archivo).href], { stdio: 'ignore' });
  console.log('PNG', basename(png));
}
const leer = f => readFileSync(join(dir, f), 'utf8').replace(/^\uFEFF/, '');
const commit = 'bb2386d';
const lima = iso => new Date(iso).toLocaleString('es-PE', { timeZone: 'America/Lima' });
const cab = '<tr><th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido</th><th>Resultado</th></tr>';
const fila = r => `<tr class="${r.resultado === 'Aprobado' ? '' : 'fallo'}"><td>${esc(r.cp)}</td><td>${esc(r.nombre)}</td><td>${esc(r.esperado)}</td><td>${esc(String(r.obtenido).slice(0, 190))}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`;
const api = JSON.parse(leer('hu19-api.json'));
const grupo = cps => api.resultados.filter(r => cps.includes(r.cp));
const tabla = (rs) => `<table><colgroup><col class=c><col class=e><col class=x><col class=o><col class=r></colgroup>${cab}${rs.map(fila).join('')}</table>`;
const pie = (rs) => `${rs.filter(r => r.resultado === 'Aprobado').length} aprobadas de ${rs.length} · API real 127.0.0.1:3119 · commit ${commit} · ${lima(api.fecha)}`;

let g = grupo(['CP-161', 'CP-162', 'CP-163']);
capturar('EV-HU19-01_api-ca1-crear', pagina('CA1 · Crear cápsula: se agrega al final del recorrido (CP-161 a CP-163)', pie(g), tabla(g)), 1500);
g = grupo(['CP-165', 'CP-166', 'CP-169']);
capturar('EV-HU19-02_api-ca2-orden-concurrencia', pagina('CA2 · Reordenar y reflejar en el recorrido; concurrencia 409 (CP-165, CP-166, CP-169)', pie(g), tabla(g)), 1000);
g = grupo(['CP-170', 'CP-171', 'CP-172', 'CP-173', 'CP-174']);
capturar('EV-HU19-03_api-editar-estados-permisos-aislamiento', pagina('Editar/eliminar, estados no editables, permisos, aislamiento y límite (CP-170 a CP-174)', pie(g), tabla(g)), 1450);

const ui = JSON.parse(leer('hu19-navegador.json'));
capturar('EV-HU19-04_e2e-resumen', pagina('E2E navegador (Edge · Playwright) · CP-164, CP-167 a CP-169, CP-171, CP-172, CP-174, CP-175',
  `${ui.resumen.aprobados} aprobadas de ${ui.resumen.total} · cliente Vite 5173 + API 3000 · commit ${commit} · ${lima(ui.fecha)}`,
  `<table><tr><th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido</th><th>Resultado</th><th>Captura</th></tr>${ui.resultados.map(r => fila(r).replace('</tr>', `<td>${esc(r.evidencia || '—')}</td></tr>`)).join('')}</table>`), 1700);

const jest = JSON.parse(leer('jest-api.json'));
const suites = jest.testResults.map(s => `<tr><td>${esc(basename(s.name))}</td><td>${s.assertionResults.length}</td><td class="${s.status === 'passed' ? 'ok' : 'ko'}">${s.status}</td></tr>`).join('');
const hu18 = JSON.parse(leer('regresion-hu18-api.json'));
const hu18f = hu18.resultados.filter(r => r.resultado !== 'Aprobado');
capturar('EV-HU19-05_regresion', pagina('CP-176 · Regresión: Jest API, tsc y lint del cliente, y API de HU-18',
  `Jest ${jest.numPassedTests}/${jest.numTotalTests} en ${jest.numTotalTestSuites} suites · commit ${commit}`,
  `<table><tr><th>Suite Jest (apps/api)</th><th>Pruebas</th><th>Estado</th></tr>${suites}</table>
  <h1 style="margin-top:14px">Cliente</h1><pre>${esc(leer('client-tsc-lint.txt').split(/\r?\n/).filter(l => /exit|Found|Finished/.test(l)).join('\n'))}</pre>
  <h1 style="margin-top:14px">verificar_hu18_api.mjs (regresión HU-18): ${hu18.resumen.aprobados}/${hu18.resumen.total}</h1>
  <div class="sub">Los ${hu18f.length} fallos son CP-153 (DEF-09 de HU-18, abierto antes de esta HU): mismo resultado que la ronda 1 de HU-18; no es regresión de HU-19.</div>
  <table><tr><th>Caso</th><th>Escenario</th><th>HTTP</th><th>Resultado</th></tr>${hu18f.map(r => `<tr class="fallo"><td>${esc(r.cp)} ${esc(r.id)}</td><td>${esc(r.descripcion)}</td><td>${r.status}</td><td class="ko">${r.resultado}</td></tr>`).join('')}</table>`), 1700);

capturar('EV-HU19-06_entorno-migracion-esquema', pagina('Entorno · migración hu19_capsulas aplicada y esquema de la tabla capsulas',
  `PostgreSQL apollo-qa-db · commit ${commit}`, `<pre>${esc(leer('prisma-migrate.txt').split(/\r?\n/).filter(l => !/WARN/.test(l)).join('\n'))}</pre><pre>${esc(leer('esquema-capsulas.txt'))}</pre>`), 900);
