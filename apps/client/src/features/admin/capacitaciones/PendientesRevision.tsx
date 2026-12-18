import { ArrowRight } from 'lucide-react'
import type {
  PendienteRevisionDto,
  RevisionCursoDto,
} from '@apollo/shared/src/dtos/revision-curso.dto'

function enlace(pendiente: PendienteRevisionDto, cursoId: string, administrador: boolean) {
  const base = `/${administrador ? 'admin' : 'supervisor'}/capacitaciones/${cursoId}`
  const id = encodeURIComponent(pendiente.capsulaId ?? '')
  switch (pendiente.destino) {
    case 'juego':
      return { href: `${base}/capsulas/${id}/juego`, texto: 'Abrir juego' }
    case 'capsula':
      return { href: `${base}/capsulas?capsula=${id}`, texto: 'Abrir cápsula' }
    case 'pantalla':
      return { href: `${base}/revision?pantalla=${id}#pantallas`, texto: 'Abrir pantalla' }
    case 'pregunta-control':
      return { href: `${base}/preguntas?capsula=${id}`, texto: 'Abrir preguntas de control' }
    case 'banco':
      return { href: `${base}/preguntas?filtro=banco`, texto: 'Abrir banco de preguntas' }
    case 'evaluacion':
      return administrador
        ? { href: `/admin/evaluacion?curso=${cursoId}`, texto: 'Configurar evaluación' }
        : null
    case 'nota':
      return { href: `${base}/nota`, texto: 'Configurar nota' }
    case 'asignaciones':
      return administrador ? { href: '#asignaciones', texto: 'Ir a asignaciones' } : null
    case 'capsulas':
      return { href: `${base}/capsulas`, texto: 'Abrir cápsulas' }
  }
}

export function PendientesRevision({
  datos,
  administrador,
}: {
  datos: RevisionCursoDto
  administrador: boolean
}) {
  return (
    <ul className="mt-2 divide-y divide-ds-border rounded-ds-control border border-ds-border px-3 text-sm">
      {datos.faltantes.map((mensaje, i) => {
        const pendiente = datos.pendientes?.[i]
        const destino = pendiente && enlace(pendiente, datos.curso.id, administrador)
        return (
          <li
            key={`${mensaje}-${i}`}
            className="flex flex-wrap items-center justify-between gap-2 py-3"
          >
            <span className="min-w-0 flex-1 break-words">{mensaje}</span>
            {destino ? (
              <a
                href={destino.href}
                className="inline-flex shrink-0 items-center gap-1 font-medium text-ds-accent underline-offset-4 hover:underline"
              >
                {destino.texto} <ArrowRight aria-hidden className="size-4" />
              </a>
            ) : pendiente?.destino === 'evaluacion' && !administrador ? (
              <span className="text-xs text-ds-text-secondary">Lo configura el administrador</span>
            ) : null}
          </li>
        )
      })}
    </ul>
  )
}
