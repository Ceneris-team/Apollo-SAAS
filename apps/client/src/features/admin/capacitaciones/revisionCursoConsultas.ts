import { queryOptions } from '@tanstack/react-query'
import type {
  ResultadosCursoDto,
  RevisionCursoDto,
} from '@apollo/shared/src/dtos/revision-curso.dto'
import type { VigenciaCursoDto } from '@apollo/shared/src/dtos/vigencia.dto'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { revisionCursoApi } from './revisionCursoApi'

const vigentePor = 30_000

function claveCurso(cursoId: string) {
  const sesion = obtenerUsuarioSesion()
  return ['capacitacion', sesion?.tenantId, sesion?.id, cursoId] as const
}

export function revisionCursoConsulta(cursoId: string) {
  return queryOptions({
    queryKey: [...claveCurso(cursoId), 'revision'],
    queryFn: () => revisionCursoApi<RevisionCursoDto>(cursoId, 'revision'),
    staleTime: vigentePor,
    retry: false,
  })
}

/** HU-77: vigencia del curso (solo administrador). */
export function vigenciaCursoConsulta(cursoId: string) {
  return queryOptions({
    queryKey: [...claveCurso(cursoId), 'vigencia'],
    queryFn: () => revisionCursoApi<VigenciaCursoDto>(cursoId, 'vigencia'),
    staleTime: vigentePor,
    retry: false,
  })
}

export function claveResultados(cursoId: string) {
  return [...claveCurso(cursoId), 'resultados'] as const
}

export function resultadosCursoConsulta(cursoId: string, pagina: number) {
  return queryOptions({
    queryKey: [...claveResultados(cursoId), pagina],
    queryFn: () =>
      revisionCursoApi<ResultadosCursoDto>(cursoId, `intentos/resultados?pagina=${pagina}`),
    staleTime: vigentePor,
    retry: false,
  })
}
