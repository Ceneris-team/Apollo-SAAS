export type AmbitoBitacoraDto = 'PLATAFORMA' | 'EMPRESA'

export type TipoAccionBitacora =
  | 'EMPRESA_CREADA'
  | 'EMPRESA_SUSPENDIDA'
  | 'EMPRESA_REACTIVADA'
  | 'PLAN_LIMITES_ACTUALIZADOS'
  | 'ADMIN_EMPRESA_CREADO'
  | 'PASSWORD_ADMIN_RESTABLECIDO'
  | 'TEMA_EMPRESA_ACTUALIZADO'
  | 'ACCESO_DOCUMENTO_IDENTIDAD'
  | 'IDENTIDAD_APROBADA'
  | 'IDENTIDAD_RECHAZADA'
  | 'USUARIO_CREADO'
  | 'USUARIO_EDITADO'
  | 'USUARIO_DESACTIVADO'
  | 'USUARIO_REACTIVADO'
  | 'PASSWORD_USUARIO_RESTABLECIDO'
  | 'PUESTO_USUARIO_CAMBIADO'

export interface OpcionAccionBitacoraDto {
  codigo: TipoAccionBitacora
  etiqueta: string
}

export interface ActorBitacoraDto {
  id: string | null
  nombre: string
  usuario: string | null
  rol: string
}

export interface RecursoBitacoraDto {
  tipo: string
  etiqueta: string
  empresaNombre?: string | null
}

export interface EventoBitacoraItemDto {
  id: string
  ocurridoEn: string
  ambito: AmbitoBitacoraDto
  accion: TipoAccionBitacora
  accionEtiqueta: string
  actor: ActorBitacoraDto
  recurso: RecursoBitacoraDto
  detalle: string | null
}

export interface EmpresaFiltroBitacoraDto {
  id: string
  razonSocial: string
}

export interface RespuestaBitacoraDto {
  items: EventoBitacoraItemDto[]
  total: number
  pagina: number
  tamano: number
  paginas: number
  /** Política de retención mínima en años definida para auditoría administrativa. */
  retencionAnios: number
  tiposAccionDisponibles: OpcionAccionBitacoraDto[]
  empresasDisponibles?: EmpresaFiltroBitacoraDto[]
}
