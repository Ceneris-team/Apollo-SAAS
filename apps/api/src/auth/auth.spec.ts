import { ForbiddenException, UnauthorizedException, ValidationPipe } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import * as bcrypt from 'bcryptjs';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { AuthService } from './auth.service';
import { EmpresasService } from '../empresas/empresas.service';
import type { PrismaService } from '../prisma/prisma.service';
import { CambiarClavePerfilDto, CambiarPasswordDto } from './cambiar-password.dto';
import { JWT_ACCESS_AUDIENCE, JWT_ACCESS_ISSUER, JWT_TEST_SECRET } from './jwt.constants';
import {
  MSJ_CAMBIAR_PASSWORD,
  MSJ_CREDENCIALES,
  MSJ_EMPRESA_SUSPENDIDA,
  MSJ_PASSWORD_ACTUAL,
  MSJ_PASSWORD_IGUAL,
  MSJ_PASSWORD_NO_PENDIENTE,
  MSJ_REFRESH_REUTILIZADO,
  MSJ_SESION,
} from './mensajes';
import { hashPassword, verifyPassword } from './password';
import { ActualizarPerfilDto } from './perfil.dto';
import { SesionGuard } from './sesion.guard';

const EMPRESA_ID = '51e842e7-778f-48fd-9386-c284fe719212';
const USUARIO_ID = '69af8e4b-ed35-4f44-8711-7723767a0e95';
let passwordHash: string;

