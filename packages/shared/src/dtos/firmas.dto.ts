export interface FirmaCertificadoDto {
  id: string
  nombre: string
  cargo: string
  cursos: number
  sinImagen?: boolean
  predeterminada?: boolean
}

export interface FirmasPredeterminadasDto {
  firmaIds: string[]
  maximo: number
}

export interface ConfiguracionCertificadoCursoDto {
  fechaLimite: string | null
  firmaIds: string[]
}
