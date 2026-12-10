// QA HT-15 (APO-384) · CP-368: ficha con IA contra la API compilada, la base local
// y un proveedor de IA falso. Crea una empresa temporal y la elimina al terminar.
// Requiere `pnpm build`. node --test qa/apollo/scripts/qa_ht15_api.test.cjs
const assert = require('node:assert/strict')
const { spawn } = require('node:child_process')
const { randomUUID } = require('node:crypto')
const http = require('node:http')
const path = require('node:path')
const { createRequire } = require('node:module')
const { test, before, after } = require('node:test')

const API = path.resolve(__dirname, '../../../apps/api')
const req = createRequire(path.join(API, 'package.json'))
req('dotenv').config({ path: path.join(API, '.env'), quiet: true })
const { Client } = req('pg')
const { hashPassword } = require(path.join(API, 'dist/auth/password.js'))

const PUERTO = 3998
const PUERTO_IA = 3999
const BASE = `http://127.0.0.1:${PUERTO}/api`
const PASSWORD = `Qa!${randomUUID()}`
const empresaId = randomUUID()
const sufijo = empresaId.slice(0, 8)
const roles = { admin: 'ADMINISTRADOR_EMPRESA', supervisor: 'SUPERVISOR', trabajador: 'TRABAJADOR' }
const cookies = {}
let db, proveedor, api, registro = ''
let cola = []
let llamadas = []

const ficha = {
  titulo: 'Inducción QA',
  descripcion: 'Uso de EPP',
  categoria: 'SST',
  duracionMinutos: 30,
}
const OK = JSON.stringify(ficha)

before(async () => {
  db = new Client({ connectionString: process.env.DATABASE_URL })
  await db.connect()
  await db.query(
    `insert into empresas (id,razon_social,ruc,subdominio,actualizado_en)
     values ($1,'QA HT-15 temporal',$2,$3,now())`,
    [empresaId, `20${String(Date.now()).slice(-9)}`, `qaht15-${sufijo}`],
  )
  for (const [nombre, rol] of Object.entries(roles)) {
    await db.query(
      `insert into usuarios (id,empresa_id,nombres,apellidos,usuario,password_hash,rol,debe_cambiar_password)
       values ($1,$2,'QA','HT15',$3,$4,$5,false)`,
      [randomUUID(), empresaId, `qa.${nombre}.${sufijo}`, await hashPassword(PASSWORD), rol],
    )
  }

  proveedor = http.createServer((peticion, respuesta) => {
    let cuerpo = ''
    peticion.on('data', (d) => (cuerpo += d))
    peticion.on('end', () => {
      llamadas.push(JSON.parse(cuerpo))
      const siguiente = cola.shift()
      if (siguiente === 500) return respuesta.writeHead(500).end()
      respuesta.writeHead(200, { 'Content-Type': 'application/json' })
      respuesta.end(JSON.stringify({ choices: [{ message: { content: siguiente ?? '' } }] }))
    })
  })
  await new Promise((r) => proveedor.listen(PUERTO_IA, '127.0.0.1', r))

  api = spawn(process.execPath, ['dist/main.js'], {
    cwd: API,
    env: {
      ...process.env,
      PORT: String(PUERTO),
      CAPACITACION_IA_URL: `http://127.0.0.1:${PUERTO_IA}/v1`,
      CAPACITACION_IA_MODELO: 'qa-falso',
      CAPACITACION_IA_API_KEY: '',
      JWT_ACCESS_SECRET: process.env.JWT_ACCESS_SECRET || randomUUID() + randomUUID(),
    },
  })
  api.stdout.on('data', (d) => (registro += d))
  api.stderr.on('data', (d) => (registro += d))
  for (let i = 0; i < 100; i++) {
    try {
      await fetch(`${BASE}/health`)
      break
    } catch {
      await new Promise((r) => setTimeout(r, 300))
    }
  }

  for (const nombre of Object.keys(roles)) {
    const r = await fetch(`${BASE}/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        usuario: `qa.${nombre}.${sufijo}`,
        password: PASSWORD,
        subdominio: `qaht15-${sufijo}`,
      }),
    })
    assert.equal(r.status, 200, `login ${nombre}: ${await r.clone().text()}\n${registro.slice(-800)}`)
    cookies[nombre] = r.headers
      .getSetCookie()
      .map((c) => c.split(';')[0])
      .join('; ')
  }
})

after(async () => {
  api?.kill()
  proveedor?.close()
  if (!db) return
  for (const tabla of [
    'movimientos_creditos_ia',
    'avisos_limite',
    'notificaciones',
    'sesiones',
    'capacitaciones',
    'usuarios',
  ]) {
    await db.query(`delete from ${tabla} where empresa_id=$1`, [empresaId]).catch((e) => {
      console.log(`limpieza ${tabla}: ${e.message}`)
    })
  }
  await db
    .query('delete from empresas where id=$1', [empresaId])
    .catch((e) => console.log(`limpieza empresas: ${e.message}`))
  await db.end()
})

const contar = async () =>
  (
    await db.query(
      `select (select count(*)::int from capacitaciones where empresa_id=$1) capacitaciones,
              (select coalesce(sum(creditos),0)::int from movimientos_creditos_ia where empresa_id=$1) creditos`,
      [empresaId],
    )
  ).rows[0]

async function pedir(ruta, cuerpo, quien = 'admin') {
  const r = await fetch(`${BASE}${ruta}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      ...(quien && { Cookie: cookies[quien] }),
    },
    body: JSON.stringify(cuerpo),
  })
  return { status: r.status, body: await r.json().catch(() => null) }
}