function crearDb() {
  let intento: any = null;
  const sesiones: any[] = [];
  const cuenta: any = {
    id: USUARIO_ID,
    email: null,
    usuario: 'ana.demo',
    rol: 'ADMINISTRADOR_EMPRESA',
    empresaId: EMPRESA_ID,
    sedeId: 'site-1',
    areaId: 'area-1',
    puestoId: 'position-1',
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
    $executeRaw: jest.fn(async () => 1),
    empresa: {
      findUnique: jest.fn(async ({ where }: any) => {
        if (where.id === EMPRESA_ID) return { ...cuenta.empresa, usuarios: [cuenta] };
        return where.subdominio === cuenta.empresa.subdominio ? { id: EMPRESA_ID } : null;
      }),
    },
    intentoLogin: {
      findUnique: jest.fn(async () => intento),
      upsert: jest.fn(async ({ create, update }: any) => {
        intento = { ...intento, ...create, ...update };
        return intento;
      }),
      deleteMany: jest.fn(async () => {
        intento = null;
        return { count: 1 };
      }),
    },
    usuario: {
      findFirst: jest.fn(async ({ where }: any) => {
        if (where.empresaId === null) return null;
        return where.empresa?.subdominio === cuenta.empresa.subdominio &&
          where.usuario === cuenta.usuario
          ? cuenta
          : null;
      }),
      update: jest.fn(async ({ data }: any) => {
        Object.assign(cuenta, data);
        return cuenta;
      }),
      findUnique: jest.fn(async ({ where }: any) => (where.id === cuenta.id ? cuenta : null)),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (
          where.id !== cuenta.id ||
          (where.empresaId !== undefined && where.empresaId !== cuenta.empresaId) ||
          (where.rol !== undefined && where.rol !== cuenta.rol) ||
          (where.passwordHash !== undefined && where.passwordHash !== cuenta.passwordHash) ||
          (where.debeCambiarPassword !== undefined &&
            where.debeCambiarPassword !== cuenta.debeCambiarPassword) ||
          where.activo !== cuenta.activo
        )
          return { count: 0 };
        Object.assign(cuenta, data);
        return { count: 1 };
      }),
      findUniqueOrThrow: jest.fn(async () => cuenta),
    },
    sesion: {
      create: jest.fn(async ({ data }: any) => {
        const sesion = {
          ...data,
          id: data.id ?? `session-${sesiones.length + 1}`,
          creadaEn: new Date(),
          revocadaEn: null,
          reemplazadaPorId: null,
          usuario: cuenta,
          empresa: cuenta.empresa,
        };
        sesiones.push(sesion);
        return sesion;
      }),
      findUnique: jest.fn(
        async ({ where }: any) =>
          sesiones.find((item) => item.tokenHash === where.tokenHash) ?? null,
      ),
      findFirst: jest.fn(
        async ({ where }: any) =>
          sesiones.find(
            (item) =>
              item.familiaId === where.familiaId &&
              item.reemplazadaPorId === null &&
              item.revocadaEn === null &&
              item.expiraEn > where.expiraEn.gt,
          ) ?? null,
      ),
      update: jest.fn(async ({ where, data }: any) => {
        const sesion = sesiones.find((item) => item.id === where.id);
        if (sesion) Object.assign(sesion, data);
        return sesion;
      }),
      updateMany: jest.fn(async ({ where, data }: any) => {
        const coincidentes = sesiones.filter((item) => {
          if (where.familiaId && item.familiaId !== where.familiaId) return false;
          if (where.usuarioId && item.usuarioId !== where.usuarioId) return false;
          if (where.revocadaEn === null && item.revocadaEn !== null) return false;
          if (where.NOT?.familiaId && item.familiaId === where.NOT.familiaId) return false;
          return true;
        });
        coincidentes.forEach((item) => Object.assign(item, data));
        return { count: coincidentes.length };
      }),
    },
  };
  const jwt = new JwtService({
    secret: JWT_TEST_SECRET,
    signOptions: {
      algorithm: 'HS256',
      audience: JWT_ACCESS_AUDIENCE,
      expiresIn: 300,
      issuer: JWT_ACCESS_ISSUER,
    },
    verifyOptions: {
      algorithms: ['HS256'],
      audience: JWT_ACCESS_AUDIENCE,
      issuer: JWT_ACCESS_ISSUER,
    },
  });
  return {
    cuenta,
    tx,
    get intento() {
      return intento;
    },
    get sesion() {
      return sesiones[0];
    },
    sesiones,
    jwt,
    db: {
      $transaction: jest.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx)),
      withTenantContext: jest.fn(
        async (_empresaId: string | null, _plataforma: boolean, action: () => unknown) => action(),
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
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    state = crearDb();
    state.cuenta.passwordHash = passwordHash;
    auth = new AuthService(state.db as any, state.jwt);
  });
  afterEach(() => jest.useRealTimers());

  it('permite usar de inmediato la temporal del superadmin tras bloquear al administrador', async () => {
    const acceso = { usuario: 'ana.demo', subdominio: 'demo' };
    const anterior = await auth.login({ ...acceso, password: 'Correcta-123' });
    for (let intento = 0; intento < 4; intento++) {
      await expect(auth.login({ ...acceso, password: 'erronea' })).rejects.toThrow(
        MSJ_CREDENCIALES,
      );
    }
    await expect(auth.login({ ...acceso, password: 'erronea' })).rejects.toMatchObject({
      status: 423,
    });

    const empresas = new EmpresasService(state.db as unknown as PrismaService);
    const { passwordTemporal } = await empresas.restablecerPasswordAdministrador(EMPRESA_ID);
    expect(state.intento).toBeNull();
    await expect(auth.resolverSesion(anterior.accessToken)).resolves.toBeNull();
    await expect(auth.login({ ...acceso, password: 'Correcta-123' })).rejects.toThrow(
      MSJ_CREDENCIALES,
    );

    const nuevaSesion = await auth.login({ ...acceso, password: passwordTemporal });
    expect(nuevaSesion.usuario).toMatchObject({
      role: 'ADMINISTRADOR_EMPRESA',
      debeCambiarPassword: true,
    });
    await expect(auth.resolverSesion(nuevaSesion.accessToken)).resolves.toMatchObject({
      usuario: { tenantId: EMPRESA_ID, debeCambiarPassword: true },
    });
    const passwordNueva = 'MiClave2026!';
    await expect(
      auth.cambiarPassword(USUARIO_ID, nuevaSesion.accessToken, {
        passwordActual: passwordTemporal,
        passwordNueva,
      }),
    ).resolves.toMatchObject({ debeCambiarPassword: false });
    await expect(auth.login({ ...acceso, password: passwordNueva })).resolves.toMatchObject({
      usuario: { debeCambiarPassword: false },
    });
  });

  it('acepta una clave antigua (bcrypt) y la vuelve a guardar con argon2id', async () => {
    state.cuenta.passwordHash = bcrypt.hashSync('Antigua-123', 4);
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Antigua-123',
        subdominio: 'demo',
      }),
    ).resolves.toHaveProperty('accessToken');
    expect(state.cuenta.passwordHash).toMatch(/^\$argon2id\$/);
    // Con el hash nuevo la misma clave sigue entrando, y no se vuelve a reescribir.
    state.tx.usuario.update.mockClear();
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Antigua-123',
        subdominio: 'demo',
      }),
    ).resolves.toHaveProperty('refreshToken');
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
      debeCambiarPassword: false,
    });
    expect(state.sesion.tokenHash).not.toContain(result.refreshToken);
    expect(state.sesion.tokenHash).not.toContain(result.accessToken);
    expect(state.sesion.familiaId).toBeTruthy();
    const claims = await state.jwt.verifyAsync(result.accessToken);
    expect(claims).toMatchObject({
      sub: USUARIO_ID,
      sid: state.sesion.familiaId,
      tenantId: EMPRESA_ID,
      role: 'ADMINISTRADOR_EMPRESA',
      siteId: 'site-1',
      positionId: 'position-1',
      tokenUse: 'access',
    });
    expect(claims.exp! - claims.iat!).toBe(300);
    expect((await auth.resolverSesion(result.accessToken))?.usuario.id).toBe(USUARIO_ID);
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
    expect((await auth.resolverSesion(result.accessToken))?.usuario.empresa).toEqual(marca);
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
    expect(state.intento.intentosFallidos).toBe(1);
  });

  it('extiende la sesión con actividad y vence tras treinta minutos inactiva', async () => {
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    jest.advanceTimersByTime(4 * 60 * 1000);
    expect(await auth.resolverSesion(result.accessToken)).not.toBeNull();
    jest.advanceTimersByTime(4 * 60 * 1000);
    const renovada = await auth.refrescar(result.refreshToken);
    jest.advanceTimersByTime(29 * 60 * 1000);
    const renovadaSiguiente = await auth.refrescar(renovada.refreshToken);
    expect(renovadaSiguiente.usuario.id).toBe(USUARIO_ID);
    jest.advanceTimersByTime(30 * 60 * 1000 + 1);
    await expect(auth.refrescar(renovadaSiguiente.refreshToken)).rejects.toThrow(MSJ_SESION);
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
    expect(await auth.resolverSesion(result.accessToken)).toBeNull();
  });

  it('HU-11: bloquea el acceso de un usuario desactivado', async () => {
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    state.cuenta.activo = false;
    await expect(auth.resolverSesion(result.accessToken)).rejects.toThrow(
      'Tu usuario está desactivado',
    );
    await expect(
      auth.login({
        usuario: 'ana.demo',
        password: 'Correcta-123',
        subdominio: 'demo',
      }),
    ).rejects.toThrow('Tu usuario está desactivado');
  });

  it('rota el refresh token y revoca toda la familia si se reutiliza el anterior', async () => {
    const inicial = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    const rotada = await auth.refrescar(inicial.refreshToken);

    expect(rotada.refreshToken).not.toBe(inicial.refreshToken);
    expect(state.sesiones).toHaveLength(2);
    expect(state.sesiones[0].reemplazadaPorId).toBe(state.sesiones[1].id);
    await expect(auth.refrescar(inicial.refreshToken)).rejects.toThrow(MSJ_REFRESH_REUTILIZADO);
    expect(state.sesiones.every((sesion) => sesion.revocadaEn instanceof Date)).toBe(true);
    expect(await auth.resolverSesion(rotada.accessToken)).toBeNull();
  });

  it('incluye la obligación de cambiar la contraseña en el usuario autenticado', async () => {
    state.cuenta.debeCambiarPassword = true;
    const result = await auth.login({
      usuario: 'ana.demo',
      password: 'Correcta-123',
      subdominio: 'demo',
    });
    expect(result.usuario.debeCambiarPassword).toBe(true);
  });
});

