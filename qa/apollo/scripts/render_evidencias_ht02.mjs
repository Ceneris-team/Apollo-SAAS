// HT-02 (APO-323) · Convierte extractos de las salidas de consola en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_ht02.mjs <carpeta de evidencias>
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
const limpiar = (s) =>
  s
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/C:[\\/]Users[\\/][^\s"']*?scratchpad/gi, '<scratch>')
    .replace(/C:[\\/]Proyectos[\\/]APOLO[\\/]Apollo-SAAS/gi, '<repo>')
const color = (l) =>
  /^FALLA|host resuelto: 127|DATABASE_URL presente: true|variables definidas|nombres:|ERROR: failed|ERR_|exit=[1-9]|✖|fail [1-9]|must be one of|\.env\b.*(incluid|presente)|→ ?200|-> ResponseCode 200/.test(l)
    ? 'ko'
    : /^RIESGO/.test(l)
      ? 'am'
      : /^OK|exit=0|✔|pass \d|passed|Successfully|naming to|DONE/.test(l)
        ? 'ok'
        : /^#/.test(l)
          ? 'h'
          : ''

const css = `body{margin:0;background:#fff;font:13px Segoe UI,Arial,sans-serif;color:#1f2937}
.c{padding:14px 18px}h1{font-size:15px;margin:0 0 2px;color:#0b2545}.s{color:#6b7280;font-size:12px;margin-bottom:8px}
pre{margin:0;background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:6px;white-space:pre-wrap;word-break:break-all;font:12px/1.45 Consolas,monospace}
.ok{color:#4ade80;font-weight:600}.ko{color:#f87171;font-weight:600}.am{color:#fbbf24;font-weight:600}.h{color:#93c5fd}`

function extracto(archivo, { incluir, max = 40 } = {}) {
  const lineas = limpiar(readFileSync(join(dir, archivo), 'utf8'))
    .split(/\r?\n/)
    .filter((l) => l.trim() && !/^Progress:|AI agent detected|^#\d+ \d+\.\d+ Progress/.test(l))
  return (incluir ? lineas.filter((l) => incluir.test(l)) : lineas).slice(0, max)
}

function png(nombre, titulo, sub, bloques) {
  const cuerpo = bloques
    .map(([t, ls]) => `${t ? `<div class="s" style="margin-top:8px"><b>${esc(t)}</b></div>` : ''}<pre>${ls.map((l) => `<span class="${color(l)}">${esc(l)}</span>`).join('\n')}</pre>`)
    .join('')
  const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="c"><h1>${esc(titulo)}</h1><div class="s">${esc(sub)}</div>${cuerpo}</div>`
  const fHtml = join(dir, nombre.replace(/\.png$/, '.html'))
  writeFileSync(fHtml, html)
  const n = bloques.reduce((a, [, ls]) => a + ls.reduce((b, l) => b + Math.ceil((l.length || 1) / 140), 0) + 2, 4)
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${join(dir, nombre)}`, `--window-size=1100,${Math.min(1600, 90 + n * 19)}`, pathToFileURL(fHtml).href], { stdio: 'ignore' })
  console.log('PNG', nombre)
}

