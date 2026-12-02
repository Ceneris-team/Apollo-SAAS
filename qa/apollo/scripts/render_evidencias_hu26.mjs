// QA HU-26 (APO-124): convierte las salidas de la ronda en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_hu26.mjs <carpeta de la ronda>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const navegador = [process.env.QA_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
const esc = s => String(s).replace(/(.)\1{40,}/g, (m, c) => `«${c}» × ${m.length}`).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial,sans-serif;margin:16px;color:#1f2937;background:#fff}h1{font-size:16px;margin:0 0 4px;color:#0b2545}h2{font-size:14px;margin:14px 0 4px;color:#0b2545}
.sub{color:#6b7280;margin-bottom:10px}table{border-collapse:collapse;width:100%;table-layout:fixed}col.c{width:7%}col.e{width:28%}col.x{width:24%}col.o{width:32%}col.r{width:9%}th{background:#0b2545;color:#fff;text-align:left;padding:4px 6px}
td{overflow-wrap:anywhere;padding:3px 6px;border-bottom:1px solid #e5e7eb;vertical-align:top}.ok{color:#15803d;font-weight:600}.ko{color:#b91c1c;font-weight:600}
tr.fallo td{background:#fef2f2}pre{background:#0f172a;color:#e2e8f0;padding:10px;border-radius:6px;white-space:pre-wrap;font:12px Consolas,monospace;margin:6px 0}`;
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
const commit = 'c85abe9 (dev) en qa-elliot 1d3d963';
const lima = iso => new Date(iso).toLocaleString('es-PE', { timeZone: 'America/Lima' });
const cab = '<tr><th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido</th><th>Resultado</th></tr>';
const fila = r => `<tr class="${r.resultado === 'Aprobado' ? '' : 'fallo'}"><td>${esc(r.cp)}</td><td>${esc(r.nombre)}</td><td>${esc(r.esperado)}</td><td>${esc(String(r.obtenido).slice(0, 230))}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`;
const tabla = rs => `<table><colgroup><col class=c><col class=e><col class=x><col class=o><col class=r></colgroup>${cab}${rs.map(fila).join('')}</table>`;
const pie = (rs, d, donde) => `${rs.filter(r => r.resultado === 'Aprobado').length} aprobadas de ${rs.length} · ${donde} · commit ${commit} · ${lima(d.fecha)}`;

const api = JSON.parse(leer('hu26-api.json'));
const ui = JSON.parse(leer('hu26-navegador.json'));
const de = (src, cps) => src.resultados.filter(r => cps.includes(r.cp));
const DONDE = 'API real 127.0.0.1:3120';
let g = de(api, ['CP-228', 'CP-229']);
capturar('EV-HU26-01_api-ca1-tipos', pagina('CA1 y detalle 1 · Crear los 3 tipos y reglas de cada tipo (CP-228, CP-229)', pie(g, api, DONDE), tabla(g)), 1500);
g = de(api, ['CP-231', 'CP-230', 'CP-232']);
capturar('EV-HU26-02_api-ca2-anclaje', pagina('CA2 · Anclar al video, editar/duplicar/eliminar y recortar o borrar cápsulas con preguntas (CP-230 a CP-232)', pie(g, api, DONDE), tabla(g)), 1500);
g = de(api, ['CP-233', 'CP-234', 'CP-235']);
capturar('EV-HU26-03_api-concurrencia-estados-seguridad', pagina('Concurrencia, estados, permisos y aislamiento (CP-233 a CP-235)', pie(g, api, DONDE) + ` · mensajes de class-validator en inglés: ${api.mensajesIngles.length}`, tabla(g)), 1300);
g = ui.resultados;
const med = ui.medidas.map(m => `esperado ${m.esperado} s · velocidad ${m.velocidad}× → pausa en ${m.pausaEn?.toFixed(3)} s (diferencia ${(m.pausaEn - m.esperado).toFixed(3)} s)`).join('\n');
capturar('EV-HU26-04_e2e-formulario-pausa', pagina('CA1 y CA2 en el navegador · formulario, selector de momento y pausa del video (CP-234 a CP-241)', pie(g, ui, 'Edge + Playwright · build de producción :4173 · PC 1440 y celular 375 ×2'), `${tabla(g)}<h2>Pausa medida (video.currentTime al aparecer la pregunta)</h2><pre>${esc(med)}</pre>`), 1300);
const jest = JSON.parse(leer('api-jest.json'));
const suites = jest.testResults.map(t => `${t.status === 'passed' ? '✔' : '✖'} ${t.name.replace(/^.*apps[\\/]api[\\/]/, '')} · ${t.assertionResults.filter(a => a.status === 'passed').length}/${t.assertionResults.length}`).join('\n');
const tail = f => esc(leer(f).trim().split(/\r?\n/).slice(-4).join('\n'));
capturar('EV-HU26-05_regresion', pagina('Regresión · suites del repositorio, HU-19 y humo de HU-20 (CP-242)', `Jest ${jest.numPassedTests}/${jest.numTotalTests} en ${jest.numTotalTestSuites} suites (1 timeout de HU-09 por carga; 3/3 al repetir) · commit ${commit}`,
  `<pre>${esc(suites)}</pre><h2>Reintento de la suite de HU-09</h2><pre>${tail('api-jest-reintento-hu09.txt')}</pre><h2>tsc (build API) · tsc -b y lint del cliente</h2><pre>${tail('api-tsc-build.txt')}\n${tail('client-tsc.txt')}\n${tail('client-lint.txt')}</pre><h2>Regresión HU-19 (verificar_hu19_api.mjs)</h2><pre>${tail('regresion-hu19-api.txt')}</pre><h2>Humo HU-20</h2><pre>${tail('regresion-hu20-humo.txt')}</pre>`), 1500);
