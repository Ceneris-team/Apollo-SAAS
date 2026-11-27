import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Rol } from '../generated/prisma/enums';

export const ES_PUBLICO = 'esPublico';
export const ROLES = 'roles';

/** Ruta accesible sin sesión (p. ej. el login). */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/** Restringe la ruta (o el controlador) a estos roles. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

export interface UsuarioSesion {
  id: string;
  email: string | null;
  usuario: string;
  rol: Rol;
  empresaId: string | null;
  companySubdomain?: string | null;
  debeCambiarPassword?: boolean;
}

/** Usuario autenticado de la petición (lo coloca SesionGuard). */
export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioSesion =>
    ctx.switchToHttp().getRequest<{ usuario: UsuarioSesion }>().usuario,
);
