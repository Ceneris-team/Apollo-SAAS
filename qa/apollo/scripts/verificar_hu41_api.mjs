// QA HU-41 · API y base: vista previa de juegos (CP-463 a CP-470, CP-472).
// Uso: node qa/apollo/scripts/verificar_hu41_api.mjs  (API en :3141, base apollo-qa-hu41)
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const BASE = 'http://127.0.0.1:3141/api'
const sec = JSON.parse(readFileSync('qa/apollo/_local/hu41/secrets.json'))
const datos = JSON.parse(readFileSync('qa/apollo/_local/hu41/datos.json'))
const { borradorAdmin, borradorSuper, publicado } = datos.cursos

const sql = (q) =>
  execFileSync('docker', ['exec', 'apollo-qa-hu41', 'psql', '-U', 'apollo', '-d', 'apollo', '-Atc', q], { encoding: 'utf8' }).trim()
const tablas = sql("select tablename from pg_tables where schemaname='public' and tablename not in ('sesiones','intentos_login','_prisma_migrations') order by 1").split('\n')
const foto = () => Object.fromEntries(tablas.map((t) => [t, sql(`select count(*) || ':' || coalesce(md5(string_agg(x::text, '|' order by x::text)),'') from "${t}" x`)]))
const cambios = (a, b) => tablas.filter((t) => a[t] !== b[t])

async function sesion(usuario, subdominio = 'andinaqa') {
  const r = await fetch(`${BASE}/auth/login`, { method: 'POST', headers: { connection: 'close', 'content-type': 'application/json', origin: 'http://localhost:5241' }, body: JSON.stringify({ usuario, password: sec.user, subdominio }) })
  if (!r.ok) throw new Error(`login ${usuario}: ${r.status} ${await r.text()}`)
  return r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ')
}
async function pedir(cookie, metodo, ruta, cuerpo) {
  const r = await fetch(BASE + ruta, { method: metodo, headers: { connection: 'close', ...(cookie ? { cookie } : {}), origin: 'http://localhost:5241', ...(cuerpo !== undefined ? { 'content-type': 'application/json' } : {}) }, body: cuerpo !== undefined ? JSON.stringify(cuerpo) : undefined })
  const t = await r.text()
  let j
  try { j = JSON.parse(t) } catch { j = t }
  return { s: r.status, j }
}
let fallos = 0
const ok = (cp, nombre, cond, detalle = '') => { if (!cond) fallos++; console.log(`${cond ? 'PASA ' : 'FALLA'} ${cp} · ${nombre}${detalle ? ' · ' + detalle : ''}`) }

const juegosDe = (curso) => sql(`select id||'|'||titulo from capsulas where capacitacion_id='${curso}' and tipo='JUEGO' order by orden`).split('\n').map((l) => l.split('|'))
const ruta = (curso, cap) => `/capacitaciones/${curso}/capsulas/${cap}/juego`

const admin = await sesion('admin.qa')
const sup = await sesion('super.qa')
const sup2 = await sesion('super2.qa')
const trab = await sesion('trab.qa')
const otra = await sesion('admin.qa', 'otraqa')

const antes = foto()
console.log(`# Commit adbada1 · ${tablas.length} tablas vigiladas (excluidas sesiones e intentos_login)`)

