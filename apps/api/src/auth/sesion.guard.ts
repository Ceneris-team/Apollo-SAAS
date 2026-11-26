import { CanActivate, ExecutionContext, ForbiddenException, Injectable, UnauthorizedException } from '@nestjs/common'
import { Reflector } from '@nestjs/core'
import type { Request, Response } from 'express'
import { Rol } from '../generated/prisma/enums'
import { AuthService } from './auth.service'
import { ES_PUBLICO, PERMITE_CLAVE_TEMPORAL, ROLES, UsuarioSesion } from './decoradores'
import { MSJ_CAMBIAR_PASSWORD, MSJ_SESION, MSJ_SIN_PERMISO } from './mensajes'

const COOKIE_NAME = 'apollo_session'

@Injectable()
export class SesionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly auth: AuthService) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const objetivos = [ctx.getHandler(), ctx.getClass()]
    if (this.reflector.getAllAndOverride<boolean>(ES_PUBLICO, objetivos)) return true

    const request = ctx.switchToHttp().getRequest<Request & { usuario?: UsuarioSesion }>()
    const response = ctx.switchToHttp().getResponse<Response>()
    const token = this.readCookie(request.headers.cookie)
    const session = await this.auth.resolverSesion(token)
    if (!session) throw new UnauthorizedException(MSJ_SESION)

    request.usuario = {
      id: session.usuario.id,
      email: session.usuario.email,
      usuario: session.usuario.username,
      rol: session.usuario.role as Rol,
      empresaId: session.usuario.tenantId,
      companySubdomain: session.usuario.companySubdomain,
      debeCambiarPassword: session.usuario.debeCambiarPassword,
    }
    // HU-07: con contraseña temporal solo se puede consultar la sesión y cambiarla.
    if (session.usuario.debeCambiarPassword && !this.reflector.getAllAndOverride<boolean>(PERMITE_CLAVE_TEMPORAL, objetivos)) {
      throw new ForbiddenException(MSJ_CAMBIAR_PASSWORD)
    }

    const roles = this.reflector.getAllAndOverride<Rol[]>(ROLES, objetivos)
    if (roles?.length && !roles.includes(request.usuario.rol)) throw new ForbiddenException(MSJ_SIN_PERMISO)

    response.setHeader('Set-Cookie', this.sessionCookie(token!))
    return true
  }

  private readCookie(cookieHeader: string | undefined) {
    return cookieHeader?.split(';').map((item) => item.trim()).find((item) => item.startsWith(`${COOKIE_NAME}=`))?.slice(COOKIE_NAME.length + 1)
  }

  private sessionCookie(token: string) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
    return `${COOKIE_NAME}=${token}; HttpOnly; Path=/; SameSite=Lax; Max-Age=1800${secure}`
  }
}
