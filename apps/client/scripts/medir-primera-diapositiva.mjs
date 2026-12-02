/*
 * HU-20 (CA1): mide cuánto tarda en verse la primera diapositiva con red 4G simulada.
 *
 * Abre Chrome sin interfaz con un perfil temporal, emula un celular (375×812, retina ×2,
 * CPU 4× más lenta) y limita la red. Inicia sesión con las credenciales de las variables
 * de entorno, abre la app y luego el visor, y lee el tiempo que el propio visor anota
 * (`data-primera-diapositiva-ms`: desde que empieza a cargar la página hasta que la
 * primera diapositiva nítida está en pantalla).
 *
 * Uso (PowerShell):
 *   $env:APOLLO_USUARIO = "usuario"; $env:APOLLO_CLAVE = "contraseña"
 *   node scripts/medir-primera-diapositiva.mjs "http://localhost:5173/admin/capacitaciones/<id>/capsulas/<capsula>/diapositivas"
 * Opcional: CHROME_PATH, APOLLO_SUBDOMINIO (en localhost se toma de VITE_APOLLO_DEFAULT_TENANT),
 * PERFIL_RED=lento|tipico, REPETICIONES=3.
 */
import { spawn } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

/** Perfiles de red. «lento» es el «Slow 4G» de Lighthouse: el criterio usa el peor caso. */
const PERFILES = {
  lento: {
    nombre: '4G lento (1,6 Mbps, 150 ms)',
    latency: 150,
    downloadThroughput: 1.6e6 / 8,
    uploadThroughput: 750e3 / 8,
  },
  tipico: {
    nombre: '4G típico (9 Mbps, 60 ms)',
    latency: 60,
    downloadThroughput: 9e6 / 8,
    uploadThroughput: 1.5e6 / 8,
  },
}
const LIMITE_MS = 3000
const CHROMES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
].filter(Boolean)

const espera = (ms) => new Promise((r) => setTimeout(r, ms))
function salir(mensaje) {
  console.error(`✖ ${mensaje}`)
  process.exit(1)
}

const url = process.argv[2]
if (!url || !/\/capsulas\/[0-9a-f-]{36}\/diapositivas$/i.test(new URL(url).pathname))
  salir('Indica la URL del visor: …/capacitaciones/<id>/capsulas/<capsula>/diapositivas')
if (!process.env.APOLLO_USUARIO || !process.env.APOLLO_CLAVE)
  salir('Define APOLLO_USUARIO y APOLLO_CLAVE (no se imprimen).')
const perfil =
  PERFILES[process.env.PERFIL_RED ?? 'lento'] ?? salir('PERFIL_RED debe ser «lento» o «tipico».')
const repeticiones = Math.max(1, Number(process.env.REPETICIONES ?? 3))
const origen = new URL(url).origin

/** En localhost la empresa sale de VITE_APOLLO_DEFAULT_TENANT (apps/client/.env), igual que en la pantalla de login. */
async function subdominio() {
  if (process.env.APOLLO_SUBDOMINIO) return process.env.APOLLO_SUBDOMINIO
  const host = new URL(url).hostname
  if (host !== 'localhost' && !/^\d+(?:\.\d+){3}$/.test(host))
    return host.split('.').length > 2 ? host.split('.')[0] : undefined
  const env = await readFile(fileURLToPath(new URL('../.env', import.meta.url)), 'utf8').catch(
    () => '',
  )
  return env.match(/^\s*VITE_APOLLO_DEFAULT_TENANT\s*=\s*"?([^"\r\n]*)"?/m)?.[1] || undefined
}
const empresa = await subdominio()

