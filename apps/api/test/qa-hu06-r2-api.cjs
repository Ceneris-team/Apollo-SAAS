/* global expect, test, beforeAll, beforeEach, afterEach, afterAll */
const request = require('supertest')
const { makeApp, fixtures } = require('./qa-hu06-r2-fixture.cjs')
const { PrismaService } = require('../dist/prisma/prisma.service')
const { MSJ_CREDENCIALES } = require('../dist/auth/mensajes')

const MINUTE = 60_000
const NativeDate = Date
let app, prisma, data, now, baseTime
class QaDate extends NativeDate {
  constructor(...args) {
    super(...(args.length ? args : [now]))
  }
  static now() {
    return now
  }
}

const http = () => request(app.getHttpServer())
const login = (label, clave = data.passwords.correct) => {
  const cuenta = data.people[label]
  const empresa = data.companies.find(({ id }) => id === cuenta.empresaId)
  return http().post('/api/auth/login').send({
    usuario: cuenta.usuario,
    password: clave,
    subdominio: empresa?.subdominio,
  })
}

function cookie(response, name) {
  const entry = response.headers['set-cookie']?.find((line) => line.startsWith(name + '='))
  if (!entry) throw new Error(`Falta la cookie de ${name} en HTTP ${response.status}`)
  return entry.split(';')[0]
}

function successful(response) {
  expect(response.status).toBe(200)
  return response
}

async function session(label) {
  return await prisma.sesion.findFirstOrThrow({
    where: { usuarioId: data.people[label].id, reemplazadaPorId: null, revocadaEn: null },
    select: { expiraEn: true, ultimaActividad: true },
  })
}

beforeAll(async () => {
  app = await makeApp()
  prisma = app.get(PrismaService)
  data = await fixtures(prisma, 'apiqa')
  baseTime = NativeDate.now()
}, 30_000)
beforeEach(() => {
  now = baseTime
  global.Date = QaDate
})
afterEach(() => {
  global.Date = NativeDate
})
afterAll(async () => {
  if (app) await app.close()
})

test('CP-089 / CP-090 · cuatro perfiles y cuenta sin correo en dos empresas', async () => {
  for (const label of ['superadmin', 'admin', 'supervisor', 'worker']) {
    const user = data.people[label]
    const response = successful(await login(label))
    const expected = data.companies.find(({ id }) => id === user.empresaId)
    expect(response.body.user).toMatchObject({
      role: user.rol,
      tenantId: user.empresaId,
      email: null,
    })
    expect(response.body.user.empresa?.razonSocial ?? null).toBe(expected?.razonSocial ?? null)
    const access = cookie(response, 'apollo_access')
    const profile = successful(await http().get('/api/auth/me').set('Cookie', access))
    expect(profile.body.empresa?.razonSocial ?? null).toBe(expected?.razonSocial ?? null)
    const companies = await http().get('/api/empresas').set('Cookie', access)
    expect(companies.status).toBe(label === 'superadmin' ? 200 : 403)
    if (label === 'admin' || label === 'worker') {
      const users = await http()
        .get('/api/usuarios')
        .query({ nombre: 'Cuenta QA', pagina: 1, tamano: 20 })
        .set('Cookie', access)
      expect(users.status).toBe(label === 'admin' ? 200 : 403)
    }
  }
}, 20_000)

test('CP-091 · usuario inexistente y clave incorrecta devuelven el mismo HTTP 401', async () => {
  const known = await login('denial', data.passwords.bad)
  const unknown = await http()
    .post('/api/auth/login')
    .send({
      usuario: data.people.denial.usuario + 'x',
      password: data.passwords.correct,
      subdominio: data.companies[0].subdominio,
    })
  expect([known.status, unknown.status]).toEqual([401, 401])
  expect([known.body.message, unknown.body.message]).toEqual([MSJ_CREDENCIALES, MSJ_CREDENCIALES])
  expect(known.headers['set-cookie']).toBeUndefined()
  expect(unknown.headers['set-cookie']).toBeUndefined()
})

