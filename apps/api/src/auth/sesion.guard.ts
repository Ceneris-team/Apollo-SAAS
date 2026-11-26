import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { JwtService } from '@nestjs/jwt';
import { Rol } from '../generated/prisma/enums';
import { PrismaService } from '../prisma/prisma.service';
import { ES_PUBLICO, ROLES, UsuarioSesion } from './decoradores';
import {
  MSJ_EMPRESA_SUSPENDIDA,
  MSJ_SESION,
  MSJ_SIN_PERMISO,
  MSJ_USUARIO_INACTIVO,
} from './mensajes';

/**
 * Guard global: toda ruta exige sesión salvo las marcadas con @Publico().
 * El estado de la empresa se lee de la BD en cada petición, así una suspensión
 * corta también las sesiones ya abiertas (no solo los nuevos inicios de sesión).
 */
@Injectable()
export class SesionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly jwt: JwtService,
    private readonly prisma: PrismaService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const objetivos = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, objetivos)) {
      return true;
    }

    const peticion = ctx.switchToHttp().getRequest();
    const [tipo, token] = (peticion.headers.authorization ?? '').split(' ');
    if (tipo !== 'Bearer' || !token) throw new UnauthorizedException(MSJ_SESION);

    let sub: string;
    let iat: number;
    try {
      ({ sub, iat } = await this.jwt.verifyAsync<{ sub: string; iat: number }>(token));
    } catch {
      throw new UnauthorizedException(MSJ_SESION);
    }

    const usuario = await this.prisma.usuario.findUnique({
      where: { id: sub },
      select: {
        id: true,
        email: true,
        usuario: true,
        rol: true,
        empresaId: true,
        activo: true,
        sesionesDesde: true,
        empresa: { select: { estado: true } },
      },
    });
    if (!usuario) throw new UnauthorizedException(MSJ_SESION);
    // Token emitido antes de un restablecimiento de contraseña: ya no vale.
    if (usuario.sesionesDesde && iat < Math.floor(usuario.sesionesDesde.getTime() / 1000)) {
      throw new UnauthorizedException(MSJ_SESION);
    }
    if (!usuario.activo) throw new ForbiddenException(MSJ_USUARIO_INACTIVO);
    if (usuario.empresa?.estado === 'SUSPENDIDA') {
      throw new ForbiddenException(MSJ_EMPRESA_SUSPENDIDA);
    }

    const roles = this.reflector.getAllAndOverride<Rol[]>(ROLES, objetivos);
    if (roles?.length && !roles.includes(usuario.rol)) {
      throw new ForbiddenException(MSJ_SIN_PERMISO);
    }

    const sesion: UsuarioSesion = {
      id: usuario.id,
      email: usuario.email,
      usuario: usuario.usuario,
      rol: usuario.rol,
      empresaId: usuario.empresaId,
    };
    peticion.usuario = sesion;
    return true;
  }
}
