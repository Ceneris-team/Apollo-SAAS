// QA HU-20 (APO-97) · RONDA 2: convierte las salidas de la ronda 2 en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_hu20_r2.mjs <carpeta de la ronda>
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

const dir = resolve(process.argv[2] ?? '.');
const navegador = [process.env.QA_NAVEGADOR, 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe'].find(p => p && existsSync(p));
const esc = s => String(s).replace(/[&<>]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]);
const css = `body{font:13px Segoe UI,Arial,sans-serif;margin:16px;color:#1f2937;background:#fff}h1{font-size:16px;margin:0 0 4px;color:#0b2545}h2{font-size:14px;margin:14px 0 4px;color:#0b2545}
.sub{color:#6b7280;margin-bottom:10px}table{border-collapse:collapse;width:100%;table-layout:fixed;margin-bottom:6px}col.f{width:9%}col.c{width:7%}col.e{width:30%}col.x{width:20%}col.o{width:25%}col.r{width:9%}th{background:#0b2545;color:#fff;text-align:left;padding:4px 6px}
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
const ok = r => r.resultado === 'Aprobado';
const tabla = (rs, conFase = false) => `<table><colgroup>${conFase ? '<col class=f>' : ''}<col class=c><col class=e><col class=x><col class=o><col class=r></colgroup><tr>${conFase ? '<th>Tipo</th>' : ''}<th>Caso</th><th>Escenario</th><th>Esperado</th><th>Obtenido</th><th>Resultado</th></tr>${rs.map(r => `<tr class="${ok(r) ? '' : 'fallo'}">${conFase ? `<td>${esc(r.fase)}</td>` : ''}<td>${esc(r.cp)}${r.def ? `<br>${esc(r.def)}` : ''}</td><td>${esc(r.nombre)}</td><td>${esc(r.esperado)}</td><td>${esc(String(r.obtenido).slice(0, 200))}</td><td class="${ok(r) ? 'ok' : 'ko'}">${r.resultado}</td></tr>`).join('')}</table>`;
const pie = (rs, fecha, extra = '') => `${rs.filter(ok).length} aprobadas de ${rs.length} · ${extra}commit ${commit} · ${lima(fecha)}`;

// 01 · API: smoke, sanity, re-testing DEF-16 y seguridad funcional
const r2 = JSON.parse(leer('hu20-r2-api.json'));
capturar('EV-HU20-R2-01_api-def16-seguridad', pagina('Smoke, sanity, re-testing de DEF-16 y seguridad funcional del Trabajador · CP-225, CP-226',
  pie(r2.resultados, r2.fecha, 'API real 127.0.0.1:3120 · '), tabla(r2.resultados, true)), 2300);

// 02 · E2E del Trabajador (DEF-16)
const t = JSON.parse(leer('hu20-r2-navegador-trabajador.json'));
capturar('EV-HU20-R2-02_e2e-trabajador', pagina('E2E · el Trabajador abre las diapositivas desde «Mis capacitaciones» · PC 1920 y celular 375 ×3 · DEF-16',
  pie(t.resultados, t.fecha, 'Edge + Playwright · build de producción :4173 · '), tabla(t.resultados)), 900);

// 03 · Zoom por pantalla (DEF-17 y DEF-42)
const z = JSON.parse(leer('hu20-r2-navegador-zoom.json'));
const filasZ = z.mediciones.zoom.map(m => `<tr class="${m.zoomMax > 105 && m.relacion >= 0.98 ? '' : 'fallo'}"><td>${esc(m.pantalla)}</td><td>${m.dpr}</td><td>${m.anchoAjustado} px</td><td>${m.zoomMax} %</td><td>${m.imagen} px en ${Math.round(m.imagen / m.relacion)} px físicos · ${m.relacion}</td><td>${esc(m.titulo)}</td><td class="${m.zoomMax > 105 && m.relacion >= 0.98 ? 'ok' : 'ko'}">${m.zoomMax > 105 && m.relacion >= 0.98 ? 'Aprobado' : 'Fallido'}</td></tr>`).join('');
capturar('EV-HU20-R2-03_zoom-por-pantalla', pagina('Re-testing DEF-17 · zoom máximo por pantalla y densidad (CP-223) · DEF-42 en pantallas de alta densidad',
  pie(z.resultados, z.fecha, 'Edge + Playwright · '),
  `<table><tr><th>Pantalla</th><th>Densidad</th><th>Ancho ajustado</th><th>Zoom máximo</th><th>Nitidez en el máximo (origen / físicos)</th><th>Botón «+» en el tope</th><th>Resultado</th></tr>${filasZ}</table>
   <h2>Verificaciones</h2>${tabla(z.resultados)}
   <h2>Fórmula del arreglo (zoom.ts · zoomMaximo)</h2><pre>zoomMax = 2560 / (ancho ajustado × densidad), entre 100 % y 500 %
