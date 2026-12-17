// HU-08: alta de usuarios por el Administrador de empresa

export type TipoDocumento = 'DNI' | 'CE'
export type RolAsignable = 'SUPERVISOR' | 'TRABAJADOR'

export const DNI_REGEX = /^\d{8}$/
/** Carné de extranjería: 9 a 12 caracteres alfanuméricos. */
export const CE_REGEX = /^[A-Z0-9]{9,12}$/
/** 3 a 50: minúsculas, números, punto, guion y guion bajo; empieza y termina en letra o número. */
export const USUARIO_REGEX = /^[a-z0-9](?:[a-z0-9._-]{1,48})[a-z0-9]$/

export type TipoCatalogo = 'sedes' | 'areas' | 'puestos'

export interface CatalogoItemDto {
  id: string
  nombre: string
  /**
   * false si no admite usuarios nuevos: sede inactiva o fuera de vigencia (HU-14),
   * área inactiva, o puesto inactivo, sin área o en un área inactiva (HU-15).
   */
  disponible?: boolean
  /** Solo puestos (HU-15): área a la que pertenece. */
  areaId?: string | null
}

export interface UsuarioListadoDto {
  id: string
  nombres: string
  apellidos: string
  usuario: string
  email: string | null
  tipoDocumento: TipoDocumento | null
  numeroDocumento: string | null
  rol: 'ADMINISTRADOR_EMPRESA' | RolAsignable
  activo: boolean
  debeCambiarPassword: boolean
  creadoEn: string
  sede: CatalogoItemDto | null
  area: CatalogoItemDto | null
  puesto: CatalogoItemDto | null
}

/** HU-10: filtros de búsqueda (al menos uno es obligatorio); se combinan con Y. */
export interface BuscarUsuariosFiltros {
  nombre?: string
  documento?: string
  sedeId?: string
  puestoId?: string
  estado?: 'activo' | 'inactivo'
}

export interface BuscarUsuariosResponseDto {
  items: UsuarioListadoDto[]
  total: number
  pagina: number
  tamano: number
  paginas: number
}

export interface CrearUsuarioRequestDto {
  nombres: string
  apellidos: string
  tipoDocumento: TipoDocumento
  numeroDocumento: string
  usuario: string
  rol: RolAsignable
  sedeId: string
  areaId: string
  puestoId: string
  email?: string
}

export interface CrearUsuarioResponseDto {
  usuario: UsuarioListadoDto
  /** Se muestra una sola vez para entregarla al trabajador. */
  passwordTemporal: string
}

export type EditarUsuarioRequestDto = {
  nombres?: string
  apellidos?: string
  email?: string | null
} & (
  | { dni: string; ce?: never; numeroDocumentoAnterior: string | null }
  | { ce: string; dni?: never; numeroDocumentoAnterior: string | null }
  | { dni?: undefined; ce?: undefined }
)
