import { useEffect, useState, type FormEvent } from 'react'
import type { CapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import {
  EmptyState,
  EstadoCapacitacionBadge,
  PageHeader,
} from '../../shared/components/ui/DataDisplay'
import { Alerta, Field } from '../../shared/components/ui/Field'
import { claseControl } from '../../shared/components/ui/estilos'
import { leerRespuesta } from '../../shared/lib/respuestaApi'
import { abrirEnAplicacion } from '../../shared/lib/navegacion'
import { apiFetch } from '../../shared/lib/sesion'
import { notify } from '../../shared/lib/toast'
import { motivoEdicionCurso } from '../admin/capacitaciones/CabeceraCapacitacion'

function NotaCurso({ curso }: { curso: CapacitacionDto }) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [exito, setExito] = useState(false)
  // HU-12 / DEF-197: la página es del administrador y él sí configura la evaluación
  // del curso que el supervisor le envió a revisión; es lo que debe resolver antes
  // de publicarlo. Publicada ya no se toca.
  const editable =
    curso.estado === 'DRAFT' || curso.estado === 'OBSERVED' || curso.estado === 'IN_REVIEW'

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!editable || guardando) return
    const datos = new FormData(evento.currentTarget)
    const notaMinima = Number(datos.get('nota'))
    const cantidad = String(datos.get('preguntas') ?? '').trim()
    const preguntasEvaluacion = cantidad ? Number(cantidad) : null
    const tiempo = String(datos.get('tiempo') ?? '').trim()
    const tiempoExamenMinutos = tiempo ? Number(tiempo) : null
    // HU-54: intentos por trabajador y horas de espera entre ellos (0: sin espera).
    const intentos = Number(datos.get('intentos'))
    const esperaIntentosHoras = Number(datos.get('espera') || 0)
    setGuardando(true)
    setError('')
    setExito(false)
    try {
      await leerRespuesta(
        await apiFetch(`/api/capacitaciones/${curso.id}/evaluacion`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            notaMinima,
            preguntasEvaluacion,
            intentos,
            esperaIntentosHoras,
            tiempoExamenMinutos,
          }),
        }),
      )
      setExito(true)
      notify.success('Evaluación guardada correctamente', curso.titulo)
    } catch (fallo) {
      const detalle = fallo instanceof Error ? fallo.message : 'No se pudo guardar la evaluación.'
      setError(detalle)
      notify.error('No se pudo guardar la evaluación', { message: detalle })
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-3 rounded-ds-card bg-ds-surface p-4 sm:p-5">
      <h2 className="break-words font-semibold">{curso.titulo}</h2>
      <EstadoCapacitacionBadge estado={curso.estado} />
      {error && <Alerta>{error}</Alerta>}
      {exito && (
        <p role="status" className="text-sm text-ds-active">
          Evaluación guardada.
        </p>
      )}
      <div className="flex flex-wrap items-end gap-3">
        <Field id={`nota-${curso.id}`} label="Nota mínima sobre 20">
          <input
            id={`nota-${curso.id}`}
            name="nota"
            type="number"
            step="0.01"
            min={0}
            max={20}
            required
            readOnly={!editable}
            disabled={guardando}
            defaultValue={curso.notaMinima}
            className={`${claseControl} w-28`}
            onChange={() => setExito(false)}
          />
        </Field>
        <Field id={`preguntas-${curso.id}`} label="Preguntas por intento">
          <input
            id={`preguntas-${curso.id}`}
            name="preguntas"
            type="number"
            step="1"
            min={1}
            max={100}
            required={editable && (curso._count?.preguntas ?? 0) > 0}
            aria-describedby={`preguntas-ayuda-${curso.id}`}
            readOnly={!editable}
            disabled={guardando}
            defaultValue={curso.preguntasEvaluacion ?? ''}
            className={`${claseControl} w-28`}
            onChange={() => setExito(false)}
          />
        </Field>
        <Field id={`tiempo-${curso.id}`} label="Tiempo de examen (minutos)">
          <input
            id={`tiempo-${curso.id}`}
            name="tiempo"
            type="number"
            min={1}
            max={480}
            step={1}
            placeholder="Sin límite"
            readOnly={!editable}
            disabled={guardando}
            defaultValue={curso.tiempoExamenMinutos ?? ''}
            className={`${claseControl} w-32`}
            onChange={() => setExito(false)}
          />
        </Field>
        <Field id={`intentos-${curso.id}`} label="Intentos permitidos">
          <input
            id={`intentos-${curso.id}`}
            name="intentos"
            type="number"
            step="1"
            min={1}
            max={100}
            required
            readOnly={!editable}
            disabled={guardando}
            defaultValue={curso.intentos}
            className={`${claseControl} w-28`}
            onChange={() => setExito(false)}
          />
        </Field>
        <Field id={`espera-${curso.id}`} label="Espera entre intentos (horas)">
          <input
            id={`espera-${curso.id}`}
            name="espera"
            type="number"
            step="1"
            min={0}
            max={720}
            placeholder="0"
            aria-describedby={`espera-ayuda-${curso.id}`}
            readOnly={!editable}
            disabled={guardando}
            defaultValue={curso.esperaIntentosHoras ?? 0}
            className={`${claseControl} w-28`}
            onChange={() => setExito(false)}
          />
        </Field>
        {editable && (
          <Button type="submit" cargando={guardando}>
            Guardar evaluación
          </Button>
        )}
        <a
          href={`/admin/capacitaciones/${curso.id}/nota`}
          onClick={abrirEnAplicacion}
          className="text-sm font-medium text-ds-accent underline-offset-4 hover:underline"
        >
          Pesos y redondeo
        </a>
      </div>
      <p id={`preguntas-ayuda-${curso.id}`} className="text-sm text-ds-text-secondary">
        Si hay evaluación final, configura cuántas preguntas se sortearán por intento. Para enviar a
        revisión o publicar, el banco debe tener al menos el doble de esa cantidad.
      </p>
      <p className="text-sm text-ds-text-secondary">
        El tiempo comienza al abrir la evaluación final y continúa aunque se cierre la página. Si
        vence, se califican las respuestas guardadas. Déjalo vacío para no limitar el tiempo.
      </p>
      <p id={`espera-ayuda-${curso.id}`} className="text-sm text-ds-text-secondary">
        Al agotar los intentos el trabajador ya no puede rendir la evaluación. Tras un intento
        desaprobado espera esas horas antes del siguiente (0: sin espera). Puedes habilitar un
        intento adicional desde «Reactivar curso».
      </p>
      {!editable && (
        <p className="text-sm text-ds-text-secondary">
          {motivoEdicionCurso(curso.estado, 'ADMINISTRADOR_EMPRESA')}
          <span className="block">
            Se puede cambiar en borradores, capacitaciones observadas y en revisión.
          </span>
        </p>
      )}
    </form>
  )
}

