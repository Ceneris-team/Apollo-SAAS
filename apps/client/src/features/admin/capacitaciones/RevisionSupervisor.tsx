import { Check } from 'lucide-react'
import type { RevisionCursoDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import { Button } from '../../../shared/components/ui/Button'
import { cn } from '../../../shared/lib/cn'

const fecha = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Lima',
})

const ETAPAS = ['Borrador', 'En revisión', 'Publicada'] as const

function etapaActual(estado: RevisionCursoDto['curso']['estado']) {
  if (estado === 'IN_REVIEW') return 1
  if (estado === 'APPROVED' || estado === 'PUBLISHED') return 2
  return 0
}

/** Etapas de la capacitación en texto; el color solo acompaña. */
function Etapas({ estado }: { estado: RevisionCursoDto['curso']['estado'] }) {
  const actual = etapaActual(estado)
  return (
    <ol
      aria-label="Etapas de la capacitación"
      className="flex flex-wrap items-center gap-x-2 gap-y-2"
    >
      {ETAPAS.map((etapa, i) => {
        const hecha = i < actual || (i === 2 && actual === 2)
        const enCurso = i === actual && !hecha
        return (
          <li
            key={etapa}
            aria-current={i === actual ? 'step' : undefined}
            className="flex items-center gap-2"
          >
            {i > 0 && (
              <span
                aria-hidden
                className={cn('h-px w-6 sm:w-10', i <= actual ? 'bg-ds-accent' : 'bg-ds-border')}
              />
            )}
            <span
              aria-hidden
              className={cn(
                'grid size-6 place-items-center rounded-full text-[12px] font-semibold tabular-nums',
                hecha && 'bg-ds-accent text-white',
                enCurso && 'bg-ds-accent-subtle text-ds-accent ring-2 ring-ds-accent',
                !hecha && !enCurso && 'bg-ds-secondary text-ds-text-secondary',
              )}
            >
              {hecha ? <Check className="size-3.5" strokeWidth={3} /> : i + 1}
            </span>
            <span
              className={cn(
                'text-sm',
                i === actual ? 'font-semibold text-ds-text' : 'text-ds-text-secondary',
              )}
            >
              {etapa}
              {i === 0 && estado === 'OBSERVED' && ' · con observaciones'}
            </span>
          </li>
        )
      })}
    </ol>
  )
}

/**
 * HU-12: lo que ve el supervisor en la configuración de su capacitación. Puede
 * enviarla a revisión, pero no aprobarla ni publicarla (CA1 y CA2).
 */
export function RevisionSupervisor({
  datos,
  ocupado,
  onEnviar,
}: {
  datos: RevisionCursoDto
  ocupado: boolean
  onEnviar: () => void
}) {
  const { estado } = datos.curso
  const editable = estado === 'DRAFT' || estado === 'OBSERVED'
  const observada = estado === 'OBSERVED' && !!datos.observaciones

  return (
    <section
      aria-labelledby="revision-supervisor"
      className="grid content-start gap-5 rounded-ds-card bg-ds-surface p-5 sm:p-6"
    >
      <div className="grid gap-3">
        <h2 id="revision-supervisor" className="text-[17px] font-semibold text-ds-text">
          Revisión y publicación
        </h2>
        <Etapas estado={estado} />
      </div>

      {observada && (
        <div className="grid gap-1.5 rounded-ds-control bg-ds-warning-bg p-4">
          <h3 className="text-sm font-semibold text-ds-warning">Observaciones del administrador</h3>
          <p className="whitespace-pre-wrap text-sm text-ds-text">{datos.observaciones}</p>
        </div>
      )}

      {editable && (
        <>
          {(datos.faltantes.length > 0 || datos.destinatariosPendientes) && (
            <div className="grid gap-2">
              <h3 className="text-sm font-semibold text-ds-text">
                {datos.faltantes.length > 0
                  ? 'Antes de enviar a revisión'
                  : 'Antes de que se pueda publicar'}
              </h3>
              {datos.faltantes.length > 0 && (
                <ul className="grid gap-1 pl-5 text-sm text-ds-text marker:text-ds-text-secondary [list-style:disc]">
                  {datos.faltantes.map((item) => (
                    <li key={item}>{item}</li>
                  ))}
                </ul>
              )}
              {datos.destinatariosPendientes && (
                <p className="text-sm text-ds-text-secondary">
                  Los puestos o trabajadores que la llevarán los elige el administrador al
                  aprobarla.
                </p>
              )}
            </div>
          )}
          <div className="grid justify-items-start gap-2 border-t border-ds-border pt-5">
            <Button
              cargando={ocupado}
              disabled={datos.faltantes.length > 0}
              onClick={onEnviar}
            >
              {observada ? 'Volver a enviar a revisión' : 'Enviar a revisión'}
            </Button>
            <p className="text-sm text-ds-text-secondary">
              Solo el administrador de la empresa puede aprobarla y publicarla. Mientras esté en
              revisión no podrás editarla.
            </p>
          </div>
        </>
      )}

      {estado === 'IN_REVIEW' && (
        <p className="text-sm text-ds-text" role="status">
          {datos.enviadaRevisionEn ? (
            <>
              La enviaste el{' '}
              <time dateTime={datos.enviadaRevisionEn}>
                {fecha.format(new Date(datos.enviadaRevisionEn))}
              </time>{' '}
              y el administrador
            </>
          ) : (
            'Está en revisión y el administrador'
          )}{' '}
          la aprobará o te la devolverá con observaciones. Te avisaremos en la campana de
          notificaciones.
        </p>
      )}

      {estado === 'PUBLISHED' && (
        <p className="text-sm text-ds-text">
          Los trabajadores asignados ya pueden llevarla. Si necesitas cambiarla, pide al
          administrador que la devuelva a revisión.
        </p>
      )}
    </section>
  )
}