async function sugerir(salidas, quien) {
  cola = [...salidas]
  llamadas = []
  const antes = await contar()
  const r = await pedir('/capacitaciones/sugerir-con-ia', { tema: 'EPP' }, quien)
  const despues = await contar()
  console.log(
    `HTTP ${r.status} · llamadas IA ${llamadas.length} · créditos +${despues.creditos - antes.creditos} · capacitaciones +${despues.capacitaciones - antes.capacitaciones}`,
  )
  return {
    ...r,
    creditos: despues.creditos - antes.creditos,
    guardadas: despues.capacitaciones - antes.capacitaciones,
  }
}

test('CP-368 salida válida: 200, una llamada, consume y no guarda hasta confirmar', async () => {
  const r = await sugerir([OK])
  assert.equal(r.status, 200)
  assert.equal(llamadas.length, 1)
  assert.equal(r.creditos, 100)
  assert.equal(r.guardadas, 0)
})

test('CP-368 inválida y luego válida: reintenta una vez con las correcciones', async () => {
  const r = await sugerir([JSON.stringify({ ...ficha, duracionMinutos: 0 }), OK])
  assert.equal(r.status, 200)
  assert.equal(llamadas.length, 2)
  assert.match(llamadas[1].messages.at(-1).content, /duracionMinutos/)
  assert.equal(r.creditos, 100)
  assert.equal(r.guardadas, 0)
})

for (const [nombre, mala] of Object.entries({
  'no es JSON': 'Aquí está tu ficha',
  'campo faltante': '{"titulo":"x"}',
  'campo de más': JSON.stringify({ ...ficha, extra: true }),
  'respuesta vacía': '',
})) {
  test(`CP-368 dos inválidas (${nombre}): 502, dos llamadas, sin guardar ni cobrar`, async () => {
    const r = await sugerir([mala, mala, OK])
    assert.equal(r.status, 502)
    assert.equal(llamadas.length, 2)
    assert.equal(r.creditos, 0)
    assert.equal(r.guardadas, 0)
  })
}

test('CP-368 error del proveedor: 502 y devuelve el crédito', async () => {
  const r = await sugerir([500])
  assert.equal(r.status, 502)
  assert.equal(r.creditos, 0)
  assert.equal(r.guardadas, 0)
})

for (const [quien, esperado] of [
  ['supervisor', 403],
  ['trabajador', 403],
  [null, 401],
]) {
  test(`CP-368 ${quien ?? 'sin sesión'}: ${esperado} sin llamar a la IA`, async () => {
    const r = await sugerir([OK], quien)
    assert.equal(r.status, esperado)
    assert.equal(llamadas.length, 0)
    assert.equal(r.creditos, 0)
  })
}

test('CP-368 guardar una ficha mal formada: 400 y ninguna fila', async () => {
  const antes = await contar()
  for (const cuerpo of [{ titulo: 'x' }, { ...ficha, intentos: 1, duracionMinutos: -5 }]) {
    assert.equal((await pedir('/capacitaciones', cuerpo)).status, 400)
  }
  assert.equal((await contar()).capacitaciones, antes.capacitaciones)
})

test('CP-368 sin créditos: no llama a la IA', async () => {
  await db.query('update empresas set limite_creditos_ia=0 where id=$1', [empresaId])
  const r = await sugerir([OK])
  assert.ok(r.status >= 400 && r.status < 500, `HTTP ${r.status}`)
  assert.equal(llamadas.length, 0)
})