export function EvaluacionPage() {
  const cursoInicial = new URLSearchParams(window.location.search).get('curso')
  const [cursos, setCursos] = useState<CapacitacionDto[] | null>(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const control = new AbortController()
    apiFetch('/api/capacitaciones', { signal: control.signal })
      .then(leerRespuesta<CapacitacionDto[]>)
      .then((datos) => {
        if (!control.signal.aborted) setCursos(datos)
      })
      .catch((fallo: Error) => {
        if (!control.signal.aborted) setError(fallo.message)
      })
    return () => control.abort()
  }, [])
  const visibles = cursos?.filter((curso) => !cursoInicial || curso.id === cursoInicial)

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Evaluación">
      <PageHeader
        titulo="Evaluación"
        descripcion="Configura la nota mínima, las preguntas, los intentos y la espera entre intentos de la evaluación final de tus capacitaciones."
      />
      {error ? (
        <Alerta>{error}</Alerta>
      ) : visibles?.length ? (
        <>
          {cursoInicial && (
            <a
              href={`/admin/capacitaciones/${cursoInicial}/revision`}
              className="text-sm font-medium text-ds-accent hover:underline"
            >
              Volver a configuración de la capacitación
            </a>
          )}
          <div className="grid gap-4 lg:grid-cols-2">
            {visibles.map((curso) => (
              <NotaCurso key={curso.id} curso={curso} />
            ))}
          </div>
        </>
      ) : cursos ? (
        <EmptyState
          titulo={cursoInicial ? 'No se encontró la capacitación' : 'Aún no hay capacitaciones'}
        />
      ) : (
        <p role="status">Cargando capacitaciones…</p>
      )}
      <p className="text-sm text-ds-text-secondary">
        El peso de cada actividad y el redondeo de la nota se configuran en la pestaña «Nota» de
        cada capacitación.
      </p>
    </AdminLayout>
  )
}
