#!/usr/bin/env node
// Ejecuta las pruebas previas a QA según lo que cambió el ticket. Sirve para cualquier repo:
// lo propio del proyecto está en .claude/pre-qa/perfil.mjs (ver ../references/perfil.md).
import { spawn } from 'node:child_process'
import { createHash } from 'node:crypto'
import { appendFileSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { join } from 'node:path'
import { parseArgs } from 'node:util'
import { arbolActual, cargarPerfil, carpetaTicket, corta, git, haySinCommit, IGNORAR, lineas, salir, sinSeguirDe } from './motor.mjs'

const { values: op } = parseArgs({
  options: {
    ticket: { type: 'string' },
    tipo: { type: 'string' },
    base: { type: 'string' },
    perfil: { type: 'string' },
    solo: { type: 'string' },
    plan: { type: 'boolean', default: false },
    servir: { type: 'boolean', default: false },
    todo: { type: 'boolean', default: false },
    seguir: { type: 'boolean', default: false },
  },
})
if (!/^[A-Z][A-Z0-9]*-\d+$/.test(op.ticket ?? '') || !['hu', 'ht', 'bug'].includes(op.tipo)) {
  salir('Uso: node pruebas.mjs --ticket CLAVE-123 --tipo hu|ht|bug [--base rama] [--plan] [--solo paso,paso] [--servir] [--todo] [--seguir]')
}

const raiz = git('rev-parse', '--show-toplevel')
process.chdir(raiz)
const perfil = await cargarPerfil(raiz, op.perfil)
const pasos = perfil.pasos
const solo = op.solo?.split(',').map((paso) => paso.trim())
if (solo?.some((id) => !pasos.some((paso) => paso.id === id))) salir(`Pasos válidos: ${pasos.map((paso) => paso.id).join(', ')}`)
const ramaBase = op.base ?? perfil.base ?? salir('No se pudo deducir la rama de integración: pasa --base')

// --- Qué cambió ---
const base = git('merge-base', ramaBase, 'HEAD')
const ignorar = perfil.ignorar ?? IGNORAR
const sinSeguir = sinSeguirDe(perfil)
const cambios = [...lineas(git('diff', '--name-status', '--no-renames', base)).map((l) => l.split('\t')), ...sinSeguir.map((f) => ['A', f])].filter(([, f]) => !ignorar.test(f))
const existentes = cambios.filter(([estado]) => estado !== 'D').map(([, archivo]) => archivo)
const todos = cambios.map(([, archivo]) => archivo)
const toca = (regex) => todos.some((archivo) => regex.test(archivo))
const esPrueba = (archivo) => /\.(test|spec|e2e-spec)\.[cm]?[jt]sx?$|(^|\/)test_[^/]+\.py$|_test\.(py|go)$|Tests?\.(java|cs|php)$/.test(archivo)
const esCodigo = (archivo) => (perfil.codigo ?? /\.([cm]?[jt]sx?|py|go|java|cs|php|rb|vue)$/).test(archivo) && !esPrueba(archivo) && !/\.config\.[cm]?[jt]s$|\.d\.ts$/.test(archivo)
const aplica = (paso) => (typeof paso.cuando === 'function' ? paso.cuando({ toca, existentes, todos }) : toca(paso.cuando ?? /./))
// Lo que ya prueba la CI del PR no se repite aquí; `rapido` es la versión corta, solo de lo que cambió.
const registro = join(carpetaTicket(raiz, op.ticket), 'ci.json')
const ci = existsSync(registro) ? JSON.parse(readFileSync(registro,'utf8').replace(/^\uFEFF/,'')) : null
const vigente = ci && ci.ticket === op.ticket && ci.commit === git('rev-parse','HEAD') &&
  !haySinCommit(perfil) && ci.estado === 'Verde' && /^https:\/\//.test(ci.enlace) &&
  Array.isArray(ci.pasos)
function enCi(paso) {
  if (!vigente || op.todo || solo) return false
  const coincidencias = ci.pasos.filter(p => p.id === paso.id)
  return coincidencias.length === 1 && coincidencias[0].estado === 'Pasa' &&
    coincidencias[0].equivalente === true && Boolean(coincidencias[0].control?.trim())
}
const corre = (id) => pasos.some((paso) => paso.id === id && aplica(paso)) && (!solo || solo.includes(id))

console.log(`${perfil.proyecto} · ${op.ticket} (${op.tipo}) · ${git('rev-parse', '--short', 'HEAD')} contra ${ramaBase} (${base.slice(0, 7)}) · ${todos.length} archivos`)
if (perfil.deducido) console.log('Sin perfil del proyecto: se usan los comandos deducidos de package.json. Conviene crear .claude/pre-qa/perfil.mjs')
for (const paso of pasos) console.log(`  ${!corre(paso.id) ? 'no aplica' : enCi(paso) ? ('reutiliza CI') : 'corre'}`.padEnd(13) + paso.id)
if (todos.length === 0) salir('No hay cambios respecto a la base: revisa la rama o pasa --base <commit anterior al ticket>.')
if (pasos.length === 0) salir('No se encontró ningún comando de pruebas: crea .claude/pre-qa/perfil.mjs')
const sugiereServidor = (perfil.servidor?.si_cambia ?? []).filter(({ patron }) => toca(patron)).map(({ motivo }) => motivo)
if (sugiereServidor.length) console.log(`Probable prueba en el servidor: ${sugiereServidor.join(' · ')}`)
if (op.plan) process.exit(0)
const salida = carpetaTicket(raiz, op.ticket)

// Tope de gasto: la corrida inicial y dos vueltas de corrección. Después decide el dev.
const rutaCorridas = join(salida, 'corridas.json')
const recientes = (existsSync(rutaCorridas) && !op.seguir ? JSON.parse(readFileSync(rutaCorridas, 'utf8')) : []).filter((t) => Date.now() - t < 12 * 3_600_000)
if (!solo && recientes.length >= 3) salir('ALTO: ya van 3 corridas completas de este ticket. No sigas: resume al dev qué falla, qué probaste y qué propones. Repite con --seguir solo si te lo pide.')

// Si alguien cambia de rama o edita mientras se prueba, el resultado no vale.
const huella = () => createHash('sha256').update(git('rev-parse', 'HEAD') + git('diff', 'HEAD')).digest('hex')
const huellaInicial = huella()

// --- Utilidades que también usan los perfiles ---
const filas = []
const procesos = new Set()
const cierres = []
const entorno = { ...process.env, ...perfil.entorno }

function fila(paso, tipo, estado, detalle, { log, cantidad } = {}) {
  filas.push({ paso, tipo, estado, detalle, cantidad, log: log && corta(raiz, log) })
  console.log(`[${estado}] ${paso}: ${detalle}`)
}

/** Ejecuta con Node (args) o, con `comando`, una línea de consola. */
function ejecutar(nombre, args, { cwd = raiz, env = {}, comando } = {}) {
  const log = join(salida, `${nombre}.log`)
  writeFileSync(log, `$ ${comando ?? args.join(' ')}\n`)
  const inicio = Date.now()
  return new Promise((resolver) => {
    const opciones = { cwd, env: { ...entorno, ...env }, windowsHide: true }
    const hijo = comando ? spawn(comando, { ...opciones, shell: true }) : spawn(process.execPath, args, opciones)
    let texto = ''
    const recibir = (trozo) => {
      texto += trozo
      appendFileSync(log, trozo)
    }
    procesos.add(hijo)
    hijo.stdout.on('data', recibir)
    hijo.stderr.on('data', recibir)
    hijo.on('error', (error) => recibir(String(error)))
    hijo.on('close', (codigo) => {
      procesos.delete(hijo)
      resolver({ ok: codigo === 0, texto, log, segundos: Math.round((Date.now() - inicio) / 1000) })
    })
  })
}

function servicio(nombre, args, opciones) {
  const estado = { vivo: true, log: join(salida, `${nombre}.log`) }
  ejecutar(nombre, args, opciones).then(() => (estado.vivo = false))
  return estado
}

const plural = (n, palabra) => `${n} ${palabra}${n === 1 ? '' : 's'}`
const sinColor = (texto) => texto.replace(/\u001b\[[0-9;]*m/g, '')

/** Pruebas aprobadas y fallidas en la salida de Jest, Vitest, node --test, Playwright o pytest. */
function contar(salidaTexto) {
  const texto = sinColor(salidaTexto)
  const sumar = (regex) => [...texto.matchAll(regex)].reduce((total, m) => total + Number(m[1]), 0)
  const resumen = [...texto.matchAll(/\bTests:?\s+(?:.*?\|\s*)?([^\n]*(?:passed|failed)[^\n]*)/g)].map((m) => m[1]).join('\n')
  const suites = [...texto.matchAll(/Test (?:Suites|Files):?\s+(\d+) failed/g)].reduce((total, m) => total + Number(m[1]), 0)
  const suma = (regex) => [...resumen.matchAll(regex)].reduce((total, m) => total + Number(m[1]), 0)
  const otros = resumen ? '' : texto
  const propias = (regex) => [...otros.matchAll(regex)].reduce((total, m) => total + Number(m[1]), 0)
  return {
    pasan: suma(/(\d+) passed/g) + sumar(/(?:ℹ|#) pass (\d+)/g) + propias(/^\s*=*\s*(\d+) passed/gm),
    fallan: suma(/(\d+) failed/g) + sumar(/(?:ℹ|#) fail (\d+)/g) + propias(/^\s*=*\s*(\d+) failed/gm),
    omitidas: suma(/(\d+) skipped/g) + sumar(/(?:ℹ|#) skipped (\d+)/g) + propias(/^=.* (\d+) skipped/gm),
    suites,
  }
}
const describir = ({ pasan, fallan, omitidas, suites }) => [pasan && `${pasan} pasan`, fallan && `${fallan} fallan`, suites && `${plural(suites, 'archivo')} con fallas`, omitidas && `${omitidas} omitidas`].filter(Boolean).join(', ')

function puertoLibre() {
  return new Promise((resolver) => {
    const s = createServer().listen(0, '127.0.0.1', () => {
      const { port } = s.address()
      s.close(() => resolver(port))
    })
  })
}

async function esperar(prueba, segundos, vivo = () => true) {
  const limite = Date.now() + segundos * 1000
  while (Date.now() < limite && vivo()) {
    if (await prueba().catch(() => false)) return true
    await new Promise((r) => setTimeout(r, 300))
  }
  return false
}

function limpiar() {
  for (const hijo of procesos) hijo.kill()
  procesos.clear()
  for (const cerrar of cierres.splice(0)) cerrar()
}
for (const senal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(senal, () => {
    limpiar()
    process.exit(130)
  })
}

let servida
const ctx = { raiz, base, op, salida, entorno, toca, corre, existentes, todos, fila, ejecutar, servicio, sinColor, contar, describir, puertoLibre, esperar, salir, alTerminar: (fn) => cierres.push(fn), servir: (app) => (servida = app) }

// --- Revisión del cambio, igual en todos los proyectos ---
function revisarDiff() {
  const control = 'Control del cambio'
  const atrasados = Number(git('rev-list', '--count', `HEAD..${ramaBase}`))
  fila('Rama al día', control, atrasados ? 'Aviso' : 'Pasa', atrasados ? `faltan ${plural(atrasados, 'commit')} de ${ramaBase}: intégralo y repite` : `incluye todo ${ramaBase}`)

  const codigo = existentes.filter(esCodigo)
  const pruebas = existentes.filter(esPrueba)
  if (codigo.length === 0) fila('Pruebas nuevas', control, 'No aplica', 'el ticket no cambia código de aplicación')
  else fila('Pruebas nuevas', control, pruebas.length ? 'Pasa' : 'Falla', pruebas.length ? `${plural(pruebas.length, 'archivo')} de prueba en el cambio` : `${plural(codigo.length, 'archivo')} de código y ninguna prueba`)

  const agregado = (archivo) => (sinSeguir.includes(archivo) ? readFileSync(archivo, 'utf8') : lineas(git('diff', base, '--', archivo)).filter((l) => l.startsWith('+')).map((l) => l.slice(1)).join('\n'))
  const saltadas = pruebas.filter((archivo) => /\b(it|test|describe)\.(only|skip)\(|\b(xit|xdescribe|fit|fdescribe)\(|@pytest\.mark\.skip/.test(agregado(archivo)))
  if (saltadas.length) fila('Pruebas omitidas', control, 'Falla', `hay pruebas omitidas o aisladas en ${saltadas.join(', ')}`)

  if (perfil.errores_en_espanol) {
    const ingles = codigo.filter((f) => perfil.errores_en_espanol.test(f)).flatMap((archivo) =>
      [...agregado(archivo).matchAll(/(?:Exception|Error)\(\s*(['"`])(.*?)\1/gs)]
        .map((m) => m[2].replace(/\$\{.*?\}/g, ''))
        .filter((mensaje) => /\b(the|is|not|must|required|invalid|failed|cannot|missing|does|exceeds|too|already|found|allowed)\b/i.test(mensaje))
        .map((mensaje) => `«${mensaje}» (${archivo})`),
    )
    if (ingles.length) fila('Mensajes en español', control, 'Falla', ingles.join(' · '))
  }

  const editadas = perfil.migraciones ? cambios.filter(([estado, archivo]) => estado !== 'A' && perfil.migraciones.test(archivo)).map(([, archivo]) => archivo) : []
  if (editadas.length) fila('Migraciones editadas', control, 'Falla', `ya estaban integradas: ${editadas.join(', ')}. Crea una nueva`)
}

async function correr(paso) {
  if (enCi(paso)) {
    const evidencia = ci.pasos.find(p => p.id === paso.id)
    fila(paso.nombre, paso.tipo, 'Pasa', `CI · ${evidencia.control} · ${ci.enlace}`)
    filas.at(-1).en_ci = true
    filas.at(-1).id = paso.id
    return
  }
  if (paso.ejecutar) return paso.ejecutar(ctx)
  const r = await ejecutar(paso.id, [], { comando: paso.comando, cwd: join(raiz, paso.carpeta ?? ''), env: paso.env })
  const cantidad = contar(r.texto)
  // Un comando de pruebas que termina bien sin ejecutar ninguna no prueba nada.
  const vacio = r.ok && paso.tipo !== 'Estáticas' && cantidad.pasan === 0 && !paso.sin_conteo
  const estado = !r.ok ? (paso.informativo ? 'Aviso' : 'Falla') : vacio || (paso.tipo !== 'Estáticas' && cantidad.omitidas) ? 'Aviso' : 'Pasa'
  fila(paso.nombre, paso.tipo, estado, `${vacio ? 'terminó bien, pero no se reconoció ninguna prueba ejecutada' : describir(cantidad) || (r.ok ? 'sin errores' : paso.informativo ? 'con errores; no bloquea' : 'ver log')} · ${r.segundos} s`, { log: r.log, cantidad: cantidad.pasan || undefined })
  return r.ok
}

/** Las líneas que explican la falla, para no tener que leer el registro completo. */
function extracto(log) {
  const utiles = lineas(sinColor(readFileSync(join(raiz, log), 'utf8'))).map((l) => l.trim().slice(0, 180)).filter((l) => /●|✕|✖|×|^FAIL|\bFAIL\b|[Ee]rror\b|Expected|Received|expected|not ok|\[warn\]/.test(l))
  return [...new Set(utiles)].slice(0, 15)
}

function escribirResumen() {
  if (huella() !== huellaInicial) fila('Código estable', 'Control del cambio', 'Bloqueado', 'la rama o los archivos cambiaron durante la corrida: repítela sin tocar el checkout')
  const malas = filas.filter((f) => ['Falla', 'Bloqueado'].includes(f.estado))
  const commit = git('rev-parse', '--short', 'HEAD')
  const sucio = haySinCommit(perfil)
  // Una corrida parcial no reemplaza a la completa.
  writeFileSync(join(salida, solo ? 'resumen-parcial.json' : 'resumen.json'), JSON.stringify({ ticket: op.ticket, tipo: op.tipo, rama_base: ramaBase, evidencia_ci: filas.some(f=>f.en_ci) ? ci : null, arbol: arbolActual(perfil), commit, sucio, completa: !solo, verde: malas.length === 0, sugiere_servidor: sugiereServidor, filas }, null, 2))
  if (!solo && !filas.some((f) => f.estado === 'Bloqueado')) writeFileSync(rutaCorridas, JSON.stringify([...recientes, Date.now()]))
  console.log(`\n${malas.length ? 'NO LISTO' : solo ? 'PARCIAL (repite sin --solo)' : filas.some((f) => f.estado === 'Aviso') ? 'PRUEBAS EN VERDE, CON AVISOS' : 'PRUEBAS EN VERDE'} · ${op.ticket} @ ${commit}${sucio ? ' + cambios sin commit' : ''}`)
  for (const f of malas) {
    console.log(`  ${f.paso}: ${f.detalle}${f.log ? ` → ${f.log}` : ''}`)
    if (f.log) for (const l of extracto(f.log)) console.log(`    ${l}`)
  }
  if (filas.some((f) => f.estado === 'En CI')) console.log('Falta la CI del PR: corre sola al abrirlo o actualizarlo.')
  console.log(`Resultados: ${corta(raiz, salida)}/`)
  return malas.length === 0
}

async function principal() {
  await perfil.preparar?.(ctx)
  revisarDiff()
  // Los grupos van en orden; dentro de un grupo, los pasos corren a la vez.
  const activos = pasos.filter((paso) => corre(paso.id) || (paso.detiene && aplica(paso)))
  for (const grupo of [...new Set(activos.map((paso) => paso.grupo ?? 2))].sort((a, b) => a - b)) {
    const delGrupo = activos.filter((paso) => (paso.grupo ?? 2) === grupo)
    const resultados = await Promise.all(delGrupo.map(correr))
    // Un paso puede devolver una función para terminar su trabajo con la máquina ya libre.
    for (const [i, resultado] of resultados.entries()) if (typeof resultado === 'function') resultados[i] = await resultado()
    if (delGrupo.some((paso, i) => paso.detiene && resultados[i] === false)) {
      fila('Resto de pruebas', 'Control del cambio', 'Bloqueado', 'no se ejecutaron porque falló un paso previo')
      return escribirResumen()
    }
  }
  const ok = escribirResumen()
  if (op.servir && !servida) console.log('La app no se pudo dejar abierta: revisa el smoke, o levántala como indica el README.')
  if (servida) {
    const rutaApp = join(salida, 'app.json')
    writeFileSync(rutaApp, JSON.stringify(servida, null, 2))
    cierres.push(() => rmSync(rutaApp, { force: true }))
    console.log(`\nApp de prueba en ${servida.web} · datos y cuentas en ${corta(raiz, rutaApp)}\nPara apagarla, borra ese archivo.`)
    while (existsSync(rutaApp)) await new Promise((r) => setTimeout(r, 1000))
  }
  return ok
}

const latido = setInterval(() => {}, 60_000)
principal()
  .then((ok) => (process.exitCode = ok ? 0 : 1))
  .catch((error) => {
    console.error(error)
    process.exitCode = 1
  })
  .finally(() => {
    clearInterval(latido)
    limpiar()
  })
