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
  /** HT-08: marca de la empresa (cabecera y tema); null para el SUPERADMIN. */
  empresa?: {
    razonSocial: string;
    logoUrl: string | null;
    colorPrimario: string | null;
    colorAcento: string | null;
  } | null;
}

/** Usuario autenticado de la petición (lo coloca SesionGuard). */
export const UsuarioActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): UsuarioSesion =>
    ctx.switchToHttp().getRequest<{ usuario: UsuarioSesion }>().usuario,
);