Laptop 1440 ×2 : 2560 / (1383 × 2)   = 0,93 → 100 %  (no se puede ampliar)
Monitor 2560 ×1,5: 2560 / (2343 × 1,5) = 0,73 → 100 %  (no se puede ampliar)</pre>`), 1900);

// 04 · Sondeo y textos (DEF-18 y DEF-19)
const s = JSON.parse(leer('hu20-r2-navegador-sondeo.json'));
const pet = (s.mediciones.sondeoListo?.peticiones ?? []).map(p => `${p.s} s · ${p.estado}`).join('\n');
capturar('EV-HU20-R2-04_sondeo-textos', pagina('Re-testing DEF-18 (el visor se actualiza solo) y DEF-19 (textos de los estados) · CP-220',
  pie(s.resultados, s.fecha, 'Edge + Playwright · material 311 en PROCESANDO por SQL · '),
  `${tabla(s.resultados)}<h2>Consultas del visor (PROCESANDO → LISTO a los 40 s)</h2><pre>${esc(pet)}</pre>`), 1150);

// 05 · Regresión de la HU (casos aprobados en la R1): API, E2E y CA1
const a1 = JSON.parse(leer('hu20-api.json'));
const c2 = JSON.parse(leer('hu20-navegador-ca2.json'));
const c1 = JSON.parse(leer('hu20-navegador-ca1.json'));
const notaR1 = `<p>Los «Fallido» de esta tabla son <b>pasos de la R1 cuyo esperado cambió con los arreglos</b>: zoom 500 % (ahora el tope nítido, DEF-17), doble toque medido con cajaW/5 y Trabajador en un borrador sin asignar (ahora 404, DEF-16). Se repiten con el esperado nuevo en EV-HU20-R2-01 a 03.</p>`;
capturar('EV-HU20-R2-05_regresion-hu20', pagina('Regresión de la historia · scripts de la ronda 1 sin cambios (CP-214 a CP-226)',
  `API ${a1.resultados.filter(ok).length}/${a1.resultados.length} · E2E CA2 ${c2.resultados.filter(ok).length}/${c2.resultados.length} · CA1 ${c1.resultados.filter(ok).length}/${c1.resultados.length} · commit ${commit} · ${lima(a1.fecha)}`,
  `${notaR1}<h2>API (verificar_hu20_api.mjs)</h2>${tabla(a1.resultados)}<h2>E2E CA2 (verificar_hu20_navegador.mjs ca2)</h2>${tabla(c2.resultados)}<h2>CA1 en 4G (verificar_hu20_navegador.mjs ca1)</h2>${tabla(c1.resultados)}`), 4200);

// 06 · Regresión base: Jest, pruebas del cliente, tsc y lint
const jest = JSON.parse(leer('jest-api.json'));
const suites = jest.testResults.map(x => `<tr><td>${esc(basename(x.name))}</td><td>${x.assertionResults.length}</td><td class="${x.status === 'passed' ? 'ok' : 'ko'}">${x.status}</td></tr>`).join('');
const cola = (f, n = 8) => existsSync(join(dir, f)) ? leer(f).trim().split(/\r?\n/).filter(l => l.trim()).slice(-n).join('\n') : '(sin salida)';
capturar('EV-HU20-R2-06_regresion-base', pagina('Regresión base · Jest API, pruebas del cliente, tsc y lint del producto',
  `Jest ${jest.numPassedTests}/${jest.numTotalTests} en ${jest.numTotalTestSuites} suites · reporte jest-stare en jest-stare/index.html · commit ${commit}`,
  `<table><tr><th>Suite</th><th>Pruebas</th><th>Estado</th></tr>${suites}</table>
   <h2>Pruebas del cliente (pnpm --filter client test)</h2><pre>${esc(cola('client-test.txt', 12))}</pre>
   <h2>tsc API (tsconfig.build.json) y cliente (tsc -b)</h2><pre>api: ${esc(cola('api-tsc.txt', 3) || 'sin errores')}\nclient: ${esc(cola('client-tsc.txt', 3) || 'sin errores')}</pre>
   <h2>Lint (eslint src + test de dev · oxlint + eslint cliente)</h2><pre>${esc(cola('api-lint.txt', 3) || 'api: 0 problemas')}\n${esc(cola('client-lint.txt', 3))}</pre>
   <h2>Aislamiento RLS</h2><pre>test:rls 3/3 sobre el mismo commit 216c6ae (regresión de HU-15 R1, 03_Evidencias/HU15/R1/regresion.log).</pre>`), 2000);
