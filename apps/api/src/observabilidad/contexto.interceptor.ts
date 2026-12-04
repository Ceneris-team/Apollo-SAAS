import { CallHandler, ExecutionContext, Injectable, NestInterceptor } from '@nestjs/common';
import * as Sentry from '@sentry/nestjs';
import type { Request } from 'express';
import { PinoLogger } from 'nestjs-pino';
import type { UsuarioSesion } from '../auth/decoradores';
import { contextoUsuario } from './logger';

/**
 * HT-25: una vez que el guard identificó al usuario, su empresa, id y rol se agregan
 * a todos los logs de la petición y al contexto del error que llegue a Sentry.
 */
@Injectable()
export class ContextoObservabilidadInterceptor implements NestInterceptor {
  constructor(private readonly logger: PinoLogger) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    if (context.getType() !== 'http') return next.handle();
    const usuario = context
      .switchToHttp()
      .getRequest<Request & { usuario?: UsuarioSesion }>().usuario;
    if (!usuario) return next.handle();

    const contexto = contextoUsuario(usuario);
    try {
      this.logger.assign(contexto);
    } catch {
      /* fuera del contexto de una petición: no hay logger que enriquecer */
    }
    const scope = Sentry.getIsolationScope();
    scope.setUser({ id: usuario.id });
    scope.setTag('empresa_id', contexto.empresaId);
    scope.setTag('rol', contexto.rol);
    return next.handle();
  }
}
