// QA HU-20 (APO-97): convierte las salidas de la ronda en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_hu20.mjs <carpeta de la ronda>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const navegador = [process.env.QA_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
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

const api = JSON.parse(leer('hu20-api.json'));
const ca1 = JSON.parse(leer('hu20-navegador-ca1.json'));
const ca2 = JSON.parse(leer('hu20-navegador-ca2.json'));
const de = (src, cps) => src.resultados.filter(r => cps.includes(r.cp));

let g = de(api, ['CP-216', 'CP-217', 'CP-218', 'CP-219', 'CP-220']);
capturar('EV-HU20-01_api-tramo-imagenes-render', pagina('CA1 y detalle 1 · Tramo, URLs firmadas, imágenes WebP por diapositiva y errores del render (CP-216 a CP-220)', pie(g, api, 'API real 127.0.0.1:3120 + S3 local'), tabla(g)), 1250);
g = de(api, ['CP-225', 'CP-226']);
capturar('EV-HU20-02_api-aislamiento-roles-firma', pagina('Aislamiento entre empresas, roles y firma de las URLs (CP-225, CP-226)', pie(g, api, 'API real 127.0.0.1:3120 + S3 local'), tabla(g)), 1000);
g = de(ca1, ['CP-214', 'CP-215']);
const dev = ['lento', 'tipico'].map(p => esc(leer(`ca1-script-dev-${p}.txt`).trim())).join('\n\n');
capturar('EV-HU20-03_ca1-medicion-4g', pagina('CA1 · Primera diapositiva con 4G simulado (CP-214, CP-215)', pie(g, ca1, 'Edge + Playwright · celular 375×812 ×2 · build de producción :4173') + ' · tiempo QA = clic/navegación → imagen 1 cargada en pantalla',
  `${tabla(g)}<h2>Script del dev (medir-primera-diapositiva.mjs, 5 repeticiones, mismo build)</h2><pre>${dev}</pre>`), 820);
g = ca2.resultados;
capturar('EV-HU20-04_e2e-visor', pagina('CA2 y visor · E2E en PC 1920 px y celular 375 px (CP-218 a CP-226)', pie(g, ca2, 'Edge + Playwright · build de producción :4173'), tabla(g)), 1250);
const jest = JSON.parse(leer('api-jest.json'));
const suites = jest.testResults.map(t => `${t.status === 'passed' ? '✔' : '✖'} ${t.name.replace(/^.*apps[\\/]api[\\/]/, '')} · ${t.assertionResults.filter(a => a.status === 'passed').length}/${t.assertionResults.length}`).join('\n');
const tail = f => esc(leer(f).trim().split(/\r?\n/).slice(-6).join('\n'));
capturar('EV-HU20-05_regresion', pagina('Regresión · suites del repositorio sobre dev (CP-227)', `Jest ${jest.numPassedTests}/${jest.numTotalTests} en ${jest.numTotalTestSuites} suites · commit ${commit}`,
  `<pre>${esc(suites)}</pre><h2>node --test (API: render e inspección)</h2><pre>${tail('api-node-test.txt')}</pre><h2>node --test (cliente: zoom y subida)</h2><pre>${tail('client-node-test.txt')}</pre><h2>tsc (build API) · tsc -b y lint del cliente</h2><pre>${tail('api-tsc-build.txt')}\n${tail('client-tsc.txt')}\n${tail('client-lint.txt')}</pre>` +
  (existsSync(join(dir, 'regresion-hu19-api.txt')) ? `<h2>Regresión HU-19 (verificar_hu19_api.mjs)</h2><pre>${tail('regresion-hu19-api.txt')}</pre>` : '')), 1500);