/** Cliente mínimo del protocolo de DevTools. */
async function conectar(wsUrl) {
  const ws = new WebSocket(wsUrl)
  await new Promise((ok, mal) => {
    ws.onopen = ok
    ws.onerror = mal
  })
  let id = 0
  const pendientes = new Map()
  ws.onmessage = (e) => {
    const m = JSON.parse(e.data)
    if (m.id && pendientes.has(m.id)) {
      const p = pendientes.get(m.id)
      pendientes.delete(m.id)
      if (m.error) p.mal(new Error(m.error.message))
      else p.ok(m.result)
    }
  }
  const enviar = (method, params = {}) =>
    new Promise((ok, mal) => {
      pendientes.set(++id, { ok, mal })
      ws.send(JSON.stringify({ id, method, params }))
    })
  const evaluar = async (expression) => {
    const r = await enviar('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (r.exceptionDetails)
      throw new Error(r.exceptionDetails.exception?.description ?? 'Error en la página')
    return r.result.value
  }
  return { enviar, evaluar, cerrar: () => ws.close() }
}

async function navegar(cdp, destino) {
  await cdp.enviar('Page.navigate', { url: destino })
  for (let i = 0; i < 200; i++) {
    await espera(100)
    if (await cdp.evaluar('document.readyState === "complete"').catch(() => false)) return
  }
}

async function medirUna(cdp) {
  for (let i = 0; i < 300; i++) {
    const v = await cdp
      .evaluar(
        `(() => { const e = document.querySelector('[data-primera-diapositiva-ms]'); return e ? Number(e.dataset.primeraDiapositivaMs) : (document.body.innerText.includes('No se pueden mostrar') ? -1 : null); })()`,
      )
      .catch(() => null)
    if (v === -1) throw new Error('El visor mostró un error (¿render en ERROR o sin acceso?).')
    if (v) return v
    await espera(100)
  }
  const donde = await cdp
    .evaluar(
      `location.pathname + ' · ' + document.body.innerText.split(String.fromCharCode(10)).join(' ').slice(0, 160)`,
    )
    .catch(() => '?')
  throw new Error(`La primera diapositiva no apareció en 30 s. Página: ${donde}`)
}

const chrome = CHROMES.find((r) => {
  try {
    return r && (process.platform !== 'win32' || r.endsWith('.exe'))
  } catch {
    return false
  }
})
const perfilChrome = await mkdtemp(join(tmpdir(), 'apollo-medicion-'))
const puerto = 9300 + Math.floor(Math.random() * 500)
const proceso = spawn(
  chrome,
  [
    '--headless=new',
    `--remote-debugging-port=${puerto}`,
    `--user-data-dir=${perfilChrome}`,
    '--no-first-run',
    '--no-default-browser-check',
    'about:blank',
  ],
  { stdio: 'ignore' },
)
proceso.on('error', () => salir(`No se pudo abrir Chrome. Define CHROME_PATH.`))

try {
  let ws
  for (let i = 0; i < 50 && !ws; i++) {
    await espera(200)
    ws = await fetch(`http://127.0.0.1:${puerto}/json/list`)
      .then((r) => r.json())
      .then((l) => l.find((t) => t.type === 'page')?.webSocketDebuggerUrl)
      .catch(() => undefined)
  }
  if (!ws) salir('Chrome no respondió al protocolo de depuración.')
  const cdp = await conectar(ws)
  await cdp.enviar('Page.enable')
  await cdp.enviar('Network.enable')
  await cdp.enviar('Emulation.setDeviceMetricsOverride', {
    width: 375,
    height: 812,
    deviceScaleFactor: 2,
    mobile: true,
  })
  await cdp.enviar('Emulation.setTouchEmulationEnabled', { enabled: true })

  // Sesión: login por la API y datos de usuario en sessionStorage, como hace la pantalla de login.
  await navegar(cdp, `${origen}/login`)
  const login = await cdp.evaluar(`(async () => {
    const r = await fetch('/api/auth/login', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ usuario: ${JSON.stringify(process.env.APOLLO_USUARIO)}, password: ${JSON.stringify(process.env.APOLLO_CLAVE)}, subdominio: ${JSON.stringify(empresa)} }) });
    if (!r.ok) return r.status;
    // Igual que LoginPage: guarda el usuario que devuelve el login.
    const { user } = await r.json();
    sessionStorage.setItem('apollo-usuario-sesion', JSON.stringify(user));
    return user?.role || 'sin-rol';
  })()`)
  if (typeof login === 'number')
    salir(
      `No se pudo iniciar sesión (HTTP ${login}) en la empresa «${empresa ?? 'sin subdominio'}». Revisa usuario, contraseña o APOLLO_SUBDOMINIO.`,
    )

  await cdp.enviar('Emulation.setCPUThrottlingRate', { rate: 4 })
  await cdp.enviar('Network.emulateNetworkConditions', { offline: false, ...perfil })
  console.log(
    `Red: ${perfil.nombre} · celular 375×812 ×2 · CPU 4× más lenta · límite ${LIMITE_MS} ms\n`,
  )

  const resultados = { app: [], frio: [] }
  for (let i = 0; i < repeticiones; i++) {
    // 1) Caso del criterio: el trabajador ya tiene la app abierta y entra a la cápsula.
    //    La app queda en caché; el visor, los datos y la imagen se descargan con la red limitada.
    await cdp.enviar('Network.clearBrowserCache')
    await navegar(cdp, `${origen}/admin/capacitaciones`)
    await navegar(cdp, url)
    resultados.app.push(await medirUna(cdp))
    // 2) Peor caso: enlace directo sin nada en caché (incluye descargar toda la app).
    await cdp.enviar('Network.clearBrowserCache')
    await navegar(cdp, url)
    resultados.frio.push(await medirUna(cdp))
  }
  const mediana = (v) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]
  const fila = (titulo, v) => {
    const m = mediana(v)
    console.log(`${m <= LIMITE_MS ? '✔' : '✖'} ${titulo}: mediana ${m} ms  (${v.join(' / ')} ms)`)
    return m <= LIMITE_MS
  }
  const okApp = fila('Desde la app (criterio)', resultados.app)
  fila('Enlace directo sin caché (peor caso)', resultados.frio)
  cdp.cerrar()
  process.exitCode = okApp ? 0 : 1
} finally {
  proceso.kill()
  await espera(500)
  await rm(perfilChrome, { recursive: true, force: true }).catch(() => {})
}
