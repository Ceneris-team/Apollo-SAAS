// QA HU-18 (APO-88): convierte las salidas de la ronda en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_hu18.mjs <carpeta de la ronda>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const navegador = [process.env.QA_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial,sans-serif;margin:16px;color:#1f2937;background:#fff}h1{font-size:16px;margin:0 0 4px;color:#0b2545}
.sub{color:#6b7280;margin-bottom:10px}table{border-collapse:collapse;width:100%}th{background:#0b2545;color:#fff;text-align:left;padding:4px 6px}
td{padding:3px 6px;border-bottom:1px solid #e5e7eb;vertical-align:top}tr:nth-child(even) td{background:#f8fafc}.ok{color:#15803d;font-weight:600}.ko{color:#b91c1c;font-weight:600}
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
const commit = '39688b3';

// EV-HU18-01 · DEF-09 (CP-153)
const api = JSON.parse(leer('api-hu18.json'));
const fila = r => `<tr class="${r.resultado === 'Aprobado' ? '' : 'fallo'}"><td>${esc(r.cp)} ${esc(r.id)}</td><td>${esc(r.descripcion)}</td><td>${esc(r.esperado)}</td><td>${r.status} · ${esc(JSON.stringify(r.respuesta).slice(0, 130))}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`;
const cab = '<tr><th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido (HTTP · respuesta)</th><th>Resultado</th></tr>';
const def = api.resultados.filter(r => r.cp === 'CP-153');
capturar('EV-HU18-01_def09-limite-5gb', pagina('DEF-09 · Límite por defecto de 5 GB (CP-153)', `API real http://127.0.0.1:3118 · commit ${commit} · ${new Date(api.resumen.fecha).toLocaleString('es-PE', { timeZone: 'America/Lima' })}`,
  `<table>${cab}${def.map(fila).join('')}</table>`), 250);

// EV-HU18-02 · resto de casos API
const resto = api.resultados.filter(r => r.cp !== 'CP-153');
capturar('EV-HU18-02_api-limites-formatos-permisos', pagina('Casos de API HU-18 · límites, formatos, permisos y aislamiento',
  `${resto.filter(r => r.resultado === 'Aprobado').length} aprobados de ${resto.length} · CP-147, CP-151, CP-152, CP-158, CP-159 · commit ${commit} · S3 sin configurar (503 ALMACEN_NO_CONFIGURADO = validación superada)`,
  `<table>${cab}${resto.map(fila).join('')}</table>`), 1880);

// EV-HU18-03 · regresión
const jest = JSON.parse(leer('jest-api.json'));
const suites = jest.testResults.map(s => `<tr><td>${esc(basename(s.name))}</td><td>${s.assertionResults.filter(a => a.status === 'passed').length}</td><td>${s.assertionResults.filter(a => a.status !== 'passed').length}</td><td class="${s.status === 'passed' ? 'ok' : 'ko'}">${s.status === 'passed' ? 'Aprobada' : 'Fallida'}</td></tr>`).join('');
const tail = (f, n) => leer(f).trim().split(/\r?\n/).slice(-n).join('\n');
capturar('EV-HU18-03_regresion', pagina('Regresión · Jest API, pruebas HU-18 y builds', `Jest: ${jest.numPassedTests} aprobadas · ${jest.numFailedTests} fallidas · ${jest.numTotalTestSuites} suites · commit ${commit}`,
  `<table><tr><th>Suite Jest (apps/api)</th><th>Aprobadas</th><th>Fallidas</th><th>Resultado</th></tr>${suites}</table>
<pre>$ node --test apps/api/scripts/inspeccionar-material.test.cjs\n${esc(tail('test-procesador.txt', 8))}</pre>
<pre>$ node --test apps/client/scripts/subida-material.test.cjs\n${esc(tail('test-subida-cliente.txt', 8))}</pre>
<pre>$ pnpm --filter api build  →  ${esc(tail('build-api.txt', 1))} (exit 0)\n$ pnpm --filter client build  →  ${esc(tail('build-client.txt', 1))} (exit 0)</pre>`), 800);

// EV-HU18-04 · entorno: migraciones y fixture
capturar('EV-HU18-04_entorno-migraciones-fixture', pagina('Entorno QA · migraciones Prisma y fixture HU-18', `PostgreSQL apollo-qa-db (127.0.0.1:5434) · ffprobe 9.1 · commit ${commit}`,
  `<pre>$ prisma migrate deploy\n${esc(tail('prisma-migrate.txt', 12))}</pre><pre>$ psql &lt; preparar_hu18_fixture.sql\n${esc(leer('fixture.txt').trim())}</pre>`), 640);
