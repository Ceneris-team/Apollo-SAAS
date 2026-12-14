// QA HU-42 · API y base: respuesta correcta y explicación de cada fallo (CP-473 a CP-478, CP-480 a CP-485, CP-487).
// Uso: node qa/apollo/scripts/verificar_hu42_api.mjs  (API en :3141 con rol RLS, base apollo-qa-hu41)
import { execFileSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'

const BASE = 'http://127.0.0.1:3141/api'
const sec = JSON.parse(readFileSync('qa/apollo/_local/hu42/secrets.json'))
const datos = JSON.parse(readFileSync('qa/apollo/_local/hu42/datos.json'))
const { sinRepetir, repetir } = datos.cursos
const borrador = datos.cursos.borradorAdmin ?? JSON.parse(readFileSync('qa/apollo/_local/hu41/datos.json')).cursos.borradorAdmin

const sql = (q) =>
  execFileSync('docker', ['exec', 'apollo-qa-hu41', 'psql', '-U', 'apollo', '-d', 'apollo', '-Atc', q], { encoding: 'utf8' }).trim()
const contenido = (revisionId) => JSON.parse(sql(`select contenido from juegos_revisiones where id='${revisionId}'`))
const juegosDe = (curso) =>
  sql(`select id||'|'||titulo from capsulas where capacitacion_id='${curso}' and tipo='JUEGO' order by orden`)
    .split('\n')
    .map((l) => l.split('|'))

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
const rTrab = (curso, cap) => `/mis-capacitaciones/${curso}/capsulas/${cap}/juego`
const rAutor = (curso, cap) => `/capacitaciones/${curso}/capsulas/${cap}/juego`
const intentos = () => Number(sql('select count(*) from intentos_juego'))
const norm = (r) => JSON.stringify((r ?? []).map((x) => Object.fromEntries(Object.entries(x).sort())))
const fuga = (x) => /"explanation"|"correctaId"/.test(JSON.stringify(x))

/** Respuesta con errores a propósito (y lo que el backend debe devolver como fallos). */
function respuestaConErrores(c, publico) {
  if (c.templateId === 'drag_drop_blocks') {
    const ids = c.data.steps.map((s) => s.id)
    const answer = [ids[1], ids[0], ...ids.slice(2)] // intercambia los 2 primeros
    const fallos = c.data.steps.slice(0, 2).map((s, i) => ({ itemId: s.id, item: s.texto, correctAnswer: `Posición ${i + 1}`, userAnswer: `Posición ${2 - i}`, explanation: s.explanation }))
    return { answer, fallos }
  }
  if (c.templateId === 'document_viewer') return { answer: { lastPage: c.data.pages }, fallos: [] }
  const texto = new Map(c.data.opciones.map((o) => [o.id, o.texto]))
  const items = c.data.items
  if (c.templateId === 'match_pairs') {
    // rota las parejas correctas: todas fallan y cada destino se usa una vez
    const answer = items.map((it, i) => ({ itemId: it.id, opcionId: items[(i + 1) % items.length].correctaId }))
    const fallos = items.map((it, i) => ({ itemId: it.id, item: it.texto, correctAnswer: texto.get(it.correctaId), userAnswer: texto.get(answer[i].opcionId), explanation: it.explanation }))
    return { answer, fallos }
  }
  // clasificar, verdadero/falso, escenario: falla los ítems pares; en V/F el primero se deja sin responder (tiempo agotado)
  const answer = items.map((it, i) => {
    if (i % 2) return { itemId: it.id, opcionId: it.correctaId }
    if (c.templateId === 'true_false' && i === 0) return { itemId: it.id, opcionId: null }
    return { itemId: it.id, opcionId: it.opcionesIds.find((o) => o !== it.correctaId) }
  })
  const fallos = items.flatMap((it, i) => (i % 2 ? [] : [{ itemId: it.id, item: it.texto, correctAnswer: texto.get(it.correctaId), userAnswer: answer[i].opcionId ? texto.get(answer[i].opcionId) : 'Sin respuesta', explanation: it.explanation }]))
  return { answer, fallos }
}
function respuestaCorrecta(c) {
  if (c.templateId === 'drag_drop_blocks') return c.data.steps.map((s) => s.id)
  if (c.templateId === 'document_viewer') return { lastPage: c.data.pages }
  return c.data.items.map((it) => ({ itemId: it.id, opcionId: it.correctaId }))
}
const CP = { drag_drop_blocks: 'CP-473', classify_blocks: 'CP-474', match_pairs: 'CP-475', true_false: 'CP-476', decision_scenario: 'CP-477', document_viewer: 'CP-478' }

const admin = await sesion('admin.qa')
const trab = await sesion('trab.qa')
const trab2 = await sesion('trab2.qa')
const otraTrab = await sesion('trab.qa', 'otraqa')
const otraAdmin = await sesion('admin.qa', 'otraqa')
console.log(`# dev ae90694 · API con rol RLS apo190_rt · intentos_juego al inicio: ${intentos()}`)

// ---------- CP-473 a CP-478 y CP-483: jugar con errores en cada juego (curso sin repetir)
console.log('\n## Fallos con respuesta correcta y explicación (curso «Sin repetir», 10 juegos)')
const jugados = []
for (const [cap, titulo] of juegosDe(sinRepetir)) {
  const g = await pedir(trab, 'GET', rTrab(sinRepetir, cap))
  const c = contenido(g.j.revisionId)
  const cp = CP[c.templateId]
  ok('CP-483', `«${titulo}» sin soluciones antes de responder`, g.s === 200 && !fuga(g.j), `HTTP ${g.s} · ${c.templateId}`)
  const { answer, fallos: esperados } = respuestaConErrores(c, g.j.payload)
  const antes = intentos()
  const r = await pedir(trab, 'POST', `${rTrab(sinRepetir, cap)}/intentos`, { clave: randomUUID(), revisionId: g.j.revisionId, answer })
  const review = r.j?.resultado?.review ?? []
  const iguales = review.length === esperados.length && esperados.every((e) => {
    const x = review.find((y) => y.itemId === e.itemId)
    return x && x.item === e.item && x.correctAnswer === e.correctAnswer && x.userAnswer === e.userAnswer && x.explanation === e.explanation && x.explanation.trim().length > 0
  })
  ok(cp, `«${titulo}»: ${esperados.length} fallos con respuesta, correcta y explicación`, [200, 201].includes(r.s) && iguales && intentos() === antes + 1,
    `HTTP ${r.s} · puntaje ${r.j?.resultado?.score}/${r.j?.resultado?.maxScore} · fallos devueltos ${review.length}`)
  if (esperados.length) console.log(`      ej.: «${review[0]?.item}» · tu respuesta «${review[0]?.userAnswer}» · correcta «${review[0]?.correctAnswer}» · «${review[0]?.explanation}»`)
  jugados.push({ cap, titulo, c, revisionId: g.j.revisionId, answer, r })
}

// ---------- CP-479 (API): al reabrir, el resultado guardado trae los fallos y explicaciones
const orden = jugados.find((j) => j.c.templateId === 'drag_drop_blocks')
const re = await pedir(trab, 'GET', rTrab(sinRepetir, orden.cap))
ok('CP-479', 'Reabrir el juego devuelve el resultado guardado con sus explicaciones', re.s === 200 && norm(re.j.resultadoAnterior?.review) === norm(orden.r.j.resultado.review), `HTTP ${re.s} · ${re.j.resultadoAnterior?.review?.length ?? 0} fallos`)

// ---------- CP-483: validaciones e idempotencia
console.log('\n## Validaciones e idempotencia')
const rep = await pedir(trab, 'GET', rTrab(repetir, orden.cap.replace(/.*/, juegosDe(repetir)[0][0])))
const capR = juegosDe(repetir)[0][0]
const cR = contenido(rep.j.revisionId)
const ids = cR.data.steps.map((s) => s.id)
for (const [nombre, answer] of [['ids repetidos', [ids[0], ids[0], ...ids.slice(2)]], ['falta un paso', ids.slice(1)], ['id ajeno', [randomUUID(), ...ids.slice(1)]], ['cuerpo vacío', undefined]]) {
  const r = await pedir(trab, 'POST', `${rTrab(repetir, capR)}/intentos`, answer === undefined ? {} : { clave: randomUUID(), revisionId: rep.j.revisionId, answer })
  ok('CP-483', `${nombre} → 400 entendible`, r.s === 400 && typeof r.j.message === 'string' && !/stack|prisma|SELECT/i.test(JSON.stringify(r.j)), `HTTP ${r.s} · «${r.j.message}»`)
}
const clave = randomUUID()
const n0 = intentos()
const a1 = await pedir(trab, 'POST', `${rTrab(repetir, capR)}/intentos`, { clave, revisionId: rep.j.revisionId, answer: [...ids].reverse() })
const a2 = await pedir(trab, 'POST', `${rTrab(repetir, capR)}/intentos`, { clave, revisionId: rep.j.revisionId, answer: [...ids].reverse() })
ok('CP-483', 'Mismo envío dos veces (misma clave) → un solo intento', a1.j.intentoId && a1.j.intentoId === a2.j.intentoId && intentos() === n0 + 1, `intentos +${intentos() - n0}`)
const n1 = intentos()
const otro = await pedir(trab, 'POST', `${rTrab(sinRepetir, orden.cap)}/intentos`, { clave: randomUUID(), revisionId: orden.revisionId, answer: respuestaCorrecta(orden.c) })
ok('CP-483', 'Curso sin repetir: un segundo intento devuelve el primero y no guarda otro', otro.j.intentoId === orden.r.j.intentoId && intentos() === n1, `intentos +${intentos() - n1}`)

// ---------- CP-478: todo correcto → no inventa fallos (curso con repetir)
console.log('\n## Todo correcto (curso «Con repetir»)')
for (const [cap, titulo] of juegosDe(repetir).slice(0, 6)) {
  const g = await pedir(trab, 'GET', rTrab(repetir, cap))
  const c = contenido(g.j.revisionId)
  const r = await pedir(trab, 'POST', `${rTrab(repetir, cap)}/intentos`, { clave: randomUUID(), revisionId: g.j.revisionId, answer: respuestaCorrecta(c) })
  ok('CP-478', `«${titulo}» todo correcto → sin fallos y aprobado`, r.j?.resultado?.review?.length === 0 && r.j.resultado.passed === true, `${r.j?.resultado?.score}/${r.j?.resultado?.maxScore}`)
}

// ---------- CP-484: acceso
console.log('\n## Permisos y aislamiento')
const capS = orden.cap
for (const [cp, nombre, cookie, met, esperado] of [
  ['CP-484', 'sin sesión → 401', null, 'GET', [401]],
  ['CP-484', 'trabajador sin asignación → 404', trab2, 'GET', [403, 404]],
  ['CP-484', 'trabajador de otra empresa → 404', otraTrab, 'GET', [403, 404]],
  ['CP-484', 'administrador en la ruta del trabajador → 403', admin, 'GET', [403]],
  ['CP-484', 'trabajador sin asignación: enviar intento → 404', trab2, 'POST', [403, 404]],
  ['CP-484', 'trabajador de otra empresa: enviar intento → 404', otraTrab, 'POST', [403, 404]],
]) {
  const r = met === 'GET' ? await pedir(cookie, 'GET', rTrab(sinRepetir, capS)) : await pedir(cookie, 'POST', `${rTrab(sinRepetir, capS)}/intentos`, { clave: randomUUID(), revisionId: orden.revisionId, answer: orden.answer })
  ok(cp, nombre, esperado.includes(r.s) && !fuga(r.j), `HTTP ${r.s}`)
}
const rA = await pedir(otraAdmin, 'GET', `${rAutor(sinRepetir, capS)}`)
ok('CP-484', 'administrador de otra empresa no ve el juego (ni sus explicaciones)', [403, 404].includes(rA.s) && !fuga(rA.j), `HTTP ${rA.s}`)
const vis = sql(`set role apo190_rt; select count(*) from intentos_juego`).split('\n').pop()
ok('CP-484', 'RLS: el rol de la API sin empresa en contexto no ve intentos', vis === '0', `filas visibles ${vis}`)

// ---------- CP-485: vista previa del autor
console.log('\n## Vista previa (autor)')
const n2 = intentos()
const pv = await pedir(admin, 'GET', `${rAutor(sinRepetir, orden.cap)}/vista-previa`)
const pr = await pedir(admin, 'POST', `${rAutor(sinRepetir, orden.cap)}/${pv.j.revisionId}/vista-previa`, orden.answer)
ok('CP-485', 'La vista previa devuelve los mismos fallos y explicaciones, sin guardar', norm(pr.j.resultado?.review) === norm(orden.r.j.resultado.review) && !fuga(pv.j) && intentos() === n2, `HTTP ${pr.s} · intentos +${intentos() - n2}`)

// ---------- CP-481: no se guarda contenido sin explicación
console.log('\n## Contenido sin explicación (curso en borrador)')
const [capB] = juegosDe(borrador).find(([c]) => true)
const revB = await pedir(admin, 'GET', rAutor(borrador, capB))
const base = revB.j.contenido
const hash0 = sql(`select md5(contenido::text) from juegos_revisiones where id='${revB.j.id}'`)
for (const [nombre, valor] of [['explicación vacía', ''], ['explicación con solo espacios', '   '], ['sin explicación', undefined]]) {
  const c = structuredClone(base)
  const lista = c.data.steps ?? c.data.items
  if (valor === undefined) delete lista[0].explanation; else lista[0].explanation = valor
  const r = await pedir(admin, 'PUT', `${rAutor(borrador, capB)}/borrador`, c)
  ok('CP-481', `${nombre} → 400`, r.s === 400, `HTTP ${r.s} · «${r.j.message}»`)
}
ok('CP-481', 'La revisión guardada no cambió', sql(`select md5(contenido::text) from juegos_revisiones where id='${revB.j.id}'`) === hash0)

// ---------- CP-487: todo el contenido de juegos con explicación
console.log('\n## Contenido de juegos en la base')
const sinExp = sql(`select count(*) from juegos_revisiones j, lateral jsonb_array_elements(coalesce(j.contenido->'data'->'items', j.contenido->'data'->'steps', '[]'::jsonb)) e where coalesce(trim(e->>'explanation'),'') = ''`)
const total = sql(`select count(*) from juegos_revisiones j, lateral jsonb_array_elements(coalesce(j.contenido->'data'->'items', j.contenido->'data'->'steps', '[]'::jsonb)) e`)
ok('CP-487', 'Todos los elementos de los juegos guardados tienen explicación', sinExp === '0', `${total} elementos · ${sinExp} sin explicación`)

// ---------- CP-480 (API): juego republicado después de un intento
console.log('\n## Juego republicado después de un intento (curso «Sin repetir», ordenar)')
const actual = await pedir(admin, 'GET', rAutor(sinRepetir, orden.cap))
const g1 = await pedir(admin, 'PUT', `${rAutor(sinRepetir, orden.cap)}/borrador`, actual.j.contenido)
const g2 = await pedir(admin, 'POST', `${rAutor(sinRepetir, orden.cap)}/${g1.j.id}/enviar`)
const g3 = await pedir(admin, 'POST', `${rAutor(sinRepetir, orden.cap)}/${g1.j.id}/publicar`)
console.log(`      guardar ${g1.s} · enviar ${g2.s} · publicar ${g3.s} (mismo texto; el servidor genera ids nuevos)`)
const nuevo = await pedir(trab, 'GET', rTrab(sinRepetir, orden.cap))
const idsNuevos = new Set(nuevo.j.payload.data.steps.map((s) => s.id))
const respAnt = nuevo.j.resultadoAnterior?.answers ?? []
const coinciden = respAnt.filter((id) => idsNuevos.has(id)).length
ok('CP-480', 'El resultado anterior se puede leer con el juego publicado', coinciden === respAnt.length,
  `revisión nueva ${nuevo.j.revisionId !== orden.revisionId ? 'sí' : 'no'} · ${coinciden} de ${respAnt.length} pasos del resultado anterior existen en el juego nuevo`)
console.log(JSON.stringify({ cp480: { curso: sinRepetir, capsula: orden.cap } }))

console.log(`\n# ${fallos ? fallos + ' verificación(es) fallida(s)' : 'Todas las verificaciones pasan'}`)
process.exit(fallos ? 1 : 0)
