// Piezas comunes de pruebas.mjs e informe.mjs. Nada de aquí depende de un proyecto concreto.
import { spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { tmpdir } from 'node:os'
import { basename, dirname, join, relative } from 'node:path'
import { pathToFileURL } from 'node:url'

/** Sale en el PDF y el comentario: súbela en cada entrega a los devs. */
export const VERSION = '6'

export function salir(mensaje) {
  console.error(mensaje)
  process.exit(2)
}

export function git(...args) {
  const r = spawnSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 })
  if (r.status !== 0) salir(`git ${args.join(' ')}: ${r.stderr}`)
  return r.stdout.trim()
}

export const lineas = (texto) => texto.split('\n').filter(Boolean)
export const corta = (raiz, ruta) => relative(raiz, ruta).replaceAll('\\', '/')

// Orden en que se muestran. «Control del cambio» no es una prueba: no sale en la cabecera.
export const TIPOS_PRUEBA = ['Unitarias', 'Integración', 'Aislamiento', 'E2E', 'Smoke', 'Migraciones', 'Estáticas', 'Infraestructura', 'Seguridad', 'Rendimiento']

export const IGNORAR = /^\.(claude|pre-qa)\/|(^|\/)qa\//
export const sinSeguirDe = (perfil) => lineas(git('ls-files', '--others', '--exclude-standard')).filter((f) => !(perfil.ignorar ?? IGNORAR).test(f))
export const haySinCommit = (perfil) => Boolean(git('diff', '--name-only', 'HEAD') || sinSeguirDe(perfil).length)

/** Identifica el contenido probado, con o sin commit: si no cambió al hacer commit, no hay que repetir nada. */
export function arbolActual(perfil) {
  const carpeta = mkdtempSync(join(tmpdir(), 'pre-qa-arbol-'))
  const env = { ...process.env, GIT_INDEX_FILE: join(carpeta, 'index') }
  const raiz = git('rev-parse', '--show-toplevel')
  const correr = (args, input) => {
    const r = spawnSync('git', args, { cwd: raiz, env, input, encoding: 'utf8' })
    if (r.status !== 0) salir(`git ${args.join(' ')}: ${r.stderr}`)
    return r.stdout.trim()
  }
  try {
    correr(['read-tree', 'HEAD'])
    correr(['add', '-u'])
    const nuevos = sinSeguirDe(perfil)
    if (nuevos.length) correr(['update-index', '--add', '--stdin'], `${nuevos.join('\n')}\n`)
    return correr(['write-tree'])
  } finally {
    rmSync(carpeta, { recursive: true, force: true })
  }
}

/** El PR según GitHub, si está instalado `gh`: { commit, integrado, ci, enlace }. */
export function consultarPr(pr, control) {
  const numero = /(\d+)\s*$/.exec(pr ?? '')?.[1]
  if (!numero) return
  const r = spawnSync('gh', ['pr', 'view', numero, '--json', 'headRefOid,state,url,statusCheckRollup'], { encoding: 'utf8', timeout: 20_000 })
  if (r.status !== 0) return
  const { headRefOid, state, url, statusCheckRollup } = JSON.parse(r.stdout)
  const x = statusCheckRollup?.find((c) => c.name === control)
  const ci = !x ? 'Sin confirmar' : x.status !== 'COMPLETED' ? 'En curso' : x.conclusion === 'SUCCESS' ? 'Verde' : 'Roja'
  return { commit: headRefOid, integrado: state === 'MERGED', ci, enlace: x?.detailsUrl ?? url }
}

/** Si el commit ya está en la rama que prueba QA. Lo dice Git, no quien llena el JSON. */
export function estaIntegrado(rama, commit = 'HEAD') {
  const bien = (...args) => spawnSync('git', args).status === 0
  const ref = [`origin/${rama}`, rama].find((r) => bien('rev-parse', '--verify', '--quiet', `${r}^{commit}`))
  return Boolean(ref) && bien('merge-base', '--is-ancestor', commit, ref)
}

