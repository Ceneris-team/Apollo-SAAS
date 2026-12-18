import { Check, Clock3, UserRound } from 'lucide-react'
import type { RevisionCursoDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import { Button } from '../../../shared/components/ui/Button'
import { EstadoCapacitacionBadge } from '../../../shared/components/ui/DataDisplay'
import { cn } from '../../../shared/lib/cn'
import { PendientesRevision } from './PendientesRevision'

const fecha = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Lima',
})

const ETAPAS = [
  { nombre: 'Borrador', rol: 'Creador' },
  { nombre: 'En revisión', rol: 'Administrador' },
  { nombre: 'Publicada', rol: 'Administrador' },
] as const

function etapaActual(estado: RevisionCursoDto['curso']['estado']) {
  if (estado === 'IN_REVIEW') return 1
  if (estado === 'APPROVED' || estado === 'PUBLISHED') return 2
  return 0
}

/** Etapas de la capacitación en texto; el color solo acompaña. */
export function ResumenRevision({ datos }: { datos: RevisionCursoDto }) {
  const { estado } = datos.curso
  const actual = etapaActual(estado)
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="revision-supervisor" className="text-lg font-semibold">
          Revisión y publicación
        </h2>
        <EstadoCapacitacionBadge estado={estado} />
      </div>
      <ol aria-label="Etapas de la capacitación" className="grid grid-cols-3 gap-1 py-2 sm:gap-3">
        {ETAPAS.map((etapa, i) => {
          const hecha = i < actual || (i === 2 && estado === 'PUBLISHED')
          const enCurso = i === actual && !hecha
          return (
            <li
              key={etapa.nombre}
              aria-current={i === actual ? 'step' : undefined}
              className="relative grid min-w-0 justify-items-center gap-2 text-center"
            >
              {i > 0 && (
                <span
                  aria-hidden
                  className={cn(
                    'absolute right-1/2 top-4 h-0.5 w-[calc(100%+0.25rem)] sm:w-[calc(100%+0.75rem)]',
                    i <= actual ? 'bg-ds-accent' : 'bg-ds-border',
                  )}
                />
              )}
              <span
                aria-hidden
                className={cn(
                  'relative z-10 grid size-8 place-items-center rounded-full border text-xs font-semibold',
                  hecha && 'border-ds-active bg-ds-active-bg text-ds-active',
                  enCurso &&
                    'border-ds-accent bg-ds-accent-subtle text-ds-accent ring-2 ring-ds-accent',
                  !hecha && !enCurso && 'border-ds-border bg-ds-surface text-ds-text-secondary',
                )}
              >
                {hecha ? (
                  <Check className="size-4" strokeWidth={2} />
                ) : (
                  <Clock3 className="size-4" />
                )}
              </span>
              <span
                className={cn(
                  'break-words text-sm font-medium',
                  i === actual ? 'text-ds-text' : 'text-ds-text-secondary',
                )}
              >
                {etapa.nombre}
              </span>
              <span className="text-xs text-ds-text-secondary">{etapa.rol}</span>
            </li>
          )
        })}
      </ol>
      <dl className="divide-y divide-ds-border rounded-ds-control border border-ds-border px-3 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
          <dt className="flex items-center gap-2 font-medium">
            <UserRound aria-hidden className="size-4 text-ds-text-secondary" /> Creador
          </dt>
          <dd className="break-words text-ds-text-secondary">
            {datos.creadoPor.nombre} ·{' '}
            {datos.creadoPor.rol === 'SUPERVISOR' ? 'Supervisor' : 'Administrador'}
          </dd>
        </div>
        {estado === 'IN_REVIEW' && datos.enviadaRevisionEn && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
            <dt className="flex items-center gap-2 font-medium">
              <Clock3 aria-hidden className="size-4 text-ds-accent" /> Enviada a revisión
            </dt>
            <dd className="text-ds-text-secondary">
              <time dateTime={datos.enviadaRevisionEn}>
                {fecha.format(new Date(datos.enviadaRevisionEn))}
              </time>
            </dd>
          </div>
        )}
        {datos.publicadaEn && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-3">
            <dt className="flex items-center gap-2 font-medium">
              <Check aria-hidden className="size-4 text-ds-active" />{' '}
              {estado === 'PUBLISHED' ? 'Aprobada y publicada' : 'Última aprobación'}
            </dt>
            <dd className="break-words text-ds-text-secondary">
              {datos.publicadaPor && <>{datos.publicadaPor} · </>}
              <time dateTime={datos.publicadaEn}>{fecha.format(new Date(datos.publicadaEn))}</time>
            </dd>
          </div>
        )}
      </dl>
    </>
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
      <ResumenRevision datos={datos} />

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
                <PendientesRevision datos={datos} administrador={false} />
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
            <Button cargando={ocupado} disabled={datos.faltantes.length > 0} onClick={onEnviar}>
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
