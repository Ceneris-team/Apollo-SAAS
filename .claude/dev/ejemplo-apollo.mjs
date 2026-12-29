// Perfil pre-QA de Apollo: lo que la skill /pre-qa no puede deducir de este repo.
import { spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { existsSync, mkdirSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { delimiter, join } from 'node:path'

const DEPENDENCIAS = /^(pnpm-lock\.yaml|pnpm-workspace\.yaml|package\.json|(apps|packages)\/[^/]+\/package\.json)$/
const app = ({ toca }) => toca(/^(apps|packages)\//) || toca(DEPENDENCIAS)
const servidor = ({ toca }) => toca(/^(apps\/api|packages\/(schemas|shared))\//) || toca(DEPENDENCIAS)
const infra = ({ toca }) => toca(/^infra\/cdk\//)

const docker = (...args) => spawnSync('docker', args, { encoding: 'utf8' })
const turbo = (ctx, ...args) => [join(ctx.raiz, 'node_modules/turbo/bin/turbo'), 'run', ...args, `--filter=...[${ctx.base}]`, '--filter=!@apollo/infra', '--output-logs=full', '--continue']
const simple = (ctx, r, nombre, tipo) => {
  const cantidad = ctx.contar(r.texto)
  ctx.fila(nombre, tipo, !r.ok ? 'Falla' : tipo !== 'Estáticas' && cantidad.omitidas ? 'Aviso' : 'Pasa', `${(tipo !== 'Estáticas' && ctx.describir(cantidad)) || (r.ok ? 'sin errores' : 'ver log')} · ${r.segundos} s`, { log: r.log, cantidad: tipo === 'Estáticas' ? undefined : cantidad.pasan || undefined })
  return r.ok
}

// turbo necesita el binario pnpm; si falta, se crea con corepack fuera del repo.
function preparar({ entorno, salir }) {
  if (spawnSync('pnpm --version', { shell: true, env: entorno }).status === 0) return
  const carpeta = join(tmpdir(), 'apollo-pre-qa-pnpm')
  mkdirSync(carpeta, { recursive: true })
  spawnSync(`corepack enable --install-directory "${carpeta}" pnpm`, { shell: true })
  const clave = Object.keys(entorno).find((k) => k.toUpperCase() === 'PATH') ?? 'PATH'
  entorno[clave] = `${carpeta}${delimiter}${entorno[clave]}`
  if (spawnSync('pnpm --version', { shell: true, env: entorno }).status !== 0) salir('No se encontró pnpm. Instálalo con «corepack enable pnpm».')
}

async function compilar(ctx) {
  const api = join(ctx.raiz, 'apps/api')
  let r = { ok: true }
  if (ctx.toca(DEPENDENCIAS)) r = await ctx.ejecutar('instalar', [], { comando: 'pnpm install --frozen-lockfile' })
  if (r.ok && ctx.toca(/prisma\/schema\.prisma$/)) r = await ctx.ejecutar('prisma-generate', [join(api, 'node_modules/prisma/build/index.js'), 'generate'], { cwd: api })
  // Las pruebas de infraestructura necesitan el cliente compilado.
  if (r.ok) r = await ctx.ejecutar('compilar', turbo(ctx, 'build', ...(infra(ctx) ? ['--filter=client'] : [])))
  if (existsSync(join(ctx.raiz, 'apps/client/storybook-static'))) console.log('Aviso: apps/client/storybook-static hace muy lento el lint; bórralo si no lo usas.')
  return simple(ctx, r, 'Compilación', 'Estáticas')
}

// Las pruebas con límite de tiempo (PDF con Chromium) fallan si la máquina está cargada: los
// archivos que fallaron se repiten solos al final y, si pasan, quedan como aviso.
async function unitarias(ctx) {
  const r = await ctx.ejecutar('unitarias', turbo(ctx, 'test', '--filter=!@apollo/*'))
  return () => cerrarUnitarias(ctx, r)
}

// Versión corta: solo las pruebas que usan los archivos que cambiaron.
async function unitariasCortas(ctx) {
  const de = (app) => ctx.existentes.filter((f) => f.startsWith(`apps/${app}/src/`) && /\.[jt]sx?$/.test(f) && !/rls\.integration/.test(f)).map((f) => f.slice(`apps/${app}/`.length))
  const [enApi, enWeb] = [de('api'), de('client')]
  const corridas = await Promise.all([
    enApi.length && ctx.ejecutar('unitarias-api', ['node_modules/jest/bin/jest.js', '--passWithNoTests', '--findRelatedTests', ...enApi], { cwd: join(ctx.raiz, 'apps/api') }).then((r) => simple(ctx, r, 'API, lo que cambió', 'Unitarias')),
    enWeb.length && ctx.ejecutar('unitarias-web', ['node_modules/vitest/vitest.mjs', 'related', '--run', '--passWithNoTests', '--testTimeout=20000', ...enWeb], { cwd: join(ctx.raiz, 'apps/client') }).then((r) => simple(ctx, r, 'Web, lo que cambió', 'Unitarias')),
  ])
  return !corridas.includes(false)
}

async function cerrarUnitarias(ctx, r) {
  const nombre = 'API y web'
  if (r.ok) return simple(ctx, r, nombre, 'Unitarias')
  const texto = ctx.sinColor(r.texto)
  const cantidad = ctx.contar(r.texto)
  const fallidos = (paquete) => [...new Set([...texto.matchAll(new RegExp(`^${paquete}:test:\\s+FAIL\\s+(src/\\S+)`, 'gm'))].map((m) => m[1]))]
  const [enApi, enWeb] = [fallidos('api'), fallidos('client')]
  const repetidas = []
  if (enApi.length) repetidas.push(await ctx.ejecutar('unitarias-api-repetidas', ['node_modules/jest/bin/jest.js', '--runInBand', '--runTestsByPath', ...enApi], { cwd: join(ctx.raiz, 'apps/api') }))
  if (enWeb.length) repetidas.push(await ctx.ejecutar('unitarias-web-repetidas', ['node_modules/vitest/vitest.mjs', 'run', ...enWeb, '--testTimeout=20000'], { cwd: join(ctx.raiz, 'apps/client') }))
  // Un fallo sin archivo de prueba identificado (node --test, configuración) no se puede perdonar.
  const falla = (paquete) => new RegExp(`^\\s*${paquete}#test:`, 'm').test(texto)
  const identificados = (!falla('api') || enApi.length > 0) && (!falla('client') || enWeb.length > 0)
  const pasan = repetidas.length > 0 && identificados && repetidas.every((x) => x.ok)
  const detalle = `${ctx.describir(cantidad) || 'ver log'} · ${r.segundos} s`
  ctx.fila(nombre, 'Unitarias', pasan ? 'Aviso' : 'Falla', pasan ? `${detalle}; al repetirlos solos pasan: ${[...enApi, ...enWeb].join(', ')}` : detalle, { log: (repetidas.find((x) => !x.ok) ?? r).log, cantidad: cantidad.pasan })
  return pasan
}

// --- Base desechable, compartida por integración y smoke ---
let base
const conBase = (ctx) => (base ??= prepararBase(ctx).then(
  (datos) => (ctx.fila('Desde una base vacía', 'Migraciones', 'Pasa', 'todas se aplican'), datos),
  (error) => (ctx.fila('Desde una base vacía', 'Migraciones', error.log ? 'Falla' : 'Bloqueado', error.message, { log: error.log }), undefined),
))

async function prepararBase(ctx) {
  const api = join(ctx.raiz, 'apps/api')
  if (docker('info').status !== 0) throw new Error('Docker no está en marcha: ábrelo y repite')
  // Restos de una ejecución que se cortó a la fuerza.
  for (const viejo of docker('ps', '-a', '--filter', 'name=^apollo-pre-qa-', '--format', '{{.Names}}').stdout.split('\n').filter(Boolean)) {
    try {
      process.kill(Number(viejo.split('-').pop()), 0)
    } catch {
      docker('rm', '-f', viejo)
    }
  }
  const clave = randomBytes(12).toString('hex')
  const nombre = `apollo-pre-qa-${process.pid}`
  const imagen = process.env.PRE_QA_PG_IMAGE ?? 'postgres:17-alpine' // la misma de docker-compose
  const r = docker('run', '-d', '--rm', '--name', nombre, '--tmpfs', '/var/lib/postgresql/data', '-e', `POSTGRES_PASSWORD=${clave}`, '-e', 'POSTGRES_DB=apollo', '-p', '127.0.0.1::5432', imagen, '-c', 'fsync=off')
  if (r.status !== 0) throw new Error(`PostgreSQL no arrancó: ${r.stderr.trim()}`)
  ctx.alTerminar(() => docker('rm', '-f', nombre))
  const puerto = docker('port', nombre, '5432').stdout.trim().split(':').pop()
  const lista = await ctx.esperar(async () => docker('exec', nombre, 'pg_isready', '-h', '127.0.0.1', '-U', 'postgres', '-d', 'apollo').status === 0, 60)
  if (!lista) throw new Error('PostgreSQL no respondió en 60 s')
  const url = (usuario, nombreBase = 'apollo') => `postgresql://${usuario}:${clave}@127.0.0.1:${puerto}/${nombreBase}?schema=public`
  const datos = { duena: url('postgres'), restringida: url('apollo_runtime'), smoke: { duena: url('postgres', 'apollo_smoke'), restringida: url('apollo_runtime', 'apollo_smoke') } }

  const env = { DATABASE_URL: datos.duena, APP_DB_USER: 'apollo_runtime', APP_DB_PASSWORD: clave }
  const rol = [join(api, 'scripts/configure-rls-role.cjs')]
  for (const [paso, args] of [['rol-1', rol], ['migraciones', [join(api, 'node_modules/prisma/build/index.js'), 'migrate', 'deploy']], ['rol-2', rol]]) {
    const resultado = await ctx.ejecutar(`base-${paso}`, args, { cwd: api, env })
    if (!resultado.ok) throw Object.assign(new Error('las migraciones no se aplican en una base vacía'), { log: resultado.log })
  }
  // El smoke siembra la empresa demo y hay pruebas de integración que exigen que no exista: cada uno usa su copia.
  const copia = docker('exec', nombre, 'psql', '-U', 'postgres', '-d', 'postgres', '-c', 'CREATE DATABASE apollo_smoke TEMPLATE apollo')
  if (copia.status !== 0) throw new Error(`no se pudo preparar la base del smoke: ${copia.stderr.trim()}`)
  return datos
}

async function integracion(ctx, archivos = []) {
  const datos = await conBase(ctx)
  if (!datos) return
  const r = await ctx.ejecutar('integracion', ['--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--runInBand', '--testRegex=rls.integration.test.ts', ...(archivos.length ? ['--runTestsByPath', ...archivos] : [])], {
    cwd: join(ctx.raiz, 'apps/api'),
    env: { DATABASE_URL: datos.duena, RLS_TEST_DATABASE_URL: datos.restringida },
  })
  return simple(ctx, r, archivos.length ? 'API con PostgreSQL, lo que cambió' : 'API con PostgreSQL y aislamiento entre empresas', 'Integración')
}

async function integracionCorta(ctx) {
  const archivos = ctx.existentes.filter((f) => /^apps\/api\/.*rls\.integration\.test\.ts$/.test(f)).map((f) => f.slice('apps/api/'.length))
  if (archivos.length) return integracion(ctx, archivos)
}

// Solo las e2e que edita el ticket: la CI no las corre y la suite completa está desactualizada.
// Las `qa-*` son de QA, viven en su rama y cada una pide su propia base.
const e2eDelTicket = (archivos) => archivos.filter((f) => /^apps\/api\/test\/(?!qa-).*\.e2e-spec\.ts$/.test(f)).map((f) => f.slice('apps/api/'.length))
const e2e = async (ctx) => simple(ctx, await ctx.ejecutar('e2e', ['--experimental-vm-modules', 'node_modules/jest/bin/jest.js', '--config', './test/jest-e2e.json', '--runTestsByPath', ...e2eDelTicket(ctx.existentes)], { cwd: join(ctx.raiz, 'apps/api') }), 'API por HTTP, las del ticket', 'E2E')

async function smoke(ctx) {
  const datos = (await conBase(ctx))?.smoke
  if (!datos) return
  const api = join(ctx.raiz, 'apps/api')
  const client = join(ctx.raiz, 'apps/client')
  const nombre = 'Arranque, login y lectura'
  const fallos = []
  const revisar = (texto, ok) => ok || fallos.push(texto)
  const semilla = await ctx.ejecutar('semilla-demo', [join(api, 'dist/scripts/seed-demo.js')], { cwd: api, env: { DATABASE_URL: datos.duena } })
  if (!semilla.ok) return ctx.fila(nombre, 'Smoke', 'Falla', 'no se pudieron cargar los datos demo', { log: semilla.log })
  const accesos = [...semilla.texto.matchAll(/^(\S+\.demo) · (\S+)$/gm)].map(([, usuario, password]) => ({ usuario, password }))

  // Vacías a propósito: ni el .env del dev ni sus credenciales deben tocar AWS o la IA.
  const nube = Object.fromEntries(['S3_BUCKET', 'S3_MATERIALES_BUCKET', 'S3_IDENTIDAD_BUCKET', 'S3_ENDPOINT', 'SQS_QUEUE_URL', 'SQS_DLQ_URL', 'AWS_PROFILE', 'AWS_ACCESS_KEY_ID', 'AWS_SECRET_ACCESS_KEY', 'AWS_SESSION_TOKEN', 'CAPACITACION_IA_URL', 'AI_GATEWAY_MODEL_ID'].map((k) => [k, '']))
  const apagados = Object.fromEntries(['SQS_WORKER_ENABLED', 'MATERIALES_WORKER', 'VIDEO_HLS_WORKER', 'TRANSCRIBE_WORKER', 'RENDER_WORKER'].map((k) => [k, 'false']))
  const [puertoApi, puertoWeb] = [await ctx.puertoLibre(), await ctx.puertoLibre()]
  const origen = `http://127.0.0.1:${puertoApi}`
  const web = `http://localhost:${puertoWeb}`
  const servidorApi = ctx.servicio('api', [join(api, 'dist/main.js')], {
    cwd: api,
    env: { ...nube, ...apagados, DATABASE_URL: datos.restringida, PORT: String(puertoApi), JWT_ACCESS_SECRET: randomBytes(32).toString('hex'), PUBLIC_APP_URL: web },
  })
  const vite = ctx.servicio('web', [join(client, 'node_modules/vite/bin/vite.js'), '--port', String(puertoWeb), '--strictPort'], { cwd: client, env: { APOLLO_API_URL: origen } })
  const pedir = (ruta, opciones = {}) => fetch(ruta, { signal: AbortSignal.timeout(15_000), ...opciones })

  if (!(await ctx.esperar(async () => (await pedir(`${origen}/api`)).ok, 60, () => servidorApi.vivo))) {
    return ctx.fila(nombre, 'Smoke', 'Falla', 'la API compilada no arranca o /api no responde 2xx', { log: servidorApi.log })
  }
  revisar('la web no responde', await ctx.esperar(async () => (await pedir(web)).ok, 60, () => vite.vivo))

  const login = (cuerpo) => pedir(`${web}/api/auth/login`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ subdominio: 'minera-demo', ...cuerpo }) })
  revisar('sin sesión, /api/auth/me no responde 401', (await pedir(`${origen}/api/auth/me`)).status === 401)
  revisar('una clave incorrecta no responde 401', (await login({ usuario: 'admin.demo', password: 'incorrecta1' })).status === 401)
  for (const [usuario, ruta] of [['admin.demo', '/api/sedes'], ['operario.demo', '/api/mis-capacitaciones']]) {
    const r = await login(accesos.find((a) => a.usuario === usuario) ?? { usuario, password: '-' })
    const cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ')
    revisar(`${usuario} no puede iniciar sesión (${r.status})`, r.ok)
    if (!r.ok) continue
    const pantalla = await pedir(`${origen}${ruta}`, { headers: { cookie } })
    revisar(`${usuario}: ${ruta} responde ${pantalla.status}`, pantalla.ok)
  }
  ctx.fila(nombre, 'Smoke', fallos.length ? 'Falla' : 'Pasa', fallos.length ? fallos.join(' · ') : 'API y web arrancan; entran administrador y trabajador', { log: servidorApi.log })
  if (ctx.op.servir && !fallos.length) ctx.servir({ web, api: `${origen}/api`, empresa: 'minera-demo', cuentas: accesos, base: datos.duena })
}

async function formato(ctx) {
  const archivos = ctx.existentes.filter((f) => /^(apps|packages)\/.*\.([cm]?[jt]sx?|json|css|md|html)$|^[^/]+\.(json|md|ya?ml|[cm]js)$/.test(f))
  if (archivos.length) simple(ctx, await ctx.ejecutar('formato', [join(ctx.raiz, 'node_modules/prettier/bin/prettier.cjs'), '--check', ...archivos]), 'Formato', 'Estáticas')
}

async function pruebasInfra(ctx) {
  const cwd = join(ctx.raiz, 'infra/cdk')
  let r = await ctx.ejecutar('infra-compilar', [join(cwd, 'node_modules/typescript/bin/tsc'), '-p', 'tsconfig.json'], { cwd })
  if (r.ok) r = await ctx.ejecutar('infra', ['--test', 'dist/test/infra.test.js'], { cwd, env: { CDK_CONTEXT_JSON: '{"aws:cdk:disable-asset-staging":true}' } })
  return simple(ctx, r, 'Pilas de AWS (CDK)', 'Infraestructura')
}

// Para el recorrido en pantalla. Cuentas demo: admin.demo (administrador), operario.demo y tecnico.demo (trabajadores).
async function entrar({ page, app, cuenta }) {
  await page.goto('/login')
  await page.locator('[name=subdominio]').fill(app.empresa)
  await page.locator('[name=username]').fill(cuenta.usuario)
  await page.locator('[name=password]').fill(cuenta.password)
  await page.locator('button[type=submit]').click()
  await page.waitForURL((url) => !url.pathname.startsWith('/login'))
}

export default {
  proyecto: 'Apollo',
  logo: 'apps/client/public/apollo-logo.webp',
  fuente: 'apps/client/node_modules/@fontsource-variable/plus-jakarta-sans/files/plus-jakarta-sans-latin-wght-normal.woff2',
  colores: { fondo: '#0b1b3a', acento: '#1a5fd0' },
  base: 'origin/dev',
  rama_integracion: 'dev',
  codigo: /^(apps|packages)\/[^/]+\/(src|scripts)\/.*\.[cm]?[jt]sx?$/,
  migraciones: /prisma\/migrations\/.*\.sql$/,
  errores_en_espanol: /^apps\/api\//,
  entorno: { SENTRY_DSN: '', TURBO_TELEMETRY_DISABLED: '1' },
  servidor: {
    nombre: 'Apollo DEV',
    url: 'https://apollo-dev.ceneris.com',
    despliega: 'Renzo o Matías',
    si_cambia: [
      { patron: /^infra\/|Dockerfile$|nginx\.conf$|docker-compose/, motivo: 'cambió la infraestructura o el despliegue' },
      { patron: /\.env\.example$/, motivo: 'hay variables de entorno nuevas o cambiadas' },
      { patron: /prisma\/migrations\//, motivo: 'hay migraciones que deben aplicarse sobre datos existentes' },
      { patron: /apps\/(api|worker)\/.*(almacen|s3|sqs|jobs|bedrock|ai-gateway|transcri|mediaconvert|hls|worker)/i, motivo: 'usa servicios de AWS que en local se simulan' },
    ],
  },
  preparar,
  entrar,
  // Trabajo de .github/workflows/ci.yml que corre en cada PR hacia dev: suites completas, aislamiento, lint y build.
  ci: { control: 'Lint, test, and build' },
  pasos: [
    { id: 'compilar', grupo: 1, detiene: true, cuando: (c) => app(c) || infra(c), ejecutar: compilar },
    // Los paquetes se recompilan al probarse: van antes para no pisar a quien los lee.
    { id: 'paquetes', nombre: 'Paquetes compartidos y worker', tipo: 'Unitarias', en_ci: true, grupo: 2, cuando: app, ejecutar: async (ctx) => simple(ctx, await ctx.ejecutar('paquetes', turbo(ctx, 'test', '--filter=!api', '--filter=!client')), 'Paquetes compartidos y worker', 'Unitarias') },
    { id: 'unitarias', nombre: 'API y web', tipo: 'Unitarias', en_ci: true, rapido: { ejecutar: unitariasCortas }, grupo: 3, cuando: app, ejecutar: unitarias },
    { id: 'integracion', nombre: 'API con PostgreSQL y aislamiento', tipo: 'Integración', en_ci: true, rapido: { ejecutar: integracionCorta }, grupo: 3, cuando: servidor, ejecutar: (ctx) => integracion(ctx) },
    { id: 'e2e', grupo: 3, cuando: ({ existentes }) => e2eDelTicket(existentes).length > 0, ejecutar: e2e },
    { id: 'smoke', grupo: 3, cuando: app, ejecutar: smoke },
    { id: 'lint', nombre: 'Lint', tipo: 'Estáticas', en_ci: true, grupo: 3, cuando: app, ejecutar: async (ctx) => simple(ctx, await ctx.ejecutar('lint', turbo(ctx, 'lint', '--concurrency=3')), 'Lint', 'Estáticas') },
    { id: 'formato', grupo: 3, cuando: ({ existentes }) => existentes.length > 0, ejecutar: formato },
    { id: 'infra', grupo: 3, cuando: infra, ejecutar: pruebasInfra },
  ],
}
