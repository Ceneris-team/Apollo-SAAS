/**
 * Smoke del CI: arranca la API compilada contra una base ya migrada, inicia sesión
 * y consulta una ruta protegida. Las pruebas unitarias y e2e no levantan AppModule,
 * así que solo esto detecta una API que compila pero no arranca.
 *
 *   SMOKE_DATABASE_URL=postgresql://... node scripts/ci-smoke.mjs
 *
 * Crea un superadministrador en esa base: solo acepta bases locales.
 */
import { spawn, spawnSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const apiDir = fileURLToPath(new URL('../apps/api', import.meta.url))
const port = process.env.SMOKE_PORT ?? '3999'
const baseUrl = `http://127.0.0.1:${port}/api`
const startTimeoutMs = 60_000

function check(condition, message) {
  if (!condition) throw new Error(message)
  console.log(`OK  ${message}`)
}

function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, { ...options, signal: AbortSignal.timeout(10_000) })
}

async function waitForApi(api) {
  const deadline = Date.now() + startTimeoutMs
  while (Date.now() < deadline) {
    if (api.exitCode !== null || api.signalCode !== null) {
      throw new Error(`La API se cerró al arrancar (código ${api.exitCode ?? api.signalCode}).`)
    }
    try {
      if ((await request('/')).ok) return
    } catch {
      // Todavía no escucha.
    }
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  throw new Error(`La API no respondió en ${startTimeoutMs / 1000} s.`)
}

async function main() {
  const databaseUrl = process.env.SMOKE_DATABASE_URL
  if (!databaseUrl) throw new Error('Falta SMOKE_DATABASE_URL.')
  if (!['localhost', '127.0.0.1'].includes(new URL(databaseUrl).hostname)) {
    throw new Error('El smoke solo se ejecuta contra una base local.')
  }

  const usuario = `smoke.${randomBytes(4).toString('hex')}`
  const password = randomBytes(18).toString('base64url')
  const env = {
    ...process.env,
    DATABASE_URL: databaseUrl,
    PORT: port,
    JWT_ACCESS_SECRET: randomBytes(32).toString('base64'),
    MATERIALES_WORKER: 'false',
    RENDER_WORKER: 'false',
    SENTRY_DSN: '',
  }

  const seed = spawnSync(
    process.execPath,
    ['dist/scripts/crear-superadmin.js', '--email', `${usuario}@example.com`],
    { cwd: apiDir, env: { ...env, SUPERADMIN_PASSWORD: password }, encoding: 'utf8' },
  )
  if (seed.status !== 0) throw new Error(`No se creó el superadministrador.\n${seed.stderr}`)

  const api = spawn(process.execPath, ['dist/main.js'], { cwd: apiDir, env })
  const exited = new Promise((resolve) => api.once('exit', resolve))
  let log = ''
  for (const stream of [api.stdout, api.stderr]) {
    stream.on('data', (chunk) => (log = (log + chunk).slice(-20_000)))
  }

  try {
    await waitForApi(api)
    console.log('OK  la API arranca y responde')

    const anonymous = await request('/empresas')
    check(anonymous.status === 401, 'sin sesión, /empresas responde 401')

    const login = await request('/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario, password }),
    })
    check(login.status === 200, `inicio de sesión responde 200 (recibido ${login.status})`)

    const cookie = login.headers
      .getSetCookie()
      .map((value) => value.split(';')[0])
      .join('; ')
    const companies = await request('/empresas', { headers: { cookie } })
    check(companies.status === 200, `con sesión, /empresas responde 200 (${companies.status})`)
  } catch (error) {
    console.error(`--- Registro de la API ---\n${log}`)
    throw error
  } finally {
    // SIGKILL: Playwright captura SIGTERM (la API abre Chromium al arrancar) y el proceso no termina.
    api.kill('SIGKILL')
    await exited
  }
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(`FALLO  ${error instanceof Error ? error.message : error}`)
    process.exit(1)
  },
)