describe('HU-07 cambiar la contraseña temporal', () => {
  let state: ReturnType<typeof crearDb>;
  let auth: AuthService;

  beforeAll(async () => {
    passwordHash = await hashPassword('Temporal-123');
  });
  beforeEach(() => {
    state = crearDb();
    state.cuenta.passwordHash = passwordHash;
    state.cuenta.debeCambiarPassword = true;
    auth = new AuthService(state.db as any, state.jwt);
  });

  it('actualiza el hash, quita la obligación y conserva la sesión actual', async () => {
    const sesion = await auth.login({
      usuario: 'ana.demo',
      password: 'Temporal-123',
      subdominio: 'demo',
    });
    const result = await auth.cambiarPassword(USUARIO_ID, sesion.accessToken, {
      passwordActual: 'Temporal-123',
      passwordNueva: 'MiClave2026!',
    });

    expect(result.debeCambiarPassword).toBe(false);
    expect(await verifyPassword('MiClave2026!', state.cuenta.passwordHash)).toBe(true);
    expect(await verifyPassword('Temporal-123', state.cuenta.passwordHash)).toBe(false);
    expect(state.tx.sesion.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          usuarioId: USUARIO_ID,
          NOT: { familiaId: state.sesion.familiaId },
        }),
      }),
    );
    expect(await auth.resolverSesion(sesion.accessToken)).not.toBeNull();
  });

  it('rechaza una contraseña temporal incorrecta', async () => {
    const sesion = await auth.login({
      usuario: 'ana.demo',
      password: 'Temporal-123',
      subdominio: 'demo',
    });
    await expect(
      auth.cambiarPassword(USUARIO_ID, sesion.accessToken, {
        passwordActual: 'Incorrecta-123',
        passwordNueva: 'MiClave2026!',
      }),
    ).rejects.toThrow(MSJ_PASSWORD_ACTUAL);
    expect(state.cuenta.debeCambiarPassword).toBe(true);
  });

  it('rechaza reutilizar la contraseña temporal', async () => {
    const sesion = await auth.login({
      usuario: 'ana.demo',
      password: 'Temporal-123',
      subdominio: 'demo',
    });
    await expect(
      auth.cambiarPassword(USUARIO_ID, sesion.accessToken, {
        passwordActual: 'Temporal-123',
        passwordNueva: 'Temporal-123',
      }),
    ).rejects.toThrow(MSJ_PASSWORD_IGUAL);
    expect(state.cuenta.debeCambiarPassword).toBe(true);
  });

  it('rechaza cambios cuando no hay una contraseña temporal pendiente', async () => {
    state.cuenta.debeCambiarPassword = false;
    const sesion = await auth.login({
      usuario: 'ana.demo',
      password: 'Temporal-123',
      subdominio: 'demo',
    });
    await expect(
      auth.cambiarPassword(USUARIO_ID, sesion.accessToken, {
        passwordActual: 'Temporal-123',
        passwordNueva: 'MiClave2026!',
      }),
    ).rejects.toThrow(MSJ_PASSWORD_NO_PENDIENTE);
  });

  it('aplica el criterio HU-07 al cambio temporal y conserva la política general en el perfil', () => {
    const errores = (
      dto: typeof CambiarPasswordDto | typeof CambiarClavePerfilDto,
      passwordNueva: string,
    ) =>
      validateSync(
        plainToInstance(dto, {
          passwordActual: 'anterior',
          passwordNueva,
          passwordConfirmacion: passwordNueva,
        }),
      ).map(({ property }) => property);

    expect(errores(CambiarPasswordDto, 'Abcd1234')).toEqual([]);
    for (const invalida of ['Abc1234', 'abcdefgh', '12345678', `Aa1!${'a'.repeat(125)}`]) {
      expect(errores(CambiarPasswordDto, invalida)).toContain('passwordNueva');
    }

    expect(errores(CambiarClavePerfilDto, 'Abcd1234')).toContain('passwordNueva');
    for (const invalida of [
      'Abcdefg1!',
      'sinmayuscula1!',
      'SINMINUSCULA1!',
      'SinNumero!',
      'SinSimbolo1',
      'SinSimbolo1 ',
      `Aa1!${'a'.repeat(125)}`,
    ]) {
      expect(errores(CambiarClavePerfilDto, invalida)).toContain('passwordNueva');
    }
    expect(errores(CambiarClavePerfilDto, 'Äbcdefgh1!')).toEqual([]);
    expect(errores(CambiarClavePerfilDto, `Aa1!${'😀'.repeat(124)}`)).toEqual([]);
  });
});

