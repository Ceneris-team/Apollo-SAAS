import { ExecutionContext, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import {
  MSJ_CREDENCIALES,
  MSJ_EMPRESA_SUSPENDIDA,
  MSJ_SESION,
} from './mensajes';
import { hashPassword } from './password';
import { SesionGuard } from './sesion.guard';

const EMPRESA_ID = '51e842e7-778f-48fd-9386-c284fe719212';
const USUARIO_ID = '69af8e4b-ed35-4f44-8711-7723767a0e95';
let passwordHash: string;

interface CuentaFake {
  id: string;
  email: string | null;
  usuario: string;
  rol: string;
  empresaId: string | null;
  activo: boolean;
  debeCambiarPassword: boolean;
  sesionesDesde: Date | null;
  passwordHash: string;
  empresa: {
    id: string;
    estado: string;
    subdominio: string;
    razonSocial: string;
    logoUrl: string | null;
    colorPrimario: string | null;
    colorAcento: string | null;
  };
}
type IntentoFake = { intentosFallidos?: number } & Record<string, unknown>;
type SesionFake = { tokenHash?: string } & Record<string, unknown>;
interface FiltroUsuario {
  where: {
    empresaId?: string | null;
    usuario?: string;
    empresa?: { subdominio?: string };
  };
}
interface ConData {
  data: Record<string, unknown>;
}

/** Mock que responde con una promesa, como los métodos de Prisma. */
function mockAsync<A extends unknown[], R>(impl: (...args: A) => R) {
  return jest.fn((...args: A) => Promise.resolve(impl(...args)));
}

function crearDb() {
  let intento: IntentoFake | null = null;
  let sesion: SesionFake | null = null;
  const cuenta: CuentaFake = {
    id: USUARIO_ID,
    email: null,
    usuario: 'ana.demo',
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: EMPRESA_ID,
    activo: true,
    debeCambiarPassword: false,
    sesionesDesde: null,
    passwordHash: '',
    empresa: {
      id: EMPRESA_ID,
      estado: 'ACTIVA',
      subdominio: 'demo',
      razonSocial: 'Demo S.A.C.',
      logoUrl: null,
      colorPrimario: '#7a1f5c',
      colorAcento: null,
    },
  };
  const tx = {
    $executeRaw: mockAsync(() => 1),
    intentoLogin: {
      findUnique: mockAsync(() => intento),
      upsert: mockAsync(
        ({ create, update }: { create: object; update: object }) => {
          intento = { ...intento, ...create, ...update };
          return intento;
        },
      ),
      deleteMany: mockAsync(() => {
        intento = null;
        return { count: 1 };
      }),
    },
    usuario: {
      findFirst: mockAsync(({ where }: FiltroUsuario) => {
        if (where.empresaId === null) return null;
        return where.empresa?.subdominio === cuenta.empresa.subdominio &&
          where.usuario === cuenta.usuario
          ? cuenta
          : null;
      }),
      update: mockAsync(({ data }: ConData) => {
        Object.assign(cuenta, data);
        return cuenta;
      }),
    },
    sesion: {
      create: mockAsync(({ data }: ConData) => {
        sesion = {
          ...data,
          id: 'session-1',
          creadaEn: new Date(),
          revocadaEn: null,
          usuario: cuenta,
          empresa: cuenta.empresa,
        };
        return sesion;
      }),
      findUnique: mockAsync(() => sesion),
      update: mockAsync(({ data }: ConData) => {
        if (sesion) Object.assign(sesion, data);
        return sesion;
      }),
      updateMany: mockAsync(({ data }: ConData) => {
        if (sesion) Object.assign(sesion, data);
        return { count: sesion ? 1 : 0 };
      }),
    },
  };
  return {
    cuenta,
    tx,
    get intento() {
      return intento;
    },
    get sesion() {
      return sesion;
    },
    db: {
      $transaction: mockAsync((callback: (transaction: typeof tx) => unknown) =>
        callback(tx),
      ),
      ...tx,
    },
  };
}

describe('HU-06 login y sesión', () => {
  let state: ReturnType<typeof crearDb>;
  let auth: AuthService;

  beforeAll(async () => {
    passwordHash = await hashPassword('Correcta-123');
  });
  beforeEach(() => {
    jest.useFakeTimers();
    state = crearDb();
    state.cuenta.passwordHash = passwordHash;
    auth = new AuthService(state.db as unknown as PrismaService);
  });
  afterEach(() => jest.useRealTimers());

  it('acepta una clave antigua (bcrypt) y la vuelve a guardar con argon2id', async () => {
    state.cuenta.passwordHash = bcrypt.hashSync('Antigua-123', 4);
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Antigua-123',
        subdominio: 'demo',
      }),
    ).resolves.toHaveProperty('token');
    expect(state.cuenta.passwordHash).toMatch(/^\$argon2id\$/);
    // Con el hash nuevo la misma clave sigue entrando, y no se vuelve a reescribir.
    state.tx.usuario.update.mockClear();
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Antigua-123',
        subdominio: 'demo',
      }),
    ).resolves.toHaveProperty('token');
    expect(state.tx.usuario.update).not.toHaveBeenCalled();
  });

  it('una clave antigua incorrecta no entra ni se reescribe', async () => {
    const antiguo = bcrypt.hashSync('Antigua-123', 4);
    state.cuenta.passwordHash = antiguo;
    await expect(
      auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }),
    ).rejects.toThrow(MSJ_CREDENCIALES);
    expect(state.cuenta.passwordHash).toBe(antiguo);
  });

  it('acepta usuario y contraseña y crea una sesión para la empresa y rol', async () => {
    const result = await auth.login({
      usuario: 'ANA.DEMO',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    expect(result.usuario).toMatchObject({
      role: 'ADMINISTRADOR_EMPRESA',
      tenantId: EMPRESA_ID,
      companySubdomain: 'demo',
    });
    expect(state.sesion?.tokenHash).not.toContain(result.token);
    expect((await auth.resolverSesion(result.token))?.usuario.id).toBe(
      USUARIO_ID,
    );
  });

  it('HT-08: la sesión incluye la marca de la empresa (cabecera y tema)', async () => {
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    const marca = {
      razonSocial: 'Demo S.A.C.',
      logoUrl: null,
      colorPrimario: '#7a1f5c',
      colorAcento: null,
    };
    expect(result.usuario.empresa).toEqual(marca);
    expect((await auth.resolverSesion(result.token))?.usuario.empresa).toEqual(
      marca,
    );
  });

  it('responde con el mismo error genérico para una clave o usuario incorrectos', async () => {
    await expect(
      auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }),
    ).rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES));
    await expect(
      auth.login({
        usuario: 'no.existe',
        password: 'Correcta-123',
        subdominio: 'demo',
      }),
    ).rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES));
  });

  it('bloquea al quinto fallo y rechaza durante quince minutos', async () => {
    for (let i = 0; i < 5; i += 1) {
      if (i < 4) {
        await expect(
          auth.login({
            usuario: 'ana.demo',
            password: 'mala',
            subdominio: 'demo',
          }),
        ).rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES));
      } else {
        await expect(
          auth.login({
            usuario: 'ana.demo',
            password: 'mala',
            subdominio: 'demo',
          }),
        ).rejects.toMatchObject({ status: 423 });
      }
    }
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Correcta-123',
        subdominio: 'demo',
      }),
    ).rejects.toMatchObject({ status: 423 });
    jest.advanceTimersByTime(15 * 60 * 1000 + 1);
    await expect(
      auth.login({ usuario: 'ana.demo', password: 'mala', subdominio: 'demo' }),
    ).rejects.toThrow(new UnauthorizedException(MSJ_CREDENCIALES));
    expect(state.intento?.intentosFallidos).toBe(1);
  });

  it('extiende la sesión con actividad y vence tras treinta minutos inactiva', async () => {
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    jest.advanceTimersByTime(29 * 60 * 1000);
    expect(await auth.resolverSesion(result.token)).not.toBeNull();
    jest.advanceTimersByTime(29 * 60 * 1000);
    expect(await auth.resolverSesion(result.token)).not.toBeNull();
    jest.advanceTimersByTime(30 * 60 * 1000 + 1);
    expect(await auth.resolverSesion(result.token)).toBeNull();
  });

  it('rechaza sesión de una empresa suspendida aunque la contraseña sea correcta', async () => {
    state.cuenta.empresa.estado = 'SUSPENDIDA';
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Correcta-123',
        subdominio: 'demo',
      }),
    ).rejects.toThrow(MSJ_EMPRESA_SUSPENDIDA);
  });

  it('HU-11: invalida una sesión creada antes del restablecimiento de contraseña', async () => {
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    state.cuenta.sesionesDesde = new Date(Date.now() + 1_000);
    expect(await auth.resolverSesion(result.token)).toBeNull();
  });

  it('HU-11: bloquea el acceso de un usuario desactivado', async () => {
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    state.cuenta.activo = false;
    await expect(auth.resolverSesion(result.token)).rejects.toThrow(
      'Tu usuario está desactivado',
    );
  });
});

