import {
  ForbiddenException,
  HttpException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { LoginDto } from './login.dto';
import {
  MSJ_CREDENCIALES,
  MSJ_EMPRESA_SUSPENDIDA,
  MSJ_USUARIO_INACTIVO,
} from './mensajes';
import { esHashAntiguo, hashPassword, verifyPassword } from './password';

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

@Injectable()
export class AuthService {
  constructor(private readonly prisma: PrismaService) {}

  async login({ usuario: usuarioIngresado, password, subdominio }: LoginDto) {
    const usuarioNormalizado = usuarioIngresado.trim().toLowerCase();
    const empresaNormalizada = subdominio?.trim().toLowerCase() ?? '';
    const claveEmpresa = empresaNormalizada || '__platform__';

    const resultado = await this.prisma.$transaction(async (tx) => {
      // Evita que dos fallos simultáneos pierdan incrementos del contador.
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtextextended(${`${claveEmpresa}:${usuarioNormalizado}`}, 0))`;
      const ahora = new Date();
      const intento = await tx.intentoLogin.findUnique({
        where: {
          claveEmpresa_usuario: { claveEmpresa, usuario: usuarioNormalizado },
        },
      });
      if (intento?.bloqueadoHasta && intento.bloqueadoHasta > ahora) {
        return {
          tipo: 'bloqueado' as const,
          segundos: Math.ceil(
            (intento.bloqueadoHasta.getTime() - ahora.getTime()) / 1000,
          ),
        };
      }

      const cuentaEmpresa = empresaNormalizada
        ? await tx.usuario.findFirst({
            where: {
              usuario: usuarioNormalizado,
              empresa: { subdominio: empresaNormalizada },
            },
            include: { empresa: true },
          })
        : null;
      // El SUPERADMIN no pertenece a una empresa y también puede autenticarse con su usuario.
      const cuenta =
        cuentaEmpresa ??
        (await tx.usuario.findFirst({
          where: { usuario: usuarioNormalizado, empresaId: null },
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
      if (cuenta.empresa?.estado === 'SUSPENDIDA')
        return { tipo: 'suspendido' as const };
      await tx.intentoLogin.deleteMany({
        where: { claveEmpresa, usuario: usuarioNormalizado },
      });
      const token = randomBytes(32).toString('base64url');
      const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);
      await tx.sesion.create({
        data: {
          usuarioId: cuenta.id,
          empresaId: cuenta.empresaId,
          tokenHash: this.hashToken(token),
          ultimaActividad: ahora,
          expiraEn,
        },
      });

      return {
        tipo: 'correcto' as const,
        token,
        expiraEn: expiraEn.toISOString(),
        usuario: this.usuarioPublico(cuenta, cuenta.empresa),
      };
    });

    if (resultado.tipo === 'bloqueado') {
      throw new HttpException(
        'Cuenta bloqueada temporalmente. Intenta nuevamente en 15 minutos.',
        423,
      );
    }
    if (resultado.tipo === 'invalido')
      throw new UnauthorizedException(MSJ_CREDENCIALES);
    if (resultado.tipo === 'inactivo')
      throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
    if (resultado.tipo === 'suspendido')
      throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);

    const { token, expiraEn, usuario } = resultado;
    return { token, expiraEn, usuario };
  }

  async resolverSesion(token: string | undefined) {
    if (!token) return null;
    const ahora = new Date();
    const sesion = await this.prisma.sesion.findUnique({
      where: { tokenHash: this.hashToken(token) },
      include: { usuario: true, empresa: true },
    });
    if (!sesion || sesion.revocadaEn || sesion.expiraEn <= ahora) return null;
    if (!sesion.usuario.activo)
      throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
    if (sesion.empresa?.estado === 'SUSPENDIDA')
      throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);
    // HU-11 invalida las sesiones emitidas antes de un restablecimiento de clave.
    if (
      sesion.usuario.sesionesDesde &&
      sesion.creadaEn <= sesion.usuario.sesionesDesde
    )
      return null;

    const expiraEn = new Date(ahora.getTime() + DURACION_SESION_MS);
    await this.prisma.sesion.update({
      where: { id: sesion.id },
      data: { ultimaActividad: ahora, expiraEn },
    });
    return {
      usuario: this.usuarioPublico(sesion.usuario, sesion.empresa),
      expiraEn: expiraEn.toISOString(),
    };
  }

  async cerrarSesion(token: string | undefined) {
    if (!token) return;
    await this.prisma.sesion.updateMany({
      where: { tokenHash: this.hashToken(token), revocadaEn: null },
      data: { revocadaEn: new Date() },
    });
  }

  private usuarioPublico(
    usuario: {
      id: string;
      email: string | null;
      usuario: string;
      rol: string;
      empresaId: string | null;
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
