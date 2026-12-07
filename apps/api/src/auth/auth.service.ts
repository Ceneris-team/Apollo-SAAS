import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { CambiarClaveDto, CambiarPasswordDto } from './cambiar-password.dto';
import { LoginDto } from './login.dto';
import {
  MSJ_CAMBIAR_PASSWORD,
  MSJ_CREDENCIALES,
  MSJ_EMPRESA_SUSPENDIDA,
  MSJ_PASSWORD_ACTUAL,
  MSJ_PASSWORD_IGUAL,
  MSJ_PASSWORD_NO_PENDIENTE,
  MSJ_REFRESH_REUTILIZADO,
  MSJ_SESION,
  MSJ_USUARIO_INACTIVO,
} from './mensajes';
import { JWT_ACCESS_TTL_SECONDS } from './jwt.constants';
import { esHashAntiguo, hashPassword, verifyPassword } from './password';
import { bloquearIntentosLogin, bloquearSesionesUsuario } from './sesiones-lock';

/** Datos de la empresa que viajan en la sesión (cabecera y tema, HT-08). */
type EmpresaDeSesion = {
  subdominio: string;
  razonSocial: string;
  logoUrl: string | null;
  colorPrimario: string | null;
  colorAcento: string | null;
};

const MAX_INTENTOS = 5;
const DURACION_BLOQUEO_MS = 15 * 60 * 1000;
const DURACION_SESION_MS = 30 * 60 * 1000;
const HASH_RELLENO =
  '$argon2id$v=19$m=19456,t=2,p=1$YXBvbGxvLWF1dGgtc2FsdCE=$//HEGX8qPn4XS0Dg6aHv+MvQan2/pgP1gS13uSAvIBw=';

