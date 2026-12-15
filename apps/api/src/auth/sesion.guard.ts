import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { Rol } from '../generated/prisma/enums';
import { AuthService } from './auth.service';
import {
  ALCANCES,
  ES_PUBLICO,
  PERMITE_CLAVE_TEMPORAL,
  ROLES,
  type PoliticaAlcance,
  UsuarioSesion,
} from './decoradores';
import { MSJ_CAMBIAR_PASSWORD, MSJ_SESION, MSJ_SIN_PERMISO } from './mensajes';

@Injectable()
export class SesionGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly auth: AuthService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const objetivos = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, objetivos)) return true;

    const request = ctx
      .switchToHttp()
      .getRequest<Request & { usuario?: UsuarioSesion; familiaSesionId?: string }>();
    const response = ctx.switchToHttp().getResponse<Response>();
    const token = this.readCookie(request.headers.cookie, 'apollo_access');
    const session = await this.auth.resolverSesion(token);
    if (!session) {
      response.setHeader('X-Auth-Refresh', 'required');
      throw new UnauthorizedException(MSJ_SESION);
    }

    request.familiaSesionId = session.familiaId;
    request.usuario = {
      id: session.usuario.id,
      email: session.usuario.email,
      usuario: session.usuario.username,
      rol: session.usuario.role as Rol,
      empresaId: session.usuario.tenantId,
      sedeId: session.usuario.sedeId,
      areaId: session.usuario.areaId,
      companySubdomain: session.usuario.companySubdomain,
      debeCambiarPassword: session.usuario.debeCambiarPassword,
      empresa: session.usuario.empresa,
    };
    if (
      session.usuario.debeCambiarPassword &&
      !this.reflector.getAllAndOverride<boolean>(PERMITE_CLAVE_TEMPORAL, objetivos)
    ) {
      throw new ForbiddenException(MSJ_CAMBIAR_PASSWORD);
    }
    const roles = this.reflector.getAllAndOverride<Rol[]>(ROLES, objetivos);
    if (roles?.length && !roles.includes(request.usuario.rol))
      throw new ForbiddenException(MSJ_SIN_PERMISO);

    const politica = this.reflector.getAllAndOverride<PoliticaAlcance>(ALCANCES, objetivos);
    if (politica) {
      const alcance = politica[request.usuario.rol];
      const tieneAlcance =
        (alcance === 'PLATAFORMA' && request.usuario.empresaId === null) ||
        (alcance === 'EMPRESA' && request.usuario.empresaId !== null) ||
        (alcance === 'SEDE' && Boolean(request.usuario.empresaId && request.usuario.sedeId)) ||
        (alcance === 'SEDE_AREA' &&
          request.usuario.empresaId !== null &&
          Boolean(request.usuario.sedeId) &&
          Boolean(request.usuario.areaId));
      if (!tieneAlcance) throw new ForbiddenException(MSJ_SIN_PERMISO);
    }

    return true;
  }

  private readCookie(cookieHeader: string | undefined, name: string) {
    return cookieHeader
      ?.split(';')
      .map((item) => item.trim())
      .find((item) => item.startsWith(`${name}=`))
      ?.slice(name.length + 1);
  }
}
