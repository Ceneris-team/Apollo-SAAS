const assert = require('node:assert/strict')
const { test } = require('node:test')
const { randomUUID } = require('node:crypto')
const { Client } = require('../../../apps/api/node_modules/pg')
const secret = require('../_local/ht20/secretos.json')
const api = 'http://127.0.0.1:5141/api'
const prefix = '40800000-0000-4000-8000-'
const course = prefix + '000000006009'
const capsule = prefix + '000000600901'
const root = '/mis-capacitaciones/' + course
const video = root + '/capsulas/' + capsule
const uidHistory = prefix + '000000000225'
const uid = prefix + '000000000224'
const company = suffix => prefix + suffix.padStart(12, '0')

function connection(kind) {
  const url = new URL(secret[kind])
  if (url.hostname !== '127.0.0.1' || url.port !== '5434') throw new Error('Se exige PostgreSQL local')
  url.pathname = '/apollo_hu46_r1_c9b5663'
  return new Client({ connectionString: url.href })
}

async function sql(statement, values) {
  const client = connection('admin')
  await client.connect()
  try { return (await client.query(statement, values)).rows }
  finally { await client.end() }
}

async function send(cookie, method, endpoint, data) {
  const response = await fetch(api + endpoint, {
    method,
    headers: { ...(cookie ? { cookie } : {}), ...(data === undefined ? {} : { 'Content-Type': 'application/json' }) },
    body: data === undefined ? undefined : JSON.stringify(data),
  })
  return { status: response.status, body: await response.json() }
}

async function login(user, tenant = 'qa-ht20-a') {
  const response = await fetch(api + '/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ subdominio: tenant, usuario: user, password: secret.usuario }),
  })
  assert.equal(response.status, 200)
  return response.headers.getSetCookie().find(cookie => cookie.startsWith('apollo_access=')).split(';')[0]
}

test('CP-829 y CP-835 · un avance histórico completo con preguntas pendientes deja de contar', async () => {
  const session = await login('t025')
  const before = await send(session, 'GET', video + '/avance')
  assert.equal(before.status, 200)
  assert.deepEqual(before.body, { segundoMaximo: 3.5, completada: false, registra: true })
  const list = await send(session, 'GET', root + '/capsulas')
  assert.equal(list.status, 200)
  assert(!list.body.videosCompletados?.includes(capsule))
  const { versionRecorrido: version } = list.body
  const save = await send(session, 'PUT', root + '/avance', {
    version, seccionId: capsule, completadas: [capsule], respuestas: {}, posiciones: { [capsule]: { segundo: 3 } },
  })
  assert.equal(save.status, 200)
  const [count] = await sql('select capsulas_completadas from avances_capacitacion where usuario_id=$1 and capacitacion_id=$2', [uidHistory, course])
  assert.equal(count.capsulas_completadas, 0)
  const close = await send(session, 'POST', root + '/finalizar', { version, secciones: [capsule], respuestas: {} })
  assert.equal(close.status, 409)
  assert.match(close.body.message, /preguntas|video/i)
  console.log('Avance anterior: 20 s/completo; GET:', before.body, 'listado:', list.body.videosCompletados ?? [], 'contador:', count.capsulas_completadas, 'cierre:', close.status, close.body.message)
})

test('CP-831 y CP-832 · dos envíos con la misma clave, metadatos, RLS e inmutabilidad', async () => {
  const session = await login('t024')
  const list = await send(session, 'GET', video + '/preguntas')
  assert.equal(list.status, 200)
  const first = list.body.preguntas[0]
  const endpoint = video + '/preguntas/' + first.id + '/respuesta'
  const key = randomUUID()
  const request = { clave: key, opciones: ['f'] }
  const sends = await Promise.all([send(session, 'POST', endpoint, request), send(session, 'POST', endpoint, request)])
  assert.deepEqual(sends[0], sends[1])
  assert.equal(sends[0].status, 200)
  assert.equal(sends[0].body.correcta, false)
  assert.deepEqual(Object.keys(sends[0].body).sort(), ['correcta', 'explicacion', 'numeroIntento'])
  const retry = await send(session, 'POST', endpoint, { clave: randomUUID(), opciones: ['v'] })
  assert.equal(retry.status, 200)
  assert.equal(retry.body.correcta, true)
  assert.equal(retry.body.numeroIntento, sends[0].body.numeroIntento + 1)

  const rows = await sql('select numero_intento,opciones_elegidas,segundo_video,version_preguntas from eventos_aprendizaje where clave=$1 and usuario_id=$2', [key, uid])
  assert.deepEqual(rows, [{ numero_intento: sends[0].body.numeroIntento, opciones_elegidas: ['f'], segundo_video: 3, version_preguntas: 7 }])
  console.log('Respuestas concurrentes:', sends.map(x => x.status), 'reinicio de red: 1 fila;', rows[0], 'intento siguiente:', retry.body.numeroIntento)
  const outsider = await login('b001', 'qa-ht20-b')
  const otherTenant = await send(outsider, 'GET', video + '/preguntas')
  const anonymous = await send(null, 'GET', video + '/preguntas')
  assert.equal(otherTenant.status, 404)
  assert.equal(anonymous.status, 401)
  const db = connection('run')
  await db.connect()
  try {
    await db.query('begin')
    for (const [tenant, expected] of [['1', 1], ['2', 0]]) {
      await db.query("select set_config('app.empresa_id',$1,true), set_config('app.is_platform','false',true)", [company(tenant)])
      const { rowCount } = await db.query('select id from eventos_aprendizaje where clave=$1', [key])
      assert.equal(rowCount, expected)
    }
    await db.query("select set_config('app.empresa_id',$1,true)", [company('1')])
    await assert.rejects(db.query('update eventos_aprendizaje set enunciado=enunciado where clave=$1', [key]), { code: '55000' })
    console.log('API sin sesión: 401; otra empresa: 404. RLS: empresa propietaria 1 fila, otra empresa 0; UPDATE rechazado con 55000 y reversión de transacción.')
  } finally {
    await db.query('rollback')
    await db.end()
  }
})

