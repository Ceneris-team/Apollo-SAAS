/** HU-77: GET y PUT /capacitaciones/:id/vigencia (administrador de empresa). */
export interface VigenciaCursoDto {
  /** Meses que vale una aprobación (1 a 120); null: no vence. */
  vigenciaMeses: number | null
}

/** HU-77: GET /capacitaciones/:id/vigencia/impacto?meses=12. */
export interface ImpactoVigenciaDto {
  /** Trabajadores que tendrían que recertificarse en cuanto se guarde. */
  trabajadoresVencidos: number
}
