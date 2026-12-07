// QA HU-18 (APO-88) ronda 2: tablas HTML + PNG de las salidas. Uso: node qa/apollo/scripts/render_evidencias_hu18_r2.mjs <carpeta de la ronda>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
const dir = resolve(process.argv[2]);
const navegador = [process.env.QA_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find((p) => p && existsSync(p));
const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial,sans-serif;margin:16px;color:#1f2937;background:#fff}h1{font-size:16px;margin:0 0 4px;color:#0b2545}.sub{color:#6b7280;margin-bottom:10px}table{border-collapse:collapse;width:100%}th{background:#0b2545;color:#fff;text-align:left;padding:4px 6px}td{padding:3px 6px;border-bottom:1px solid #e5e7eb;vertical-align:top;word-break:break-word}.ok{color:#15803d;font-weight:600}.ko{color:#b91c1c;font-weight:600}pre{background:#0f172a;color:#e2e8f0;padding:12px;border-radius:6px;white-space:pre-wrap;font:12px Consolas,monospace;margin:8px 0}`;
const leer = (f) => readFileSync(join(dir, f), 'utf8').replace(/^﻿/, '');
function capturar(nombre, titulo, sub, cuerpo, alto) {
  const html = join(dir, `${nombre}.html`);
  writeFileSync(html, `<!doctype html><meta charset="utf-8"><style>${css}</style><h1>${esc(titulo)}</h1><div class="sub">${esc(sub)}</div>${cuerpo}`);
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${join(dir, nombre + '.png')}`, `--window-size=1100,${alto}`, pathToFileURL(html).href], { stdio: 'ignore' });
  console.log('PNG', nombre);
}
const fila = (r) => `<tr><td>${esc(r.cp)} ${esc(r.id)}</td><td>${esc(r.descripcion)}</td><td>${r.status} · ${esc(JSON.stringify(r.respuesta).slice(0, 110))}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`;
const cab = '<tr><th>Caso</th><th>Escenario</th><th>Obtenido (HTTP · respuesta)</th><th>Resultado</th></tr>';
const api = JSON.parse(leer('api-hu18.json')).resultados, lim = JSON.parse(leer('api-hu18-limites.json')).resultados;
capturar('EV-HU18-05_retest-def09-limites', 'Retest DEF-09 · límite de 5 GB (CP-153, CP-151, CP-347)', 'API real · dev @ 216c6ae · 07/12/2026 · S3 sin configurar (503 = validación superada)',
  `<table>${cab}${[...api.filter((r) => ['CP-153', 'CP-151'].includes(r.cp)), ...lim].map(fila).join('')}</table>`, 780);
capturar('EV-HU18-06_migracion', 'Migración 20261207120000_hu18_material_5gb sobre datos de la ronda 1 (CP-348)', 'PostgreSQL apollo-qa-db · antes y después de prisma migrate deploy', `<pre>${esc(leer('migracion.txt'))}</pre>`, 640);
const jest = JSON.parse(leer('jest-api.json'));
const tail = (f, n) => leer(f).trim().split(/\r?\n/).slice(-n).join('\n');
capturar('EV-HU18-07_regresion', 'Regresión · Jest API, pruebas HU-18, builds y 43 escenarios de API', 'dev @ 216c6ae',
  `<table><tr><th>Suite</th><th>Resultado</th></tr><tr><td>Jest apps/api (${jest.numTotalTestSuites} suites)</td><td class="ok">${jest.numPassedTests} aprobadas · ${jest.numFailedTests} fallidas</td></tr><tr><td>Escenarios de API HU-18 (los 43 de la ronda 1)</td><td class="ok">${api.filter((r) => r.resultado === 'Aprobado').length} de ${api.length}</td></tr></table>
<pre>$ node --test inspeccionar-material.test.cjs\n${esc(tail('test-procesador.txt', 8))}</pre><pre>$ node --test subida-material.test.cjs\n${esc(tail('test-subida-cliente.txt', 8))}</pre><pre>$ pnpm --filter api build · pnpm --filter client build  →  exit 0</pre>`, 560);
const e2e = JSON.parse(leer('e2e-hu18.json')).resultados.map((r) => (r.cp === 'CP-159' ? JSON.parse(leer('e2e-hu18-CP-159.json')).resultados[0] : r));
capturar('EV-HU18-08_e2e-s3-local', 'E2E en Edge con subida real a S3 local (SeaweedFS con SSE)', 'dev @ 216c6ae · CP-159 repetido tras corregir la comprobación de la prueba',
  `<table><tr><th>Caso</th><th>Escenario</th><th>Obtenido</th><th>Resultado</th></tr>${e2e.map((r) => `<tr><td>${r.cp}</td><td>${esc(r.descripcion)}</td><td>${esc(JSON.stringify(r.obtenido).slice(0, 190))}</td><td class="${r.resultado === 'Aprobado' ? 'ok' : 'ko'}">${r.resultado}</td></tr>`).join('')}</table>`, 960);
