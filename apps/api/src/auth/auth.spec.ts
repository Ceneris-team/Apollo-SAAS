import { ForbiddenException, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import * as bcrypt from 'bcryptjs'
import { AuthService } from './auth.service'
import { plainToInstance } from 'class-transformer'
import { validateSync } from 'class-validator'
import { CambiarPasswordDto } from './cambiar-password.dto'
import { MSJ_CAMBIAR_PASSWORD, MSJ_CREDENCIALES, MSJ_EMPRESA_SUSPENDIDA, MSJ_PASSWORD_ACTUAL, MSJ_PASSWORD_IGUAL, MSJ_SESION } from './mensajes'
import { hashPassword, verifyPassword } from './password'
import { SesionGuard } from './sesion.guard'

const EMPRESA_ID = '51e842e7-778f-48fd-9386-c284fe719212'
const USUARIO_ID = '69af8e4b-ed35-4f44-8711-7723767a0e95'
let passwordHash: string

function crearDb() {
  let intento: any = null
  let sesion: any = null
  const cuenta: any = {
    id: USUARIO_ID,
    email: null,
    usuario: 'ana.demo',
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: EMPRESA_ID,
    activo: true,
    debeCambiarPassword: false,
    sesionesDesde: null,
    passwordHash: '',
    empresa: { id: EMPRESA_ID, estado: 'ACTIVA', subdominio: 'demo' },
  }
  const tx = {
    $executeRaw: jest.fn(async () => 1),
    intentoLogin: {
      findUnique: jest.fn(async () => intento),
      upsert: jest.fn(async ({ create, update }: any) => { intento = { ...intento, ...create, ...update }; return intento }),
      deleteMany: jest.fn(async () => { intento = null; return { count: 1 } }),
    },
    usuario: {
      findFirst: jest.fn(async ({ where }: any) => {
        if (where.empresaId === null) return null
        return where.empresa?.subdominio === cuenta.empresa.subdominio && where.usuario === cuenta.usuario ? cuenta : null
      }),
      update: jest.fn(async ({ data }: any) => { Object.assign(cuenta, data); return cuenta }),
      findUnique: jest.fn(async ({ where }: any) => where.id === cuenta.id ? cuenta : null),
    },
    sesion: {
      create: jest.fn(async ({ data }: any) => { sesion = { ...data, id: 'session-1', creadaEn: new Date(), revocadaEn: null, usuario: cuenta, empresa: cuenta.empresa }; return sesion }),
      findUnique: jest.fn(async () => sesion),
      update: jest.fn(async ({ data }: any) => { Object.assign(sesion, data); return sesion }),
      updateMany: jest.fn(async ({ data }: any) => { if (sesion) Object.assign(sesion, data); return { count: sesion ? 1 : 0 } }),
    },
  }
  return {
    cuenta,
    tx,
    get intento() { return intento },
    get sesion() { return sesion },
    db: {
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
      ...tx,
    },
  }
}

describe('HU-06 login y sesión', () => {
  let state: ReturnType<typeof crearDb>
  let auth: AuthService

  beforeAll(async () => { passwordHash = await hashPassword('Correcta-123') })
  beforeEach(() => {
    jest.useFakeTimers()
    state = crearDb()
    state.cuenta.passwordHash = passwordHash
    auth = new AuthService(state.db as any)
  })
  afterEach(() => jest.useRealTimers())

  it('acepta una clave antigua (bcrypt) y la vuelve a guardar con argon2id', async () => {
    state.cuenta.passwordHash = bcrypt.hashSync('Antigua-123', 4)
    await expect(auth.login({ usuario: 'ana.demo', password: 'Antigua-123', subdominio: 'demo' })).resolves.toHaveProperty('token')
    expect(state.cuenta.passwordHash).toMatch(/^\$argon2id\$/)
    // Con el hash nuevo la misma clave sigue entrando, y no se vuelve a reescribir.
    state.tx.usuario.update.mockClear()
    await expect(auth.login({ usuario: 'ana.demo', password: 'Antigua-123', subdominio: 'demo' })).resolves.toHaveProperty('token')
    expect(state.tx.usuario.update).not.toHaveBeenCalled()
  })

  it('una clave antigua incorrecta no entra ni se reescribe', async () => {
    const antiguo = bcrypt.hashSync('Antigua-123', 4)
    state.cuenta.passwordHash = antiguo
    await expect(auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' })).rejects.toThrow(MSJ_CREDENCIALES)
    expect(state.cuenta.passwordHash).toBe(antiguo)
  })

  it('acepta usuario y contraseña y crea una sesión para la empresa y rol', async () => {
    const result = await auth.login({ usuario: 'ANA.DEMO', password: 'Correcta-123', subdominio: 'demo' })
    expect(result.usuario).toMatchObject({ role: 'ADMINISTRADOR_EMPRESA', tenantId: EMPRESA_ID, companySubdomain: 'demo' })
    expect(state.sesion.tokenHash).not.toContain(result.token)
    expect((await auth.resolverSesion(result.token))?.usuario.id).toBe(USUARIO_ID)
  })

  it('responde con el mismo error genérico para una clave o usuario incorrectos', async () => {
    await expect(auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }))
      .rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES))
    await expect(auth.login({ usuario: 'no.existe', password: 'Correcta-123', subdominio: 'demo' }))
      .rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES))
  })

  it('bloquea al quinto fallo y rechaza durante quince minutos', async () => {
    for (let i = 0; i < 5; i += 1) {
      if (i < 4) {
        await expect(auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }))
          .rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES))
      } else {
        await expect(auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }))
          .rejects.toMatchObject({ status: 423 })
      }
    }
    await expect(auth.login({ usuario: 'ana.demo', password: 'Correcta-123', subdominio: 'demo' }))
      .rejects.toMatchObject({ status: 423 })
    jest.advanceTimersByTime(15 * 60 * 1000 + 1)
    await expect(auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }))
      .rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES))
    expect(state.intento.intentosFallidos).toBe(1)
  })

  it('extiende la sesión con actividad y vence tras treinta minutos inactiva', async () => {
    const result = await auth.login({ usuario: 'ana.demo', password: 'Correcta-123', subdominio: 'demo' })
    jest.advanceTimersByTime(29 * 60 * 1000)
    expect(await auth.resolverSesion(result.token)).not.toBeNull()
    jest.advanceTimersByTime(29 * 60 * 1000)
    expect(await auth.resolverSesion(result.token)).not.toBeNull()
    jest.advanceTimersByTime(30 * 60 * 1000 + 1)
    expect(await auth.resolverSesion(result.token)).toBeNull()
  })

  it('rechaza sesión de una empresa suspendida aunque la contraseña sea correcta', async () => {
    state.cuenta.empresa.estado = 'SUSPENDIDA'
    await expect(auth.login({ usuario: 'ana.demo', password: 'Correcta-123', subdominio: 'demo' }))
      .rejects.toThrow(MSJ_EMPRESA_SUSPENDIDA)
  })

  it('HU-11: invalida una sesión creada antes del restablecimiento de contraseña', async () => {
    const result = await auth.login({ usuario: 'ana.demo', password: 'Correcta-123', subdominio: 'demo' })
    state.cuenta.sesionesDesde = new Date(Date.now() + 1_000)
    expect(await auth.resolverSesion(result.token)).toBeNull()
  })

  it('HU-11: bloquea el acceso de un usuario desactivado', async () => {
    const result = await auth.login({ usuario: 'ana.demo', password: 'Correcta-123', subdominio: 'demo' })
    state.cuenta.activo = false
    await expect(auth.resolverSesion(result.token)).rejects.toThrow('Tu usuario está desactivado')
  })
})

