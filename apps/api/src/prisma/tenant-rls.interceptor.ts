import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import { defer, from, lastValueFrom } from 'rxjs';
import type { Request } from 'express';
import type { UsuarioSesion } from '../auth/decoradores';
import { PrismaService } from './prisma.service';

@Injectable()
export class TenantRlsInterceptor implements NestInterceptor {
  constructor(private readonly prisma: PrismaService) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const request = context.switchToHttp().getRequest<Request & { usuario?: UsuarioSesion }>();
    const usuario = request.usuario;
    if (!usuario) return next.handle();

    return defer(() =>
      from(
        this.prisma.withTenantContext(usuario.empresaId, usuario.rol === 'SUPERADMIN', () =>
          lastValueFrom(next.handle()),
        ),
      ),
    );
  }
}