describe('SesionGuard', () => {
  function guard(session: unknown, roles?: string[]) {
    const reflector = new Reflector();
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) => (key === 'roles' ? roles : false));
    return new SesionGuard(reflector, {
      resolverSesion: jest.fn().mockResolvedValue(session),
    } as unknown as AuthService);
  }
  function contexto(cookie?: string) {
    const request: {
      headers: { cookie?: string };
      usuario?: { usuario: string };
    } = { headers: { cookie } };
    const response = { setHeader: jest.fn() };
    return {
      request,
      response,
      ctx: {
        getHandler: () => undefined,
        getClass: () => undefined,
        switchToHttp: () => ({
          getRequest: () => request,
          getResponse: () => response,
        }),
      } as unknown as ExecutionContext,
    };
  }

  it('rechaza requests sin cookie de sesión', async () => {
    const { ctx } = contexto();
    await expect(guard(null).canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException(MSJ_SESION),
    );
  });

  it('expone el usuario y aplica el rol de la sesión', async () => {
    const { ctx, request, response } = contexto('apollo_session=opaque-token');
    const session = {
      usuario: {
        id: USUARIO_ID,
        email: null,
        username: 'ana.demo',
        role: 'ADMINISTRADOR_EMPRESA',
        tenantId: EMPRESA_ID,
        companySubdomain: 'demo',
        debeCambiarPassword: false,
      },
    };
    await expect(
      guard(session, ['ADMINISTRADOR_EMPRESA']).canActivate(ctx),
    ).resolves.toBe(true);
    expect(request.usuario?.usuario).toBe('ana.demo');
    expect(response.setHeader).toHaveBeenCalledWith(
      'Set-Cookie',
      expect.stringContaining('Max-Age=1800'),
    );
  });
});
