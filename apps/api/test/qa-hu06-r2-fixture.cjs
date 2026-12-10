const { ValidationPipe } = require('@nestjs/common')
const { NestFactory } = require('@nestjs/core')
const { createHash, randomBytes } = require('node:crypto')
const { hashSync } = require('bcryptjs')
const { AppModule } = require('../dist/app.module')
const { hashPassword } = require('../dist/auth/password')

function password() {
  return 'QaA1-' + randomBytes(18).toString('hex')
}

async function makeApp() {
  if (process.env.DATABASE_URL !== process.env.QA_HU06_BASE_AISLADA) {
    throw new Error(
      'La prueba requiere la base aislada de HU-06 (QA_HU06_BASE_AISLADA debe coincidir con DATABASE_URL)',
    )
  }
  const app = await NestFactory.create(AppModule, { logger: false })
  app.setGlobalPrefix('api')
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  )
  await app.init()
  return app
}

async function fixtures(prisma, namespace, options = {}) {
  const key = namespace + randomBytes(3).toString('hex')
  const companies = await Promise.all(
    ['a', 'b'].map(async (letter) => {
      const digest = createHash('sha256')
        .update(key + letter)
        .digest('hex')
        .slice(0, 9)
      return await prisma.empresa.create({
        data: {
          razonSocial: `Empresa QA APO-28 ${letter.toUpperCase()}`,
          ruc: ('00000000000' + BigInt('0x' + digest)).slice(-11),
          subdominio: key + letter,
        },
      })
    }),
  )
  const basePassword = options.basePassword ?? password()
  const passwords = {
    correct: basePassword,
    bad: password(),
    next: options.nextPassword ?? password(),
  }
  const [modern, legacy] = await Promise.all([
    hashPassword(basePassword),
    Promise.resolve(hashSync(basePassword, 4)),
  ])
  const kinds = {
    superadmin: ['SUPERADMIN', null],
    admin: ['ADMINISTRADOR_EMPRESA', companies[0].id],
    supervisor: ['SUPERVISOR', companies[0].id],
    worker: ['TRABAJADOR', companies[1].id],
    worker2: ['TRABAJADOR', companies[0].id],
    denial: ['TRABAJADOR', companies[0].id],
    lock: ['TRABAJADOR', companies[0].id],
    activity: ['TRABAJADOR', companies[0].id],
    idle: ['TRABAJADOR', companies[0].id],
    legacy: ['TRABAJADOR', companies[0].id],
    temporary: ['TRABAJADOR', companies[0].id],
    edge: ['TRABAJADOR', companies[0].id],
  }
  const people = Object.fromEntries(
    await Promise.all(
      Object.entries(kinds).map(async ([label, [rol, empresaId]]) => {
        const account = await prisma.usuario.create({
          data: {
            empresaId,
            usuario: `${key}.${label}`,
            nombres: 'Cuenta QA',
            apellidos: label,
            passwordHash: label === 'legacy' ? legacy : modern,
            email: null,
            rol,
            debeCambiarPassword: label === 'temporary',
          },
          select: { id: true, usuario: true, rol: true, empresaId: true },
        })
        return [label, account]
      }),
    ),
  )
  return { companies, people, passwords }
}

module.exports = { makeApp, fixtures }
