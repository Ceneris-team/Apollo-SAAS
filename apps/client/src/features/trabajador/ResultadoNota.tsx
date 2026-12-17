import { useEffect, useId, useRef, useState } from 'react'
import { ChevronDown, ClipboardCheck, Gamepad2, Presentation, Video } from 'lucide-react'
import type {
  ActividadResultadoDto,
  ResultadoMiCapacitacionDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { Esqueleto } from '../../shared/components/ui/Carga'
import { cn } from '../../shared/lib/cn'
import { apiFetch } from '../../shared/lib/sesion'

const TIPO_ACTIVIDAD = {
  VIDEO: { etiqueta: 'Preguntas del video', icono: Video },
  PANTALLA: { etiqueta: 'Preguntas de la pantalla', icono: Presentation },
  JUEGO: { etiqueta: 'Actividad práctica', icono: Gamepad2 },
  EVALUACION: { etiqueta: 'Evaluación final', icono: ClipboardCheck },
} as const

/** Nota con coma decimal y hasta dos decimales (13,75), como los pesos (DEF-147). */
const formatoNota = (n: number) => String(Math.round(n * 100) / 100).replace('.', ',')

/**
 * HU-55: mi nota (la del mejor intento) y si aprobé (CA1); al abrir el detalle, la nota de
 * cada juego, de las preguntas del video y de la evaluación final (CA2).
 * `version` cambia cuando hay una nota nueva para volver a pedirla.
 */
export function ResultadoNota({
  cursoId,
  version,
  abrirDetalle = false,
}: {
  cursoId: string
  version?: string
  /** Abre el detalle y lo muestra (al venir de «Ver el detalle de mi nota»). */
  abrirDetalle?: boolean
}) {
  const [resultado, setResultado] = useState<ResultadoMiCapacitacionDto | null>(null)
  const [error, setError] = useState('')
  const [abierto, setAbierto] = useState(abrirDetalle)
  const idDetalle = useId()
  const seccion = useRef<HTMLElement>(null)

  useEffect(() => {
    if (!abrirDetalle) return
    setAbierto(true)
    if (resultado) seccion.current?.scrollIntoView?.({ block: 'start', behavior: 'smooth' })
  }, [abrirDetalle, resultado])

  useEffect(() => {
    const controller = new AbortController()
    setError('')
    void apiFetch(`/api/mis-capacitaciones/${cursoId}/resultado`, {
      signal: controller.signal,
      cache: 'no-store',
    })
      .then(async (r) => {
        const cuerpo = await r.json().catch(() => null)
        if (!r.ok) throw new Error(cuerpo?.message || 'No se pudo cargar tu resultado.')
        setResultado(cuerpo as ResultadoMiCapacitacionDto)
      })
      .catch((e: unknown) => {
        if (controller.signal.aborted) return
        setError(
          e instanceof Error && e.message !== 'Failed to fetch'
            ? e.message
            : 'No se pudo cargar tu resultado. Revisa tu conexión.',
        )
      })
    return () => controller.abort()
  }, [cursoId, version])

  if (error) return <Alerta>{error}</Alerta>
  if (!resultado) return <Esqueleto className="h-28 w-full" />

  const { nota, notaMinima, aprobada, actividades } = resultado
  return (
    <section
      ref={seccion}
      aria-labelledby={`${idDetalle}-titulo`}
      className="rounded-ds-card border border-ds-border p-5"
    >
      <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="min-w-0 flex-1">
          <h3 id={`${idDetalle}-titulo`} className="text-[15px] font-semibold text-ds-text">
            Tu resultado
          </h3>
          <p className="text-[13px] text-ds-text-secondary">
            {resultado.intentosUsados > 1
              ? `Se muestra tu mejor intento de ${resultado.intentosUsados}.`
              : 'Nota de tu intento.'}{' '}
            Nota mínima para aprobar: {formatoNota(notaMinima)}.
          </p>
        </div>
        <p className="flex items-baseline gap-1 tabular-nums text-ds-text">
          <span
            className="text-[32px] font-bold leading-none"
            aria-label={`Nota ${formatoNota(nota)} de 20`}
          >
            {formatoNota(nota)}
          </span>
          <span aria-hidden className="text-[15px] text-ds-text-secondary">
            / 20
          </span>
        </p>
        <span
          className={cn(
            'rounded-full px-3 py-1 text-[13px] font-semibold',
            aprobada ? 'bg-ds-active-bg text-ds-active' : 'bg-ds-danger-bg text-ds-danger',
          )}
        >
          {aprobada ? 'Aprobado' : 'Desaprobado'}
        </span>
      </div>

      {actividades.length > 0 && (
        <>
          <Button
            variante="outline"
            className="mt-4"
            aria-expanded={abierto}
            aria-controls={idDetalle}
            onClick={() => setAbierto((v) => !v)}
          >
            {abierto ? 'Ocultar detalle' : 'Ver detalle por actividad'}
            <ChevronDown
              aria-hidden
              className={cn('transition-transform', abierto && 'rotate-180')}
            />
          </Button>
          {abierto && (
            <ul id={idDetalle} aria-label="Nota por actividad" className="mt-4 flex flex-col gap-2">
              {actividades.map((actividad) => (
                <ItemActividad key={actividad.id} actividad={actividad} notaMinima={notaMinima} />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}

function ItemActividad({
  actividad,
  notaMinima,
}: {
  actividad: ActividadResultadoDto
  notaMinima: number
}) {
  const tipo = TIPO_ACTIVIDAD[actividad.tipo]
  const Icono = tipo.icono
  const bien = actividad.nota >= notaMinima
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-ds-control bg-ds-secondary p-4">
      <span
        aria-hidden
        className="grid size-10 shrink-0 place-items-center rounded-full bg-ds-surface text-ds-accent"
      >
        <Icono className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-[14px] font-semibold text-ds-text">{actividad.titulo}</p>
        <p className="text-[12px] text-ds-text-secondary">
          {actividad.tipo === 'EVALUACION' ? 'Preguntas al azar del banco' : tipo.etiqueta} ·{' '}
          {actividad.aciertos} de {actividad.total}{' '}
          {actividad.tipo === 'JUEGO'
            ? 'aciertos'
            : actividad.total === 1
              ? 'correcta'
              : 'correctas'}{' '}
          · pesa {formatoNota(actividad.peso)} % de la nota
        </p>
        <div
          className="mt-2 h-1.5 overflow-hidden rounded-full bg-ds-secondary-hover"
          role="presentation"
        >
          <div
            className={cn('h-full rounded-full', bien ? 'bg-ds-active' : 'bg-ds-warning')}
            style={{ width: `${(actividad.nota / 20) * 100}%` }}
          />
        </div>
      </div>
      <div className="flex flex-col items-end gap-1">
        <p className="text-[18px] font-semibold tabular-nums text-ds-text">
          {formatoNota(actividad.nota)}
          <span className="text-[13px] font-normal text-ds-text-secondary"> / 20</span>
        </p>
        <span
          className={cn(
            'rounded-full px-2 py-0.5 text-[12px] font-semibold',
            bien ? 'bg-ds-active-bg text-ds-active' : 'bg-ds-warning-bg text-ds-warning',
          )}
        >
          {bien ? 'Te fue bien' : 'Por mejorar'}
        </span>
      </div>
    </li>
  )
}
