import {
  createParamDecorator,
  ExecutionContext,
  SetMetadata,
} from '@nestjs/common';
import { Rol } from '../generated/prisma/enums';

export const ES_PUBLICO = 'esPublico';
export const ROLES = 'roles';
export const ALCANCES = 'alcances';
export const PERMITE_CLAVE_TEMPORAL = 'permiteClaveTemporal';

export type AlcanceAutorizacion = 'PLATAFORMA' | 'EMPRESA' | 'SEDE_AREA';
export type PoliticaAlcance = Partial<Record<Rol, AlcanceAutorizacion>>;

/** Ruta accesible sin sesión (p. ej. el login). */
export const Publico = () => SetMetadata(ES_PUBLICO, true);

/** Permite validar la sesión o cambiar la clave antes del primer acceso. */
export const PermiteClaveTemporal = () =>
  SetMetadata(PERMITE_CLAVE_TEMPORAL, true);

/** Restringe la ruta (o el controlador) a estos roles. */
export const Roles = (...roles: Rol[]) => SetMetadata(ROLES, roles);

/** Declara el contexto organizacional requerido por una ruta. */
export const Alcances = (politica: PoliticaAlcance) =>
  SetMetadata(ALCANCES, politica);

export interface UsuarioSesion {
  id: string;
  email: string | null;
  usuario: string;
  rol: Rol;
  empresaId: string | null;
  sedeId?: string | null;
  areaId?: string | null;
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

export const FamiliaSesionActual = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): string =>
    ctx.switchToHttp().getRequest<{ familiaSesionId: string }>()
      .familiaSesionId,
);