describe('Perfil de la cuenta', () => {
  const pipe = new ValidationPipe({
    transform: true,
    whitelist: true,
    forbidNonWhitelisted: true,
  });

  it('acepta un PATCH parcial con valores nulos solo donde el esquema los admite', async () => {
    const metadata = { type: 'body' as const, metatype: ActualizarPerfilDto };
    await expect(
      pipe.transform({ nombres: ' Ana ', telefono: null }, metadata),
    ).resolves.toMatchObject({ nombres: 'Ana', telefono: null });
    await expect(pipe.transform({ apellidos: '  ' }, metadata)).rejects.toMatchObject({
      status: 400,
    });
    await expect(pipe.transform({ nombres: null }, metadata)).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      pipe.transform({ rol: 'SUPERADMIN', passwordHash: 'valor' }, metadata),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('exige que la confirmación coincida antes del cambio de contraseña del perfil', async () => {
    const metadata = { type: 'body' as const, metatype: CambiarClavePerfilDto };
    const datos = { passwordActual: 'anterior', passwordNueva: 'MiClave2026!' };
    await expect(pipe.transform(datos, metadata)).rejects.toMatchObject({
      status: 400,
    });
    await expect(
      pipe.transform({ ...datos, passwordConfirmacion: 'OtraClave2026!' }, metadata),
    ).rejects.toMatchObject({ status: 400 });
    await expect(
      pipe.transform({ ...datos, passwordConfirmacion: datos.passwordNueva }, metadata),
    ).resolves.toMatchObject(datos);
  });

  it('rechaza un cambio desde una sesión revocada y conserva la sesión legítima al guardar', async () => {
    const state = crearDb();
    state.cuenta.passwordHash = await hashPassword('anterior');
    const auth = new AuthService(state.db as any, state.jwt);
    const login = {
      usuario: 'ana.demo',
      password: 'anterior',
      subdominio: 'demo',
    };
    const actual = await auth.login(login);
    const otra = await auth.login(login);
    const revocada = await auth.login(login);
    const sesionActual = (await auth.resolverSesion(actual.accessToken))!;
    const sesionRevocada = (await auth.resolverSesion(revocada.accessToken))!;
    await auth.cerrarSesion(revocada.refreshToken, revocada.accessToken);

    const dto = { passwordActual: 'anterior', passwordNueva: 'MiClave2026!' };
    await expect(
      auth.actualizarPassword(USUARIO_ID, sesionRevocada.familiaId, dto),
    ).rejects.toThrow(UnauthorizedException);
    await expect(
      auth.actualizarPassword(USUARIO_ID, sesionActual.familiaId, dto),
    ).resolves.toMatchObject({ debeCambiarPassword: false });
    expect(await verifyPassword(dto.passwordNueva, state.cuenta.passwordHash)).toBe(true);
    expect(state.cuenta.passwordCambiadoEn).toBeInstanceOf(Date);
    expect(await auth.resolverSesion(actual.accessToken)).not.toBeNull();
    expect(await auth.resolverSesion(otra.accessToken)).toBeNull();
  });
});

describe('SesionGuard', () => {
  function guard(session: any, roles?: string[], permiteClaveTemporal = false) {
    const reflector = new Reflector();
    jest
      .spyOn(reflector, 'getAllAndOverride')
      .mockImplementation((key) =>
        key === 'roles' ? roles : key === 'permiteClaveTemporal' ? permiteClaveTemporal : false,
      );
    return new SesionGuard(reflector, {
      resolverSesion: jest.fn().mockResolvedValue(session),
    } as any);
  }
  function contexto(cookie?: string) {
    const request: any = { headers: { cookie } };
    const response: any = { setHeader: jest.fn() };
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
      } as any,
    };
  }

  it('rechaza requests sin cookie de access y permite pedir renovación', async () => {
    const { ctx, response } = contexto();
    await expect(guard(null).canActivate(ctx)).rejects.toThrow(
      new UnauthorizedException(MSJ_SESION),
    );
    expect(response.setHeader).toHaveBeenCalledWith('X-Auth-Refresh', 'required');
  });

  it('expone el usuario y aplica el rol de la sesión', async () => {
    const { ctx, request, response } = contexto('apollo_access=signed-token');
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
    await expect(guard(session, ['ADMINISTRADOR_EMPRESA']).canActivate(ctx)).resolves.toBe(true);
    expect(request.usuario.usuario).toBe('ana.demo');
    expect(response.setHeader).not.toHaveBeenCalled();
  });

  it('bloquea rutas protegidas y permite consultar la sesión o cambiar la clave temporal', async () => {
    const session = {
      usuario: {
        id: USUARIO_ID,
        email: null,
        username: 'ana.demo',
        role: 'TRABAJADOR',
        tenantId: EMPRESA_ID,
        companySubdomain: 'demo',
        debeCambiarPassword: true,
      },
    };
    await expect(guard(session).canActivate(contexto('apollo_access=t').ctx)).rejects.toThrow(
      new ForbiddenException(MSJ_CAMBIAR_PASSWORD),
    );
    await expect(
      guard(session, undefined, true).canActivate(contexto('apollo_access=t').ctx),
    ).resolves.toBe(true);
  });
});
