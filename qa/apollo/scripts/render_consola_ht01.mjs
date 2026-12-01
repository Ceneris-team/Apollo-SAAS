// HT-01 (APO-318) · Convierte extractos de las salidas de consola en PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_consola_ht01.mjs <carpeta de evidencias>
import { readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'

const dir = resolve(process.argv[2] ?? '.')
const navegador = [
  process.env.QA_NAVEGADOR,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
].find((p) => p && existsSync(p))
if (!navegador) throw new Error('Sin Edge/Chrome para capturar')

const esc = (s) => String(s).replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c])
const limpiar = (s) => s.replace(/\x1b\[[0-9;]*m/g, '').replace(/C:\\Users\\[^\s]*?\\scratchpad\\ht01\\repo/g, '<clon>')
const color = (l) =>
  /ERR_|error|Failed:|exit=[1-9]|✖|false\b.*false\b.*false|SIN CONSUMIDORES/.test(l) && !/0 errors|fail 0/.test(l)
    ? 'ko'
    : /exit=0|successful|passed|pass \d|All matched|0 warnings and 0 errors|true\s+│\s*$/.test(l)
      ? 'ok'
      : /^#|^##/.test(l)
        ? 'h'
        : ''

const css = `body{margin:0;background:#fff;font:13px Segoe UI,Arial,sans-serif;color:#1f2937}
.c{padding:14px 18px}h1{font-size:15px;margin:0 0 2px;color:#0b2545}.s{color:#6b7280;font-size:12px;margin-bottom:8px}
pre{margin:0;background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:6px;white-space:pre-wrap;word-break:break-all;font:12px/1.45 Consolas,monospace}
.ok{color:#4ade80;font-weight:600}.ko{color:#f87171;font-weight:600}.h{color:#93c5fd}`

function extracto(archivo, { incluir, max = 40, cabecera = 0 }) {
  const lineas = limpiar(readFileSync(join(dir, archivo), 'utf8')).split(/\r?\n/).filter((l) => !/^Progress:/.test(l))
  const sel = lineas.filter((l, i) => i < cabecera || (incluir ? incluir.test(l) : true))
  return sel.slice(0, max)
}

function png(nombre, titulo, sub, bloques) {
  const cuerpo = bloques
    .map(([t, ls]) => `${t ? `<div class="s" style="margin-top:8px"><b>${esc(t)}</b></div>` : ''}<pre>${ls.map((l) => `<span class="${color(l)}">${esc(l)}</span>`).join('\n')}</pre>`)
    .join('')
  const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="c"><h1>${esc(titulo)}</h1><div class="s">${esc(sub)}</div>${cuerpo}</div>`
  const fHtml = join(dir, nombre.replace(/\.png$/, '.html'))
  writeFileSync(fHtml, html)
  const n = bloques.reduce((a, [, ls]) => a + ls.length + 2, 4)
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${join(dir, nombre)}`, `--window-size=1100,${Math.min(1500, 90 + n * 19)}`, pathToFileURL(fHtml).href], { stdio: 'ignore' })
  console.log('PNG', nombre)
}

const sub = 'Clon limpio de origin/dev @ 052a443 · pnpm 11.25.0 · Node 24.22.3 · Windows 11 · 01/12/2026'

png('EV-HT01-01_CP-182_install-falla-sharp.png', 'EV-HT01-01 · CP-182 · pnpm install --frozen-lockfile termina con exit 1 (3 de 3)', sub, [
  ['Instalación (intento con red estable)', extracto('CP-182_pnpm-install.txt', { incluir: /^# CP|Lockfile is up|Packages: \+|prisma generate|Generated Prisma|ERR_PNPM|approve-builds|^exit=|^real/, max: 9 })],
  ['Repeticiones y estado del clon tras instalar', extracto('CP-182_pnpm-install.txt', { incluir: /^## Rep|ERR_PNPM_IGNORED|^## git|^ M |^\+  sharp|^## pnpm why|^sharp@|^└── api/, max: 22 }).filter((l, i, a) => !(l.startsWith('[ERR') && (i === 0 || !a[i - 1].startsWith('## Rep'))) || i > 0 && a[i - 1].startsWith('## Rep'))],
])

png('EV-HT01-02_CP-183-184-186_comandos-documentados-fallan.png', 'EV-HT01-02 · CP-183/184/186 · pnpm build, test y lint fallan antes de ejecutar por DEF-11', sub, [
  ['pnpm build --force (comando documentado en README)', extracto('CP-183_pnpm-build.txt', { incluir: /Lockfile is up|Already up|ERR_PNPM|approve-builds|Command failed with exit code 1: .*install$|^exit=/, max: 8 }).map((l) => l.replace(/"C:.*pnpm\.mjs" install/, 'pnpm install'))],
  ['pnpm test y pnpm lint (comandos documentados)', extracto('CP-184-186_comandos-documentados.txt', { incluir: /^##|ERR_PNPM|^exit=/, max: 10 })],
])

png('EV-HT01-03_CP-189_contratos-divergentes.png', 'EV-HT01-03 · CP-189 · El mismo dato es válido o inválido según el contrato que se use', sub + ' · @apollo/schemas (zod) frente a apps/api (Ajv y class-validator)', [
  ['', extracto('CP-189_divergencia-contratos.txt', { incluir: /│|┌|├|└|entradas reciben/, max: 14 })],
])

png('EV-HT01-04_CP-183_build-diagnostico-8-de-8.png', 'EV-HT01-04 · CP-183 (diagnóstico) · El código compila: 8 de 8 proyectos sin caché', sub + ' · verify-deps-before-run=false solo para aislar DEF-11', [
  ['', extracto('CP-183_pnpm-build-diagnostico.txt', { incluir: /^# |turbo run|Packages in scope|Running build|:build: \$ |Found 0|Tasks:|Cached:|Time:|^exit=/, max: 22 })],
])

png('EV-HT01-05_CP-184_regresion-639-pruebas.png', 'EV-HT01-05 · CP-184 (diagnóstico) · Regresión: 629 Jest + 10 node --test en verde', sub, [
  ['', extracto('CP-184_pnpm-test-diagnostico.txt', { incluir: /^# |Test Suites:|Tests:|:test: ℹ (tests|pass|fail)|Tasks:|^exit=/, max: 24 })],
])

png('EV-HT01-06_CP-186-187_lint-positivo-y-negativo.png', 'EV-HT01-06 · CP-186/187 · Lint limpio y reglas aplicadas sobre un cambio con violaciones', sub, [
  ['CP-186 · pnpm lint sobre el código de dev', extracto('CP-186_pnpm-lint-diagnostico.txt', { incluir: /^# |Found 0|Tasks:|All matched|^exit=/, max: 8 })],
  ['CP-187 · archivo temporal con violaciones → lint falla, format corrige', extracto('CP-187_lint-negativo.txt', { incluir: /^## |error|problems|Failed:|^exit=|qa-tmp-[a-z-]+\.ts \d|apiSinPuntoYComa = 'x';$/, max: 22 })],
])

png('EV-HT01-07_CP-188-189_estructura-workspace.png', 'EV-HT01-07 · CP-188/189 · Estructura del workspace y uso real de los paquetes', sub, [
  ['', extracto('estructura-workspace.txt', { incluir: /^## Proy|^carpeta|^apps\/|^packages\/|^infra\/|^## Import|^@apollo|^## Workers|start:worker|^apps\/worker\/src/, max: 24 })],
])
