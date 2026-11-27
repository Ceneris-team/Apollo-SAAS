// HU-01: alta de empresas (tenants) por el Superadministrador

export type EstadoEmpresa = 'ACTIVA' | 'SUSPENDIDA';

/** Letras minúsculas, números y guiones; sin guion al inicio/fin, máx. 63. */
export const SUBDOMINIO_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/;
export const RUC_REGEX = /^\d{11}$/;
export const LOGO_MAX_BYTES = 2 * 1024 * 1024;
export const LOGO_TIPOS = ['image/png', 'image/svg+xml'] as const;

export interface EmpresaDto {
  id: string;
  razonSocial: string;
  ruc: string;
  subdominio: string;
  logoUrl: string | null;
  /** HT-08: colores de marca (#rrggbb); null = tema Apollo por defecto. */
  colorPrimario: string | null;
  colorAcento: string | null;
  estado: EstadoEmpresa;
  creadoEn: string;
}

/** HT-08: PATCH /empresas/:id/tema. Campo ausente = sin cambios; null = color por defecto. */
export interface ActualizarTemaEmpresaRequestDto {
  colorPrimario?: string | null;
  colorAcento?: string | null;
}

export interface EmpresaListadoDto extends EmpresaDto {
  administrador: { nombres: string; apellidos: string; email: string | null; usuario: string } | null;
}

/** El superadmin restablece la contraseña del administrador de una empresa. */
export interface RestablecerPasswordAdministradorResponseDto {
  usuario: { id: string; nombres: string; apellidos: string; usuario: string };
  /** Se muestra una sola vez; en BD solo queda el hash. */
  passwordTemporal: string;
}

export interface CrearAdministradorRequestDto {
  nombres: string;
  apellidos: string;
  email: string;
}

export interface CrearAdministradorResponseDto {
  usuario: {
    id: string;
    empresaId: string;
    nombres: string;
    apellidos: string;
    email: string;
    rol: 'ADMINISTRADOR_EMPRESA';
    debeCambiarPassword: boolean;
  };
  /** Se muestra una sola vez; en BD solo queda el hash. */
  passwordTemporal: string;
}
