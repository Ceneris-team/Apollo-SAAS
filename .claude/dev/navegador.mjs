// Recorre la app en un navegador real y guarda resultado y capturas como evidencia del informe.
// Uso: ver ../references/recorrido.md
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { arbolActual, buscarNavegador, cargarPerfil, carpetaTicket, corta, git, haySinCommit, playwrightDe, salir } from './motor.mjs'

const PANTALLAS = {
  laptop: { viewport: { width: 1366, height: 768 } },
  celular: { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
}

/** `app` solo hace falta si el perfil no levanta la app: { web, cuentas, entrar }. */
export async function iniciar(ticket, appManual) {
  const raiz = git('rev-parse', '--show-toplevel')
  const perfil = await cargarPerfil(raiz)
  const carpeta = carpetaTicket(raiz, ticket)
  const rutaApp = join(carpeta, 'app.json')
  const app = appManual ?? (existsSync(rutaApp) ? JSON.parse(readFileSync(rutaApp, 'utf8')) : salir('La app no está levantada: ejecuta pruebas.mjs con --servir o pasa { web } a iniciar()'))
  if (!/^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:|\/|$)/.test(app.web)) salir(`El recorrido solo se hace en local, no en ${app.web}`)
  const entrar = app.entrar ?? perfil.entrar
  const playwright = playwrightDe(raiz, perfil)
  const navegador = await playwright.chromium.launch({ executablePath: buscarNavegador(raiz, perfil) })
  const sesiones = new Map()
  const rutaRecorrido = join(carpeta, 'recorrido.json')
  const vistas = new Set((existsSync(rutaRecorrido) ? JSON.parse(readFileSync(rutaRecorrido, 'utf8')).hechos : []).flatMap((h) => h.fotos.map((f) => f.huella)))
  const hechos = []
  let numero = 0

  /** Un recorrido por pantalla y rol. Lanza un error dentro de `pasos` si algo no es lo esperado. */
  async function recorrido({ que, criterios = [], rol, cuenta, pantalla = 'laptop', sin_permiso = false }, pasos) {
    const contexto = await navegador.newContext({ ...PANTALLAS[pantalla], locale: 'es-PE', timezoneId: 'America/Lima', baseURL: app.web, storageState: sesiones.get(cuenta) })
    contexto.setDefaultTimeout(15_000)
    const page = await contexto.newPage()
    const problemas = new Set()
    const fotos = []
    page.on('pageerror', (error) => problemas.add(`error en la página: ${error.message.slice(0, 120)}`))
    page.on('response', (r) => r.status() >= 500 && problemas.add(`${new URL(r.url()).pathname} respondió ${r.status()}`))
    const foto = async (texto) => {
      await page.waitForLoadState('networkidle', { timeout: 5_000 }).catch(() => {})
      const archivo = `captura-${String(++numero).padStart(2, '0')}.jpg`
      const imagen = await page.screenshot({ path: join(carpeta, archivo), type: 'jpeg', quality: 80, scale: 'css', animations: 'disabled' })
      fotos.push({ archivo, texto, huella: createHash('sha256').update(imagen).digest('hex').slice(0, 16) })
      const sobra = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)
      if (sobra > 1) problemas.add(`la pantalla se desborda ${sobra} px a lo ancho (${texto})`)
    }
    try {
      if (cuenta && !sesiones.has(cuenta)) {
        if (!entrar) throw new Error('falta la función entrar() en el perfil o en iniciar()')
        await entrar({ page, app, cuenta: app.cuentas?.find((c) => c.usuario === cuenta) ?? { usuario: cuenta } })
        sesiones.set(cuenta, await contexto.storageState())
      }
      await pasos({ page, app, foto })
      if (!fotos.length) await foto('Resultado final')
    } catch (error) {
      problemas.add(error.message.replace(/\u001b\[[0-9;]*m/g, '').replace('Call log:', '').split('\n').map((l) => l.trim()).filter(Boolean).slice(0, 2).join(' ').slice(0, 200))
      await foto('Donde falló').catch(() => {})
    }
    await contexto.close()
    const resultado = problemas.size ? 'Falla' : 'Pasa'
    hechos.push({ que, criterios, rol, pantalla, sin_permiso, resultado, problema: [...problemas].join('; '), fotos })
    console.log(`[${resultado}] ${que} (${rol}, ${pantalla})${problemas.size ? `: ${[...problemas].join('; ')}` : ''}`)
  }

  /** Junta cuatro capturas por hoja, solo las nuevas o distintas a la vez anterior: se miran de una vez. */
  async function hojas() {
    const nuevas = hechos.flatMap((h) => h.fotos.filter((f) => h.resultado !== 'Pasa' || !vistas.has(f.huella)).map((f) => ({ ...f, pantalla: h.pantalla, que: h.que })))
    const rutas = []
    for (const pantalla of Object.keys(PANTALLAS)) {
      const suyas = nuevas.filter((f) => f.pantalla === pantalla)
      for (let i = 0; i < suyas.length; i += 4) {
        const ruta = join(carpeta, `hoja-${rutas.length + 1}.jpg`)
        const pagina = await navegador.newPage({ viewport: { width: 1560, height: 400 } })
        const e = (t) => t.replace(/[&<]/g, (c) => ({ '&': '&amp;', '<': '&lt;' })[c])
        const celdas = suyas.slice(i, i + 4).map((f) => `<figure><figcaption>${f.archivo} · ${e(f.que)} · ${e(f.texto)}</figcaption><img src="data:image/jpeg;base64,${readFileSync(join(carpeta, f.archivo)).toString('base64')}"></figure>`)
        await pagina.setContent(`<style>body{margin:0;display:grid;grid-template-columns:repeat(${pantalla === 'laptop' ? 2 : 4},1fr);gap:8px;font:14px sans-serif}figure{margin:0}img{width:100%;border:1px solid #888}</style>${celdas.join('')}`)
        await pagina.screenshot({ path: ruta, type: 'jpeg', quality: 80, fullPage: true })
        await pagina.close()
        rutas.push(ruta)
      }
    }
    for (let n = rutas.length + 1; existsSync(join(carpeta, `hoja-${n}.jpg`)); n++) rmSync(join(carpeta, `hoja-${n}.jpg`))
    console.log(rutas.length ? `Mira solo estas hojas (${nuevas.length} capturas nuevas o distintas): ${rutas.map((r) => corta(raiz, r)).join(', ')}` : 'Capturas iguales a las de la vez anterior: no hace falta mirarlas.')
  }

  async function terminar() {
    await hojas()
    // Se guarda antes de cerrar: si el navegador no responde al cierre, el resultado no se pierde.
    writeFileSync(rutaRecorrido, JSON.stringify({ arbol: arbolActual(perfil), commit: git('rev-parse', '--short', 'HEAD'), sucio: haySinCommit(perfil), hechos }, null, 2))
    const fallas = hechos.filter((x) => x.resultado !== 'Pasa').length
    console.log(`${hechos.length - fallas} de ${hechos.length} recorridos pasan`)
    await Promise.race([navegador.close(), new Promise((r) => setTimeout(r, 5_000))])
    process.exit(fallas ? 1 : 0)
  }

  return { app, recorrido, terminar }
}