type AccessClaims = {
  sub: string;
  sid: string;
  tenantId: string | null;
  role: string;
  siteId: string | null;
  positionId: string | null;
  tokenUse: 'access';
};

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async login({ usuario: usuarioIngresado, password, subdominio }: LoginDto, agente?: string) {
    const usuarioNormalizado = usuarioIngresado.trim().toLowerCase();
    const empresaNormalizada = subdominio?.trim().toLowerCase() ?? '';
    const claveEmpresa = empresaNormalizada || '__platform__';

    const empresa = empresaNormalizada
      ? await this.prisma.empresa.findUnique({
          where: { subdominio: empresaNormalizada },
          select: { id: true },
        })
      : null;
    const resultado = await this.prisma.withTenantContext(
      empresa?.id ?? null,
      false,
      () =>
        this.prisma.$transaction(async (tx) => {
          // Evita que dos fallos simultáneos pierdan incrementos del contador.
          await bloquearIntentosLogin(tx, claveEmpresa, usuarioNormalizado);
          const ahora = new Date();
          const intento = await tx.intentoLogin.findUnique({
            where: {
              claveEmpresa_usuario: { claveEmpresa, usuario: usuarioNormalizado },
            },
          });
          if (intento?.bloqueadoHasta && intento.bloqueadoHasta > ahora) {
            return {
              tipo: 'bloqueado' as const,
              segundos: Math.ceil((intento.bloqueadoHasta.getTime() - ahora.getTime()) / 1000),
            };
          }

          const cuentaEmpresa = empresaNormalizada
            ? await tx.usuario.findFirst({
                where: {
                  usuario: usuarioNormalizado,
                  empresa: { subdominio: empresaNormalizada },
                },
                select: { id: true },
              })
            : null;
          // El SUPERADMIN no pertenece a una empresa y también puede autenticarse con su usuario.
          const candidata =
            cuentaEmpresa ??
            (await tx.usuario.findFirst({
              where: { usuario: usuarioNormalizado, empresaId: null },
              select: { id: true },
            }));
          if (candidata) await bloquearSesionesUsuario(tx, candidata.id);
          const cuenta =
            candidata &&
            (await tx.usuario.findUnique({
              where: { id: candidata.id },
              include: { empresa: true },
            }));
          const passwordValido = await verifyPassword(
            password,
            cuenta?.passwordHash ?? HASH_RELLENO,
          );

          if (!cuenta || !passwordValido) {
            const intentosFallidos =
              intento?.bloqueadoHasta && intento.bloqueadoHasta <= ahora
                ? 1
                : (intento?.intentosFallidos ?? 0) + 1;
            const bloqueadoHasta =
              intentosFallidos >= MAX_INTENTOS
                ? new Date(ahora.getTime() + DURACION_BLOQUEO_MS)
                : null;
            await tx.intentoLogin.upsert({
              where: {
                claveEmpresa_usuario: { claveEmpresa, usuario: usuarioNormalizado },
              },
              create: {
                claveEmpresa,
                usuario: usuarioNormalizado,
                intentosFallidos,
                bloqueadoHasta,
              },
              update: { intentosFallidos, bloqueadoHasta },
            });
            if (bloqueadoHasta)
              return {
                tipo: 'bloqueado' as const,
                segundos: Math.ceil(DURACION_BLOQUEO_MS / 1000),
              };
            return { tipo: 'invalido' as const };
          }

          // Migración transparente: una clave antigua (bcrypt) correcta pasa a argon2id.
          if (esHashAntiguo(cuenta.passwordHash)) {
            await tx.usuario.update({
              where: { id: cuenta.id },
              data: { passwordHash: await hashPassword(password) },
            });
          }

          if (!cuenta.activo) return { tipo: 'inactivo' as const };
          if (cuenta.empresa?.estado === 'SUSPENDIDA') return { tipo: 'suspendido' as const };
          await tx.intentoLogin.deleteMany({
            where: { claveEmpresa, usuario: usuarioNormalizado },
          });
          const refreshToken = randomBytes(32).toString('base64url');
          const familiaId = randomUUID();
          const inicioSesion = new Date(Date.now());
          // Incluso en el mismo milisegundo, esta sesión nació después del restablecimiento.
          const familiaCreadaEn = new Date(
            Math.max(inicioSesion.getTime(), (cuenta.sesionesDesde?.getTime() ?? 0) + 1),
          );
          const expiraEn = new Date(inicioSesion.getTime() + DURACION_SESION_MS);
          const access = await this.crearAccessToken(cuenta, familiaId, inicioSesion);
          await tx.sesion.create({
            data: {
              familiaId,
              familiaCreadaEn,
              usuarioId: cuenta.id,
              empresaId: cuenta.empresaId,
              tokenHash: this.hashToken(refreshToken),
              agente: agente ? Array.from(agente).slice(0, 512).join('') : null,
              ultimaActividad: inicioSesion,
              expiraEn,
            },
          });

          return {
            tipo: 'correcto' as const,
            accessToken: access.token,
            refreshToken,
            expiraEn: access.expiraEn,
            usuario: this.usuarioPublico(cuenta, cuenta.empresa),
          };
        }),
      true,
    );

    if (resultado.tipo === 'bloqueado') {
      throw new HttpException(
        'Cuenta bloqueada temporalmente. Intenta nuevamente en 15 minutos.',
        423,
      );
    }
    if (resultado.tipo === 'invalido') throw new UnauthorizedException(MSJ_CREDENCIALES);
    if (resultado.tipo === 'inactivo') throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
    if (resultado.tipo === 'suspendido') throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);

    return {
      accessToken: resultado.accessToken,
      refreshToken: resultado.refreshToken,
      expiraEn: resultado.expiraEn,
      usuario: resultado.usuario,
    };
  }

  async resolverSesion(accessToken: string | undefined) {
    const claims = await this.verificarAccessToken(accessToken);
    if (!claims) return null;
    return this.prisma.withTenantContext(
      claims.tenantId,
      claims.role === 'SUPERADMIN',
      async () => {
        const ahora = new Date();
        const sesion = await this.prisma.sesion.findFirst({
          where: {
            familiaId: claims.sid,
            reemplazadaPorId: null,
            revocadaEn: null,
            expiraEn: { gt: ahora },
          },
          include: { usuario: true, empresa: true },
        });
        if (
          !sesion ||
          sesion.usuario.id !== claims.sub ||
          (sesion.usuario.empresaId ?? null) !== claims.tenantId
        )
          return null;
        if (!sesion.usuario.activo) throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
        if (sesion.empresa?.estado === 'SUSPENDIDA')
          throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);
        if (sesion.usuario.sesionesDesde && sesion.familiaCreadaEn <= sesion.usuario.sesionesDesde)
          return null;

        const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);
        await this.prisma.sesion.update({
          where: { id: sesion.id },
          data: { ultimaActividad: ahora, expiraEn },
        });
        return {
          usuario: this.usuarioPublico(sesion.usuario, sesion.empresa),
          familiaId: sesion.familiaId,
          expiraEn: expiraEn.toISOString(),
        };
      },
    );
  }

  async refrescar(refreshToken: string | undefined) {
    if (!refreshToken) throw new UnauthorizedException(MSJ_SESION);

    const tokenHash = this.hashToken(refreshToken);
    const ahora = new Date();
    const sesionTenant = await this.prisma.sesion.findUnique({
      where: { tokenHash },
      select: { empresaId: true },
    });
    const resultado = await this.prisma.withTenantContext(
      sesionTenant?.empresaId ?? null,
      false,
      () =>
        this.prisma.$transaction(async (tx) => {
          // La rotación y la revocación desde el perfil se serializan por cuenta.
          await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended('sesiones:' || "usuario_id"::text, 0)) FROM "sesiones" WHERE "token_hash" = ${tokenHash}`;
          const sesion = await tx.sesion.findUnique({
            where: { tokenHash },
            include: { usuario: true, empresa: true },
          });
          if (!sesion) return { tipo: 'invalido' as const };

          if (sesion.reemplazadaPorId) {
            await tx.sesion.updateMany({
              where: { familiaId: sesion.familiaId, revocadaEn: null },
              data: { revocadaEn: ahora },
            });
            return { tipo: 'reutilizado' as const };
          }

          if (sesion.revocadaEn || sesion.expiraEn <= ahora) return { tipo: 'invalido' as const };
          if (!sesion.usuario.activo) return { tipo: 'inactivo' as const };
          if (sesion.empresa?.estado === 'SUSPENDIDA') return { tipo: 'suspendido' as const };
          if (
            sesion.usuario.sesionesDesde &&
            sesion.familiaCreadaEn <= sesion.usuario.sesionesDesde
          ) {
            await tx.sesion.updateMany({
              where: { familiaId: sesion.familiaId, revocadaEn: null },
              data: { revocadaEn: ahora },
            });
            return { tipo: 'invalido' as const };
          }

          const refreshTokenNuevo = randomBytes(32).toString('base64url');
          const sesionNuevaId = randomUUID();
          const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);
          const access = await this.crearAccessToken(sesion.usuario, sesion.familiaId, ahora);

          await tx.sesion.create({
            data: {
              id: sesionNuevaId,
              familiaId: sesion.familiaId,
              familiaCreadaEn: sesion.familiaCreadaEn,
              usuarioId: sesion.usuarioId,
              empresaId: sesion.empresaId,
              tokenHash: this.hashToken(refreshTokenNuevo),
              agente: sesion.agente,
              ultimaActividad: ahora,
              expiraEn,
            },
          });
          await tx.sesion.update({
            where: { id: sesion.id },
            data: { reemplazadaPorId: sesionNuevaId },
          });

          return {
            tipo: 'correcto' as const,
            accessToken: access.token,
            refreshToken: refreshTokenNuevo,
            expiraEn: access.expiraEn,
            usuario: this.usuarioPublico(sesion.usuario, sesion.empresa),
          };
        }),
      true,
    );

    if (resultado.tipo === 'reutilizado') throw new UnauthorizedException(MSJ_REFRESH_REUTILIZADO);
    if (resultado.tipo === 'invalido') throw new UnauthorizedException(MSJ_SESION);
    if (resultado.tipo === 'inactivo') throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
    if (resultado.tipo === 'suspendido') throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);
    return resultado;
  }

  async cambiarPassword(usuarioId: string, token: string | undefined, dto: CambiarPasswordDto) {
    const claims = await this.verificarAccessToken(token);
    if (!claims || claims.sub !== usuarioId) throw new UnauthorizedException(MSJ_SESION);
    return this.actualizarPassword(usuarioId, claims.sid, dto, true);
  }

  async actualizarPassword(
    usuarioId: string,
    familiaId: string,
    { passwordActual, passwordNueva }: CambiarClaveDto,
    temporal = false,
  ) {
    const cuenta = await this.prisma.usuario.findUnique({
      where: { id: usuarioId },
    });
    if (!cuenta) throw new UnauthorizedException(MSJ_SESION);
    if (temporal && !cuenta.debeCambiarPassword)
      throw new ConflictException(MSJ_PASSWORD_NO_PENDIENTE);
    if (!temporal && cuenta.debeCambiarPassword) throw new ForbiddenException(MSJ_CAMBIAR_PASSWORD);
    if (!(await verifyPassword(passwordActual, cuenta.passwordHash)))
      throw new BadRequestException(
        temporal ? MSJ_PASSWORD_ACTUAL : 'La contraseña actual no es correcta.',
      );
    if (passwordNueva === passwordActual)
      throw new BadRequestException(
        temporal ? MSJ_PASSWORD_IGUAL : 'La nueva contraseña debe ser distinta de la actual.',
      );

    const passwordHash = await hashPassword(passwordNueva);
    const actualizado = await this.prisma.$transaction(async (tx) => {
      await bloquearSesionesUsuario(tx, usuarioId);
      const ahora = new Date();
      const sesion = await tx.sesion.findFirst({
        where: {
          usuarioId,
          familiaId,
          reemplazadaPorId: null,
          revocadaEn: null,
          expiraEn: { gt: ahora },
        },
        select: { id: true },
      });
      if (!sesion) throw new UnauthorizedException(MSJ_SESION);

      const { count } = await tx.usuario.updateMany({
        where: {
          id: usuarioId,
          activo: true,
          passwordHash: cuenta.passwordHash,
          debeCambiarPassword: temporal,
        },
        data: {
          passwordHash,
          debeCambiarPassword: false,
          passwordCambiadoEn: ahora,
        },
      });
      if (count === 0)
        throw new ConflictException(
          temporal ? MSJ_PASSWORD_NO_PENDIENTE : 'La contraseña cambió. Inténtalo de nuevo.',
        );

      const usuario = await tx.usuario.findUniqueOrThrow({
        where: { id: usuarioId },
        include: { empresa: true },
      });
      await tx.sesion.updateMany({
        where: { usuarioId, revocadaEn: null, NOT: { familiaId } },
        data: { revocadaEn: ahora },
      });
      return usuario;
    });
    return this.usuarioPublico(actualizado, actualizado.empresa);
  }

  async cerrarSesion(refreshToken: string | undefined, accessToken: string | undefined) {
    const familias = new Set<string>();
    if (refreshToken) {
      const sesion = await this.prisma.sesion.findUnique({
        where: { tokenHash: this.hashToken(refreshToken) },
        select: { familiaId: true },
      });
      if (sesion) familias.add(sesion.familiaId);
    }
    const claims = await this.verificarAccessToken(accessToken);
    if (claims) familias.add(claims.sid);

    await Promise.all(
      [...familias].map((familiaId) =>
        this.prisma.sesion.updateMany({
          where: { familiaId, revocadaEn: null },
          data: { revocadaEn: new Date() },
        }),
      ),
    );
  }

  private crearAccessToken(
    usuario: {
      id: string;
      empresaId: string | null;
      rol: string;
      sedeId: string | null;
      puestoId: string | null;
    },
    familiaId: string,
    ahora: Date,
  ) {
    const payload: AccessClaims = {
      sub: usuario.id,
      sid: familiaId,
      tenantId: usuario.empresaId,
      role: usuario.rol,
      siteId: usuario.sedeId,
      positionId: usuario.puestoId,
      tokenUse: 'access',
    };
    return this.jwt.signAsync(payload, { expiresIn: JWT_ACCESS_TTL_SECONDS }).then((token) => ({
      token,
      expiraEn: new Date(ahora.getTime() + JWT_ACCESS_TTL_SECONDS * 1000).toISOString(),
    }));
  }

  private async verificarAccessToken(token: string | undefined): Promise<AccessClaims | null> {
    if (!token) return null;
    try {
      const claims = await this.jwt.verifyAsync<AccessClaims>(token);
      if (!claims || typeof claims !== 'object') return null;
      if (
        claims.tokenUse !== 'access' ||
        typeof claims.sub !== 'string' ||
        typeof claims.sid !== 'string' ||
        typeof claims.role !== 'string' ||
        !(claims.tenantId === null || typeof claims.tenantId === 'string') ||
        !(claims.siteId === null || typeof claims.siteId === 'string') ||
        !(claims.positionId === null || typeof claims.positionId === 'string')
      )
        return null;
      return claims;
    } catch (error) {
      if (
        error instanceof Error &&
        ['JsonWebTokenError', 'TokenExpiredError', 'NotBeforeError'].includes(error.name)
      )
        return null;
      throw error;
    }
  }

  private usuarioPublico(
    usuario: {
      id: string;
      email: string | null;
      usuario: string;
      rol: string;
      empresaId: string | null;
      sedeId: string | null;
      areaId: string | null;
      debeCambiarPassword: boolean;
    },
    empresa: EmpresaDeSesion | null = null,
  ) {
    return {
      id: usuario.id,
      email: usuario.email,
      username: usuario.usuario,
      role: usuario.rol,
      tenantId: usuario.empresaId,
      sedeId: usuario.sedeId,
      areaId: usuario.areaId,
      companySubdomain: empresa?.subdominio ?? null,
      debeCambiarPassword: usuario.debeCambiarPassword,
      // HT-08: lo que el cliente necesita para la cabecera y el tema de la empresa.
      empresa: empresa
        ? {
            razonSocial: empresa.razonSocial,
            logoUrl: empresa.logoUrl,
            colorPrimario: empresa.colorPrimario,
            colorAcento: empresa.colorAcento,
          }
        : null,
    };
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }
}
