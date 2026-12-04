// HU-01: alta de empresas (tenants) por el Superadministrador

export type EstadoEmpresa = 'ACTIVA' | 'SUSPENDIDA'

/** Letras minúsculas, números y guiones; sin guion al inicio/fin, máx. 63. */
export const SUBDOMINIO_REGEX = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
export const RUC_REGEX = /^\d{11}$/

/**
 * APO-2: dígito verificador del RUC (módulo 11 de SUNAT) y subdominios que no
 * se asignan a empresas. Copia de apps/api/src/empresas/ruc.ts: mantener iguales.
 */
const PESOS_RUC = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2]
export function rucValido(ruc: string): boolean {
  if (!RUC_REGEX.test(ruc)) return false
  const suma = PESOS_RUC.reduce((total, peso, i) => total + peso * Number(ruc[i]), 0)
  return (11 - (suma % 11)) % 10 === Number(ruc[10])
}
export const SUBDOMINIOS_RESERVADOS: ReadonlySet<string> = new Set([
  'admin',
  'administrador',
  'api',
  'app',
  'apollo',
  'assets',
  'auth',
  'blog',
  'cdn',
  'dashboard',
  'dev',
  'docs',
  'ftp',
  'help',
  'imap',
  'localhost',
  'login',
  'mail',
  'ns1',
  'ns2',
  'panel',
  'pop',
  'qa',
  'root',
  'smtp',
  'soporte',
  'sso',
  'staging',
  'static',
  'status',
  'superadmin',
  'support',
  'test',
  'webmail',
  'www',
])
export const LOGO_MAX_BYTES = 2 * 1024 * 1024
export const LOGO_TIPOS = ['image/png', 'image/svg+xml'] as const

export interface EmpresaDto {
  id: string
  razonSocial: string
  ruc: string
  subdominio: string
  logoUrl: string | null
  /** HT-08: colores de marca (#rrggbb); null = tema Apollo por defecto. */
  colorPrimario: string | null
  colorAcento: string | null
  estado: EstadoEmpresa
  creadoEn: string
}

/** HT-08: PATCH /empresas/:id/tema. Campo ausente = sin cambios; null = color por defecto. */
export interface ActualizarTemaEmpresaRequestDto {
  colorPrimario?: string | null
  colorAcento?: string | null
}

export interface EmpresaListadoDto extends EmpresaDto {
  administrador: {
    nombres: string
    apellidos: string
    email: string | null
    usuario: string
  } | null
}

/** El superadmin restablece la contraseña del administrador de una empresa. */
export interface RestablecerPasswordAdministradorResponseDto {
  usuario: { id: string; nombres: string; apellidos: string; usuario: string }
  /** Se muestra una sola vez; en BD solo queda el hash. */
  passwordTemporal: string
}

export interface CrearAdministradorRequestDto {
  nombres: string
  apellidos: string
  email: string
  numeroDocumento: string
}

export interface CrearAdministradorResponseDto {
  usuario: {
    id: string
    empresaId: string
    nombres: string
    apellidos: string
    usuario: string
    email: string
    rol: 'ADMINISTRADOR_EMPRESA'
    debeCambiarPassword: boolean
  }
  /** Se muestra una sola vez; en BD solo queda el hash. */
  passwordTemporal: string
}
