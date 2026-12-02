// HT-03 (APO-328) · Convierte extractos de las salidas de consola en HTML + PNG (Edge/Chrome headless).
// Uso: node qa/apollo/scripts/render_evidencias_ht03.mjs <carpeta de evidencias> [01,02,...]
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
    .replace(/^\uFEFF/, '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/C:[\\/]Users[\\/][^\s"']*?scratchpad/gi, '<scratch>')
    .replace(/C:[\\/]Proyectos[\\/]APOLO[\\/]Apollo-SAAS/gi, '<repo>')
const color = (l) =>
  /^FALLA|faltan:|en task definitions=0|0 archivos|ServiceUnavailable|ALMACEN_NO_CONFIGURADO|BLOQUEADO|exit=bloqueado|no definido|pendiente|exit=[1-9]|✖|fail [1-9]/.test(l)
    ? 'ko'
    : /^OK|exit=0|✔|pass \d|passed|must be one of|S3_BUCKET:/.test(l)
      ? 'ok'
      : /^#/.test(l)
        ? 'h'
        : ''

const css = `body{margin:0;background:#fff;font:13px Segoe UI,Arial,sans-serif;color:#1f2937}
.c{padding:14px 18px}h1{font-size:15px;margin:0 0 2px;color:#0b2545}.s{color:#6b7280;font-size:12px;margin-bottom:8px}
pre{margin:0;background:#0f172a;color:#e2e8f0;padding:12px 14px;border-radius:6px;white-space:pre-wrap;word-break:break-all;font:12px/1.45 Consolas,monospace}
.ok{color:#4ade80;font-weight:600}.ko{color:#f87171;font-weight:600}.h{color:#93c5fd}`

function extracto(archivo, { incluir, excluir, hasta, max = 40 } = {}) {
  const lineas = limpiar(readFileSync(join(dir, archivo), 'utf8'))
    .split(/\r?\n/)
    .filter((l) => l.trim())
  if (hasta) { const i = lineas.findIndex((l) => hasta.test(l)); if (i >= 0) lineas.splice(i) }
  return lineas.filter((l) => (!incluir || incluir.test(l)) && (!excluir || !excluir.test(l))).slice(0, max)
}

function png(nombre, titulo, sub, bloques) {
  const cuerpo = bloques
    .map(([t, ls]) => `${t ? `<div class="s" style="margin-top:8px"><b>${esc(t)}</b></div>` : ''}<pre>${ls.map((l) => `<span class="${color(l)}">${esc(l)}</span>`).join('\n')}</pre>`)
    .join('')
  const html = `<!doctype html><meta charset="utf-8"><style>${css}</style><div class="c"><h1>${esc(titulo)}</h1><div class="s">${esc(sub)}</div>${cuerpo}</div>`
  const fHtml = join(dir, nombre.replace(/\.png$/, '.html'))
  writeFileSync(fHtml, html)
  const n = bloques.reduce((a, [, ls]) => a + ls.reduce((b, l) => b + Math.ceil((l.length || 1) / 118), 0) + 2, 4)
  execFileSync(navegador, ['--headless=new', '--disable-gpu', '--hide-scrollbars', `--screenshot=${join(dir, nombre)}`, `--window-size=1100,${Math.min(1800, 80 + n * 18)}`, pathToFileURL(fHtml).href], { stdio: 'ignore' })
  console.log('PNG', nombre)
}

const sub = 'origin/dev @ 052a443 (infra/ y apps/api/src idénticos en qa-elliot 0f026e1) · Node 24.22.3 · aws-cdk-lib 2.278.0 · cdk synth sin cuenta AWS · Windows 11 · 02/12/2026'
const V = 'CP-204-211_verificacion-entornos.txt'
const solo = process.argv[3]
const ev = {
  '01': () =>
    png('EV-HT03-01_CP-211_falta-bucket-de-materiales.png', 'EV-HT03-01 · CP-211 · DEF-15 · Ningún entorno crea ni inyecta S3_MATERIALES_BUCKET: la carga de materiales queda en 503', sub, [
      ['Código de la API, .env.example, stacks.ts y plantillas sintetizadas', extracto('CP-211_def15-materiales.txt', { excluir: /^## Resultado|^FALLA/, max: 34 })],
      ['Verificador QA: variables que lee la API frente a las que inyecta ECS', extracto(V, { incluir: /CP-211|S3_MATERIALES_BUCKET|S3_BUCKET'|variable /, max: 8 })],
    ]),
  '02': () =>
    png('EV-HT03-02_CP-204-206_inventario-y-aislamiento.png', 'EV-HT03-02 · CP-204 a CP-206 · Cada stage tiene sus propios stacks, base, buckets, colas y secretos, sin referencias cruzadas', sub, [
      ['node qa/apollo/scripts/verificar_ht03_entornos.mjs (cdk synth --context stage=dev | qa | prod)', extracto(V, { incluir: /CP-20[456]|^[┌├└│]/, hasta: /^Variables que lee/, max: 40 })],
    ]),
  '03': () =>
    png('EV-HT03-03_CP-207-208_secretos-e-iam-por-stage.png', 'EV-HT03-03 · CP-207 y CP-208 · Secretos propios por stage y permisos IAM limitados a su stage', sub, [
      ['Secretos de BD y JWT: nombres, origen e inyección en ECS', extracto(V, { incluir: /CP-207/, max: 14 })],
      ['Políticas IAM de las tareas (S3, SQS y Secrets Manager)', extracto(V, { incluir: /CP-208/, max: 14 })],
    ]),
  '04': () =>
    png('EV-HT03-04_CP-209-210_rds-por-stage-y-stage-invalido.png', 'EV-HT03-04 · CP-209 y CP-210 · Respaldos automáticos de prod y rechazo de stages inválidos', sub, [
      ['RDS por stage (detalle del ticket: producción con respaldos automáticos)', extracto(V, { incluir: /CP-209/, max: 4 })],
      ['cdk synth con stage inválido y sin stage', extracto('CP-210_stage-invalido.txt', { excluir: /throw new Error/, max: 30 })],
    ]),
  '05': () =>
    png('EV-HT03-05_CP-203-213_regresion-infra-y-api.png', 'EV-HT03-05 · CP-203 y CP-213 · Suite @apollo/infra 4/4, API 629/629 y lint de infra', sub, [
      ['Suite del dev (APO-331): tsc + node --test dist/test/infra.test.js', extracto('CP-203_infra-test.txt', { incluir: /^#|✔|✖|ℹ (tests|pass|fail)|exit=/, max: 12 })],
      ['Regresión de la API (jest)', extracto('CP-213_api-jest.txt', { incluir: /^#|Test Suites:|Tests:|exit=/, max: 5 })],
      ['Lint de infra', extracto('CP-213_infra-lint.txt', { max: 4 })],
    ]),
  '06': () =>
    png('EV-HT03-06_CP-212_despliegue-bloqueado.png', 'EV-HT03-06 · CP-212 · Despliegue real de qa y prod bloqueado (IMP-01)', sub, [
      ['Estado del entorno para cdk deploy', extracto('CP-212_impedimento-despliegue.txt', { max: 16 })],
    ]),
}
for (const [k, f] of Object.entries(ev)) if (!solo || solo.split(',').includes(k)) f()