describe('SesionGuard', () => {
  function guard(session: any, roles?: string[], permiteClaveTemporal = false) {
    const reflector = new Reflector()
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key) => key === 'roles' ? roles : key === 'permiteClaveTemporal' ? permiteClaveTemporal : false)
    return new SesionGuard(reflector, { resolverSesion: jest.fn().mockResolvedValue(session) } as any)
  }
  function contexto(cookie?: string) {
    const request: any = { headers: { cookie } }
    const response: any = { setHeader: jest.fn() }
    return {
      request,
      response,
      ctx: { getHandler: () => undefined, getClass: () => undefined, switchToHttp: () => ({ getRequest: () => request, getResponse: () => response }) } as any,
    }
  }

  it('rechaza requests sin cookie de sesión', async () => {
    const { ctx } = contexto()
    await expect(guard(null).canActivate(ctx)).rejects.toThrow(new UnauthorizedException(MSJ_SESION))
  })

  it('expone el usuario y aplica el rol de la sesión', async () => {
    const { ctx, request, response } = contexto('apollo_session=opaque-token')
    const session = { usuario: { id: USUARIO_ID, email: null, username: 'ana.demo', role: 'ADMINISTRADOR_EMPRESA', tenantId: EMPRESA_ID, companySubdomain: 'demo', debeCambiarPassword: false } }
    await expect(guard(session, ['ADMINISTRADOR_EMPRESA']).canActivate(ctx)).resolves.toBe(true)
    expect(request.usuario.usuario).toBe('ana.demo')
    expect(response.setHeader).toHaveBeenCalledWith('Set-Cookie', expect.stringContaining('Max-Age=1800'))
  })