const abiertos = []
for (const [cap, titulo] of juegosDe(borradorAdmin)) {
  const r = await pedir(admin, 'GET', `${ruta(borradorAdmin, cap)}/vista-previa`)
  const texto = JSON.stringify(r.j)
  abiertos.push({ cap, titulo, ...r.j })
  ok('CP-467', `GET vista previa «${titulo}» (${r.j.payload?.templateId})`, r.s === 200 && !/"explanation"|"correct|"esCorrect|"correcta/.test(texto), `HTTP ${r.s}`)
}

const orden = abiertos.find((a) => a.payload?.templateId === 'drag_drop_blocks')
const respuesta = orden.payload.data.steps.map((p) => p.id)
let ultimo
for (let i = 0; i < 5; i++) ultimo = await pedir(admin, 'POST', `${ruta(borradorAdmin, orden.cap)}/${orden.revisionId}/vista-previa`, respuesta)
const pr = ultimo.j.resultado
ok('CP-467', 'POST vista previa ×5 devuelve resultado', [200, 201].includes(ultimo.s) && !!pr, `HTTP ${ultimo.s} · puntaje ${pr?.score}/${pr?.maxScore}`)
const despues = foto()
const d = cambios(antes, despues)
ok('CP-464', 'Base sin cambios tras 9 aperturas y 5 correcciones', d.length === 0, d.length ? 'cambiaron: ' + d.join(',') : `0 de ${tablas.length} tablas cambiaron`)
for (const t of ['intentos_juego', 'avances_capacitacion', 'asignaciones_trabajador']) if (tablas.includes(t)) console.log(`      ${t}: ${antes[t].split(':')[0]} → ${despues[t].split(':')[0]} filas`)

const [capA] = juegosDe(borradorAdmin)[0]
const [capS] = juegosDe(borradorSuper)[0]
const caso = async (cp, nombre, cookie, curso, cap, esperado) => {
  const r = await pedir(cookie, 'GET', `${ruta(curso, cap)}/vista-previa`)
  ok(cp, nombre, esperado.includes(r.s), `HTTP ${r.s}${r.j?.message ? ' · ' + r.j.message : ''}`)
}
await caso('CP-468', 'sin sesión → 401', null, borradorAdmin, capA, [401])
await caso('CP-468', 'trabajador → 403', trab, borradorAdmin, capA, [403])
await caso('CP-463', 'supervisor creador → 200', sup, borradorSuper, capS, [200])
await caso('CP-463', 'administrador sobre curso del supervisor → 200', admin, borradorSuper, capS, [200])
await caso('CP-468', 'supervisor ajeno → 403/404', sup2, borradorSuper, capS, [403, 404])
await caso('CP-468', 'supervisor sobre curso del admin → 403/404', sup, borradorAdmin, capA, [403, 404])
await caso('CP-468', 'administrador de otra empresa → 403/404', otra, borradorAdmin, capA, [403, 404])
const url = `${ruta(borradorAdmin, orden.cap)}/${orden.revisionId}/vista-previa`
const rOtra = await pedir(otra, 'POST', url, respuesta)
ok('CP-468', 'otra empresa: POST → 403/404', [403, 404].includes(rOtra.s), `HTTP ${rOtra.s}`)

for (const [nombre, cuerpo] of [['cuerpo vacío', {}], ['ids repetidos', [respuesta[0], respuesta[0], respuesta[1]]], ['ids ajenos', respuesta.map((_, i) => `00000000-0000-4000-8000-00000000000${i}`)]]) {
  const r = await pedir(admin, 'POST', url, cuerpo)
  ok('CP-469', `${nombre} → 400 sin traza`, r.s === 400 && !/\bat \w|stack|prisma/i.test(JSON.stringify(r.j)), `HTTP ${r.s} · ${r.j?.message}`)
}
const rOtraCap = await pedir(admin, 'GET', `${ruta(borradorAdmin, capS)}/vista-previa`)
ok('CP-469', 'cápsula de otro curso → 404', rOtraCap.s === 404, `HTTP ${rOtraCap.s} · ${rOtraCap.j?.message}`)
const rRev = await pedir(admin, 'GET', `${ruta(borradorAdmin, orden.cap)}/00000000-0000-4000-8000-000000000000/vista-previa`)
ok('CP-469', 'revisión inexistente → 404', rRev.s === 404, `HTTP ${rRev.s} · ${rRev.j?.message}`)
ok('CP-464', 'Base sin cambios tras todos los accesos', cambios(antes, foto()).length === 0, cambios(antes, foto()).join(',') || 'sin cambios')

const [capP] = juegosDe(publicado).find(([, t]) => t === orden.titulo)
const jugar = await pedir(trab, 'GET', `/mis-capacitaciones/${publicado}/capsulas/${capP}/juego`)
const porTexto = new Map(jugar.j.payload.data.steps.map((p) => [p.texto, p.id]))
const respT = orden.payload.data.steps.map((p) => porTexto.get(p.texto))
const n0 = Number(sql('select count(*) from intentos_juego'))
const env = await pedir(trab, 'POST', `/mis-capacitaciones/${publicado}/capsulas/${capP}/juego/intentos`, { revisionId: jugar.j.revisionId, ...(jugar.j.intento ? { intento: jugar.j.intento } : {}), clave: crypto.randomUUID(), answer: respT })
const n1 = Number(sql('select count(*) from intentos_juego'))
ok('CP-472', 'trabajador: el intento sí se guarda', [200, 201].includes(env.s) && n1 === n0 + 1, `HTTP ${env.s} · intentos_juego ${n0} → ${n1}`)
const tr = env.j.resultado
ok('CP-470', 'misma respuesta: mismo puntaje en vista previa y trabajador', !!pr && !!tr && pr.score === tr.score && pr.maxScore === tr.maxScore && pr.passed === tr.passed, `previa ${pr?.score}/${pr?.maxScore} · trabajador ${tr?.score}/${tr?.maxScore}`)

console.log(`\nResultado: ${fallos} comprobaciones fallidas`)
process.exitCode = fallos ? 1 : 0