test('CP-092 · 401 × 4; 423 en quinto fallo y a 14:59.999; acceso a 15:00.000', async () => {
  const attempts = []
  for (let index = 0; index < 5; index += 1) {
    attempts.push((await login('lock', data.passwords.bad)).status)
  }
  expect(attempts).toEqual([401, 401, 401, 401, 423])
  const state = await prisma.intentoLogin.findFirstOrThrow({
    where: { usuario: data.people.lock.usuario },
    select: { intentosFallidos: true, bloqueadoHasta: true },
  })
  expect(state.intentosFallidos).toBe(5)
  expect(state.bloqueadoHasta.getTime() - baseTime).toBe(15 * MINUTE)
  now = baseTime + 15 * MINUTE - 1
  expect((await login('lock')).status).toBe(423)
  now += 1
  expect((await login('lock')).status).toBe(200)
  expect(await prisma.intentoLogin.count({ where: { usuario: data.people.lock.usuario } })).toBe(0)
}, 20_000)

test('CP-093 · actividad a los 4 minutos renueva el vencimiento persistido a 34 minutos', async () => {
  const signedIn = successful(await login('activity'))
  const initial = await session('activity')
  expect(initial.expiraEn.getTime() - baseTime).toBe(30 * MINUTE)
  now += 4 * MINUTE
  expect(
    (await http().get('/api/auth/me').set('Cookie', cookie(signedIn, 'apollo_access'))).status,
  ).toBe(200)
  const revised = await session('activity')
  expect(revised.ultimaActividad.getTime() - baseTime).toBe(4 * MINUTE)
  expect(revised.expiraEn.getTime() - baseTime).toBe(34 * MINUTE)
})

test('CP-094 · renovación a 29:59.999 y rechazo a 30:00.000 de inactividad', async () => {
  const signedIn = successful(await login('idle'))
  now += 30 * MINUTE - 1
  const renewed = successful(
    await http().post('/api/auth/refresh').set('Cookie', cookie(signedIn, 'apollo_refresh')),
  )
  expect((await session('idle')).expiraEn.getTime() - now).toBe(30 * MINUTE)
  now += 30 * MINUTE
  const expired = await http()
    .post('/api/auth/refresh')
    .set('Cookie', cookie(renewed, 'apollo_refresh'))
  expect(expired.status).toBe(401)
  expect((await login('idle')).status).toBe(200)
}, 20_000)

test('CP-095 · nueva contraseña persiste Argon2id a través del flujo APO-33', async () => {
  const signedIn = successful(await login('temporary'))
  expect(signedIn.body.user.debeCambiarPassword).toBe(true)
  const change = await http()
    .post('/api/auth/cambiar-password')
    .set('Cookie', cookie(signedIn, 'apollo_access'))
    .send({ passwordActual: data.passwords.correct, passwordNueva: data.passwords.next })
  expect(change.status).toBe(200)
  const stored = await prisma.usuario.findUniqueOrThrow({
    where: { id: data.people.temporary.id },
    select: { passwordHash: true, debeCambiarPassword: true },
  })
  expect(stored.passwordHash.startsWith('$argon2id$')).toBe(true)
  expect(stored.debeCambiarPassword).toBe(false)
  expect((await login('temporary')).status).toBe(401)
  expect((await login('temporary', data.passwords.next)).status).toBe(200)
}, 20_000)

test('CP-096 · bcrypt se conserva con clave incorrecta y migra a Argon2id al entrar', async () => {
  const stored = () =>
    prisma.usuario.findUniqueOrThrow({
      where: { id: data.people.legacy.id },
      select: { passwordHash: true },
    })
  const before = await stored()
  expect(before.passwordHash.startsWith('$2')).toBe(true)
  expect((await login('legacy', data.passwords.bad)).status).toBe(401)
  expect((await stored()).passwordHash === before.passwordHash).toBe(true)
  expect((await login('legacy')).status).toBe(200)
  expect((await stored()).passwordHash.startsWith('$argon2id$')).toBe(true)
}, 20_000)

test('CP-097 · campos obligatorios y nueva secuencia tras un acceso exitoso', async () => {
  for (const body of [
    {},
    { usuario: data.people.edge.usuario },
    { password: data.passwords.correct },
  ]) {
    const missing = await http().post('/api/auth/login').send(body)
    expect(missing.status).toBe(400)
    expect(missing.headers['set-cookie']).toBeUndefined()
  }
  for (let index = 0; index < 4; index += 1) {
    expect((await login('edge', data.passwords.bad)).status).toBe(401)
  }
  expect((await login('edge')).status).toBe(200)
  expect((await login('edge', data.passwords.bad)).status).toBe(401)
  const counter = await prisma.intentoLogin.findFirstOrThrow({
    where: { usuario: data.people.edge.usuario },
  })
  expect(counter.intentosFallidos).toBe(1)
}, 30_000)
