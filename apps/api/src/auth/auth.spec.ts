import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import * as bcrypt from 'bcryptjs';
import { AuthService } from './auth.service';
import { MSJ_CREDENCIALES, MSJ_EMPRESA_SUSPENDIDA, MSJ_SIN_PERMISO } from './mensajes';
import { SesionGuard } from './sesion.guard';

const HASH = bcrypt.hashSync('Clave-123', 4);

function usuario(estado: 'ACTIVA' | 'SUSPENDIDA' | null, extra = {}) {
  return {
    id: 'u1',
    email: 'ana@x.pe',
    rol: estado ? 'ADMINISTRADOR_EMPRESA' : 'SUPERADMIN',
    empresaId: estado ? 'e1' : null,
    activo: true,
    debeCambiarPassword: false,
    passwordHash: HASH,
    empresa: estado ? { estado, subdominio: 'x' } : null,
    ...extra,
  };
}

describe('AuthService.login', () => {
  let prisma: any;
  let service: AuthService;

  beforeEach(() => {
    prisma = { usuario: { findMany: jest.fn() } };
    service = new AuthService(prisma, { signAsync: jest.fn().mockResolvedValue('tok') } as any);
  });

  it('CA1: rechaza con mensaje claro si la empresa está suspendida', async () => {
    prisma.usuario.findMany.mockResolvedValue([usuario('SUSPENDIDA')]);
    await expect(
      service.login({ email: 'ana@x.pe', password: 'Clave-123' }),
    ).rejects.toThrow(new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA));
  });

  it('no revela la suspensión si la contraseña es incorrecta', async () => {
    prisma.usuario.findMany.mockResolvedValue([usuario('SUSPENDIDA')]);
    await expect(service.login({ email: 'ana@x.pe', password: 'mala' })).rejects.toThrow(
      new UnauthorizedException(MSJ_CREDENCIALES),
    );
  });

  it('CA2: entra normalmente con la empresa activa', async () => {
    prisma.usuario.findMany.mockResolvedValue([usuario('ACTIVA')]);
    const r = await service.login({ email: 'ana@x.pe', password: 'Clave-123' });
    expect(r.accessToken).toBe('tok');
    expect(r.user.tenantId).toBe('e1');
  });

  it('correo inexistente da el mismo mensaje que clave incorrecta', async () => {
    prisma.usuario.findMany.mockResolvedValue([]);
    await expect(service.login({ email: 'no@x.pe', password: 'x' })).rejects.toThrow(MSJ_CREDENCIALES);
  });
});

describe('SesionGuard', () => {
  function contexto(headers: Record<string, string>) {
    const peticion: any = { headers };
    return {
      peticion,
      ctx: {
        getHandler: () => undefined,
        getClass: () => undefined,
        switchToHttp: () => ({ getRequest: () => peticion }),
      } as any,
    };
  }

  function guard(datos: any, roles?: string[]) {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((clave) =>
      clave === 'roles' ? roles : false,
    );
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({ sub: 'u1', iat: 1_000 }) } as any;
    const prisma = { usuario: { findUnique: jest.fn().mockResolvedValue(datos) } } as any;
    return new SesionGuard(reflector, jwt, prisma);
  }

  it('sin token responde 401', async () => {
    const { ctx } = contexto({});
    await expect(guard(usuario('ACTIVA')).canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('CA1: corta una sesión ya abierta si la empresa se suspende', async () => {
    const { ctx } = contexto({ authorization: 'Bearer t' });
    await expect(guard(usuario('SUSPENDIDA')).canActivate(ctx)).rejects.toThrow(MSJ_EMPRESA_SUSPENDIDA);
  });

  it('el SUPERADMIN no depende de ninguna empresa', async () => {
    const { ctx, peticion } = contexto({ authorization: 'Bearer t' });
    await expect(guard(usuario(null), ['SUPERADMIN']).canActivate(ctx)).resolves.toBe(true);
    expect(peticion.usuario.rol).toBe('SUPERADMIN');
  });

  it('bloquea roles no permitidos', async () => {
    const { ctx } = contexto({ authorization: 'Bearer t' });
    await expect(guard(usuario('ACTIVA'), ['SUPERADMIN']).canActivate(ctx)).rejects.toThrow(MSJ_SIN_PERMISO);
  });
});

describe('HU-11 CA1: usuario desactivado', () => {
  it('el login le niega el acceso con mensaje claro', async () => {
    const prisma: any = { usuario: { findMany: jest.fn().mockResolvedValue([usuario('ACTIVA', { activo: false })]) } };
    const service = new AuthService(prisma, { signAsync: jest.fn() } as any);
    await expect(service.login({ email: 'ana@x.pe', password: 'Clave-123' })).rejects.toThrow(
      'Tu usuario está desactivado',
    );
  });
});

describe('HU-11: restablecer contraseña cierra las sesiones anteriores', () => {
  function guardCon(iat: number, sesionesDesde: Date | null) {
    const reflector = new Reflector();
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    const jwt = { verifyAsync: jest.fn().mockResolvedValue({ sub: 'u1', iat }) } as any;
    const prisma = { usuario: { findUnique: jest.fn().mockResolvedValue(usuario('ACTIVA', { sesionesDesde })) } } as any;
    return new SesionGuard(reflector, jwt, prisma);
  }
  const ctx = {
    getHandler: () => undefined,
    getClass: () => undefined,
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: 'Bearer t' } }) }),
  } as any;

  it('rechaza un token emitido antes del restablecimiento', async () => {
    await expect(guardCon(1_000, new Date(2_000_000)).canActivate(ctx)).rejects.toThrow(UnauthorizedException);
  });

  it('acepta un token emitido después del restablecimiento', async () => {
    await expect(guardCon(3_000, new Date(2_000_000)).canActivate(ctx)).resolves.toBe(true);
  });
});