const sub = 'origin/dev @ 052a443 · Node 24.22.3 · pnpm 11.25.0 (corepack) · aws-cdk-lib 2.278.0 · Docker 29.9.3 · Windows 11 · 01/12/2026'
const solo = process.argv[3]
const ev = {
  '01': () =>
    png('EV-HT02-01_CP-192_imagen-api-worker-no-se-construye.png', 'EV-HT02-01 · CP-192 · La imagen API/worker que construye cdk deploy falla en pnpm install (DEF-11 de HT-01)', sub, [
      ['docker build -f apps/api/Dockerfile <asset de CDK> (comando del despliegue)', extracto('CP-192_docker-build.txt', { incluir: /ERR_PNPM_IGNORED|approve-builds|>>> RUN|ERROR: failed|^exit=|^real/, max: 8 })],
      ['Diagnóstico QA: mismo Dockerfile con strict-dep-builds=false (solo para aislar DEF-11)', extracto('CP-192_docker-build-diagnostico.txt', { incluir: /^#\d+ \[\d\/\d\] RUN|naming to|^#1[0-2] DONE|^exit=|^real/, max: 12 })],
    ]),
  '02': () =>
    png('EV-HT02-02_CP-192_env-local-dentro-de-la-imagen.png', 'EV-HT02-02 · CP-192 · apps/api/.env viaja en la imagen y la API apunta a 127.0.0.1 en lugar de RDS', sub, [
      ['.dockerignore, asset de CDK e imagen construida (solo nombres de variables, sin valores)', extracto('CP-192_env-en-imagen.txt', { max: 24 })],
      ['Conexión que resuelve la API con las variables que inyecta ECS', extracto('CP-192_conexion-bd-en-imagen.txt', { max: 12 })],
    ]),
  '03': () =>
    png('EV-HT02-03_CP-199_cloudfront-reescribe-403-404-del-api.png', 'EV-HT02-03 · CP-199 · CloudFront convierte los 403/404 del API en index.html con 200', sub, [
      ['Código, plantilla sintetizada y cliente que depende del 403', extracto('CP-199_cloudfront-errores.txt', { max: 30 })],
    ]),
  '04': () =>
    png('EV-HT02-04_CP-193-198_verificacion-plantillas.png', 'EV-HT02-04 · CP-193 a CP-198 · Verificación QA de las plantillas (stage dev)', sub, [
      ['node qa/apollo/scripts/verificar_ht02_cdk.mjs infra/cdk/cdk.out dev <asset>', extracto('CP-193-199_verificacion-plantillas.txt', { incluir: /^(OK|FALLA|RIESGO)|Resumen dev/, max: 26 })],
    ]),
  '05': () =>
    png('EV-HT02-05_CP-191_stages-qa-prod-y-backups.png', 'EV-HT02-05 · CP-191 · Síntesis por stage, stage inválido y diferencias de prod', sub, [
      ['pnpm infra:synth (dev) y cdk synth -c stage=qa | prod | staging', [...extracto('CP-191_infra-synth-dev.txt', { incluir: /Successfully|^exit=/ }), ...extracto('CP-191_infra-synth-stages.txt', { incluir: /^##|^exit=|template\.json|must be one of|unknown-account/, max: 22 })]],
      ['Verificador QA en qa y prod (resumen) y RDS por stage', extracto('CP-193-199_verificacion-plantillas.txt', { incluir: /^## stage=(qa|prod)|Resumen (qa|prod)|MultiAZ/, max: 10 })],
    ]),
  '06': () =>
    png('EV-HT02-06_CP-190-202_regresion-infra-y-api.png', 'EV-HT02-06 · CP-190/202 · Suite @apollo/infra 4/4 y regresión de la API 629/629', sub, [
      ['pnpm --filter @apollo/infra test (comando documentado)', extracto('CP-190_infra-test.txt', { incluir: /ERR_PNPM_IGNORED|^exit=/, max: 3 })],
      ['Mismo comando en diagnóstico (verify-deps-before-run=false)', extracto('CP-190_infra-test-diagnostico.txt', { incluir: /✔|✖|ℹ (tests|pass|fail)|^exit=/, max: 10 })],
      ['pnpm --filter api test y database-url.spec.ts', [...extracto('CP-202_api-jest.txt', { incluir: /Test Suites:|Tests:|^exit=/ }), ...extracto('CP-202_database-url-spec.txt', { incluir: /Tests:|^exit=/ })]],
    ]),
  '07': () =>
    png('EV-HT02-07_CP-200-201_despliegue-bloqueado.png', 'EV-HT02-07 · CP-200/201 · Despliegue en cuenta AWS bloqueado (IMP-01)', sub, [
      ['Estado del entorno QA para cdk deploy', extracto('CP-200_impedimento-despliegue.txt', { max: 20 })],
    ]),
}
for (const [k, f] of Object.entries(ev)) if (!solo || solo.split(',').includes(k)) f()