/** El Playwright que ya tenga el repo; solo se usa su API, con el Chrome o Edge instalado. */
export function playwrightDe(raiz, perfil) {
  for (const carpeta of ['', ...(perfil.carpetas_node ?? ['apps/api', 'backend', 'frontend', 'e2e']), '.pre-qa']) {
    for (const paquete of ['playwright', 'playwright-core', '@playwright/test']) {
      try {
        return createRequire(join(raiz, carpeta, 'package.json'))(paquete)
      } catch {}
    }
  }
  return salir('Falta Playwright. Instálalo sin tocar el repo: npm install --prefix .pre-qa playwright-core')
}

/** Edge o Chrome instalados; si no hay, el Chromium de Playwright del propio repo. */
export function buscarNavegador(raiz, perfil) {
  const { PRE_QA_CHROME, ProgramFiles, LOCALAPPDATA } = process.env
  const x86 = process.env['ProgramFiles(x86)']
  const rutas = [PRE_QA_CHROME, ...[ProgramFiles, x86, LOCALAPPDATA].filter(Boolean).flatMap((base) => [join(base, 'Google/Chrome/Application/chrome.exe'), join(base, 'Microsoft/Edge/Application/msedge.exe')]), '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge', '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser']
  const instalado = rutas.find((ruta) => ruta && existsSync(ruta))
  if (instalado) return instalado
  const propio = playwrightDe(raiz, perfil).chromium.executablePath()
  return existsSync(propio) ? propio : salir('No se encontró Chrome ni Edge. Indica su ruta en PRE_QA_CHROME.')
}

/** Carpeta de resultados del ticket: visible en el repo, pero ignorada por Git. */
export function carpetaTicket(raiz, ticket) {
  const carpeta = join(raiz, '.pre-qa', ticket)
  mkdirSync(carpeta, { recursive: true })
  const ignorar = join(raiz, '.pre-qa', '.gitignore')
  if (!existsSync(ignorar)) writeFileSync(ignorar, '*\n')
  return carpeta
}

export async function cargarPerfil(raiz, ruta) {
  const archivo = ruta ?? join(raiz, '.claude/pre-qa/perfil.mjs')
  if (!existsSync(archivo)) {
    if (ruta) salir(`No existe el perfil ${ruta}`)
    return { ...deducirPerfil(raiz), deducido: true }
  }
  return (await import(pathToFileURL(archivo).href)).default
}

/** Sin perfil: solo comandos conocidos de package.json que no modifican archivos. */
function deducirPerfil(raiz) {
  const ramas = lineas(git('branch', '-r', '--format=%(refname:short)'))
  const base = ['origin/dev', 'origin/develop', 'origin/development', 'origin/main', 'origin/master'].find((r) => ramas.includes(r))
  const paquetes = lineas(git('ls-files', '--', 'package.json', '**/package.json')).filter((f) => f.split('/').length <= 3 && !/(^|\/)(qa|e2e|tmp|examples?)\//.test(f))
  const pasos = []
  for (const archivo of paquetes) {
    const carpeta = dirname(archivo) === '.' ? '' : dirname(archivo)
    const { scripts = {} } = JSON.parse(readFileSync(join(raiz, archivo), 'utf8'))
    const sirve = (nombre) => scripts[nombre] && !/no test specified|--fix|--write/.test(scripts[nombre])
    const gestor = existsSync(join(raiz, 'pnpm-lock.yaml')) ? 'pnpm' : existsSync(join(raiz, 'yarn.lock')) ? 'yarn' : 'npm'
    const agregar = (tipo, titulo, candidatos, extra = {}) => {
      const guion = candidatos.find(sirve)
      if (guion) pasos.push({ id: `${guion.replaceAll(':', '-')}${carpeta ? `-${carpeta.replaceAll('/', '-')}` : ''}`, nombre: `${titulo}${carpeta ? ` · ${carpeta}` : ''}`, tipo, carpeta, comando: `${gestor} run ${guion}`, cuando: carpeta ? new RegExp(`^${carpeta.replaceAll('/', '\\/')}\\/`) : /./, ...extra })
    }
    agregar('Estáticas', 'Compilación', ['build'], { grupo: 1, detiene: true })
    agregar('Estáticas', 'Tipos', ['typecheck', 'type-check'])
    agregar('Estáticas', 'Lint', ['lint:check', 'lint'], { informativo: true })
    agregar('Unitarias', 'Unitarias', ['test'])
  }
  return { proyecto: basename(raiz), base, pasos }
}
