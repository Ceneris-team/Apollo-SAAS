export interface FirmaCertificadoDto {
  id: string
  nombre: string
  cargo: string
  cursos: number
}

export interface ConfiguracionCertificadoCursoDto {
  fechaLimite: string | null
  firmaIds: string[]
}