it('HU-07: con contraseña temporal bloquea las rutas que no lo permiten', async () => {
    const session = { usuario: { id: USUARIO_ID, email: null, username: 'ana.demo', role: 'TRABAJADOR', tenantId: EMPRESA_ID, companySubdomain: 'demo', debeCambiarPassword: true } }
    await expect(guard(session).canActivate(contexto('apollo_session=t').ctx)).rejects.toThrow(MSJ_CAMBIAR_PASSWORD)
    await expect(guard(session, undefined, true).canActivate(contexto('apollo_session=t').ctx)).resolves.toBe(true)
  })
})

describe('HU-07 cambiar la contraseña temporal', () => {
  let state: ReturnType<typeof crearDb>
  let auth: AuthService
  beforeAll(async () => { passwordHash = await hashPassword('Temporal-123') })
  beforeEach(() => {
    state = crearDb()
    state.cuenta.passwordHash = passwordHash
    state.cuenta.debeCambiarPassword = true
    auth = new AuthService(state.db as any)
  })

  it('CA2: guarda la nueva, quita la obligación y cierra las demás sesiones', async () => {
    const r = await auth.cambiarPassword(USUARIO_ID, 'token-actual', { passwordActual: 'Temporal-123', passwordNueva: 'MiClave2026' })
    expect(r.debeCambiarPassword).toBe(false)
    expect(await verifyPassword('MiClave2026', state.cuenta.passwordHash)).toBe(true)
    expect(await verifyPassword('Temporal-123', state.cuenta.passwordHash)).toBe(false)
    const { where } = state.tx.sesion.updateMany.mock.calls[0][0] as any
    expect(where.usuarioId).toBe(USUARIO_ID)
    expect(where.NOT.tokenHash).toMatch(/^[0-9a-f]{64}$/)
  })

  it('rechaza con 400 si la contraseña actual no es correcta', async () => {
    await expect(auth.cambiarPassword(USUARIO_ID, 't', { passwordActual: 'otra', passwordNueva: 'MiClave2026' }))
      .rejects.toThrow(MSJ_PASSWORD_ACTUAL)
    expect(state.cuenta.debeCambiarPassword).toBe(true)
  })

  it('detalle 1: la nueva no puede ser igual a la temporal', async () => {
    await expect(auth.cambiarPassword(USUARIO_ID, 't', { passwordActual: 'Temporal-123', passwordNueva: 'Temporal-123' }))
      .rejects.toThrow(MSJ_PASSWORD_IGUAL)
  })

  it('APO-36: exige al menos 8 caracteres con letras y números', () => {
    const errores = (passwordNueva: string) =>
      validateSync(plainToInstance(CambiarPasswordDto, { passwordActual: 'x', passwordNueva })).length
    expect(errores('Abc12')).toBeGreaterThan(0)
    expect(errores('soloLetras')).toBeGreaterThan(0)
    expect(errores('12345678')).toBeGreaterThan(0)
    expect(errores('Contraseña1')).toBe(0)
    expect(errores('MiClave2026')).toBe(0)
  })
})
