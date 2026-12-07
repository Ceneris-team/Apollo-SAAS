// QA HU-19 (APO-93) · RONDA 2: convierte las salidas de la ronda 2 en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_hu19_r2.mjs <carpeta de la ronda>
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
const commit = '216c6ae';
const lima = iso => new Date(iso).toLocaleString('es-PE', { timeZone: 'America/Lima' });
const cab = '<tr><th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido</th><th>Resultado</th></tr>';
const fila = r => `<tr class="${r.resultado === 'Aprobado' ? '' : 'fallo'}"><td>${esc(r.cp)}</td><td>${esc(r.nombre)}</td><td>${esc(r.esperado)}</td><td>${esc(String(r.obtenido).slice(0, 190))}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`;
const api = JSON.parse(leer('hu19-api.json'));
const grupo = cps => api.resultados.filter(r => cps.includes(r.cp));
const tabla = (rs) => `<table><colgroup><col class=c><col class=e><col class=x><col class=o><col class=r></colgroup>${cab}${rs.map(fila).join('')}</table>`;
const pie = (rs) => `${rs.filter(r => r.resultado === 'Aprobado').length} aprobadas de ${rs.length} · API real 127.0.0.1:3000 · commit ${commit} · ${lima(api.fecha)}`;


const r2 = api.resultados.filter(r => /R2 ·/.test(r.nombre) || ['CP-162', 'CP-163', 'CP-166'].includes(r.cp));
capturar('EV-HU19-R2-01_retest-obs26-obs27', pagina('Re-testing · OBS-26 (mensajes en español) y OBS-27 (rango de PPT sin contar) · CP-162, CP-163, CP-166', pie(r2), tabla(r2)), 2000);
const resto = api.resultados.filter(r => !r2.includes(r));
capturar('EV-HU19-R2-02_api-regresion-hu19', pagina('Regresión · resto de casos API de HU-19 (CP-161, CP-164 a CP-174)', pie(resto), tabla(resto)), 1900);

const ui = JSON.parse(leer('hu19-navegador.json'));
capturar('EV-HU19-R2-03_e2e', pagina('E2E navegador (Edge · Playwright) · re-testing OBS-29 y regresión de UI · DEF-41 en CP-167 a CP-169',
  `${ui.resumen.aprobados} aprobadas de ${ui.resumen.total} · cliente Vite 5173 + API 3000 · commit ${commit} · ${lima(ui.fecha)}`,
  `<table><colgroup><col style="width:7%"><col style="width:24%"><col style="width:20%"><col style="width:27%"><col style="width:8%"><col style="width:14%"></colgroup><tr><th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido</th><th>Resultado</th><th>Captura</th></tr>${ui.resultados.map(r => fila(r).replace('</tr>', `<td>${esc(r.evidencia || '—')}</td></tr>`)).join('')}</table>`), 2100);

capturar('EV-HU19-R2-04_def41-diagnostico', pagina('DEF-41 · El arrastre (ratón y teclado) deja la cápsula en otra posición',
  `diagnostico_hu19_r2_def41.mjs · misma página con y sin el backdrop-filter de .rounded-ds-card (a846beb) · commit ${commit}`,
  `<pre>${esc(leer('diagnostico-def41.txt'))}</pre>`), 520);

const jest = JSON.parse(leer('jest-api.json'));
const suites = jest.testResults.map(s => `<tr><td>${esc(basename(s.name))}</td><td>${s.assertionResults.length}</td><td class="${s.status === 'passed' ? 'ok' : 'ko'}">${s.status}</td></tr>`).join('');
const men = JSON.parse(leer('hu19-r2-mensajes.json'));
capturar('EV-HU19-R2-05_regresion', pagina('Regresión base y de impacto · Jest API, tsc y lint del cliente, mensajes 400 en otros módulos',
  `Jest ${jest.numPassedTests}/${jest.numTotalTests} en ${jest.numTotalTestSuites} suites · mensajes ${men.resumen.aprobados}/${men.resumen.total} · commit ${commit}`,
  `<table><tr><th>Suite Jest (apps/api)</th><th>Pruebas</th><th>Estado</th></tr>${suites}</table>
  <h1 style="margin-top:14px">Cliente</h1><pre>${esc(leer('client-tsc-lint.txt').split(/\r?\n/).filter(l => /exit|Found|Finished|\$/.test(l)).join('\n'))}</pre>
  <h1 style="margin-top:14px">verificar_hu19_r2_mensajes.mjs · traducción global (validacion.ts) en otros módulos</h1>
  <table><colgroup><col style="width:11%"><col style="width:26%"><col style="width:53%"><col style="width:10%"></colgroup><tr><th>Módulo</th><th>Escenario</th><th>Obtenido</th><th>Resultado</th></tr>${men.resultados.map(r => `<tr><td>${esc(r.modulo)}</td><td>${esc(r.nombre)}</td><td>${esc(r.obtenido)}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`).join('')}</table>`), 2600);

capturar('EV-HU19-R2-06_smoke-sanity-entorno', pagina('Smoke, sanity y entorno de la ronda 2',
  `PostgreSQL apollo-qa-db · API compilada (nest build) en :3000 · cliente Vite :5173 · commit ${commit}`,
  `<h1>Smoke y sanity</h1><pre>${esc(leer('smoke-sanity.txt'))}</pre><h1>prisma migrate status</h1><pre>${esc(leer('prisma-migrate-status.txt').split(/\r?\n/).filter(l => l.trim() && !/WARN/.test(l)).join('\n'))}</pre><h1>Fixture preparar_hu19_r2_fixture.sql (empresa_id por RLS)</h1><pre>${esc(leer('fixture.txt'))}</pre>`), 1250);
