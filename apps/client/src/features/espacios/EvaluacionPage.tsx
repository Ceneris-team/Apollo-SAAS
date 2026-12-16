import { useEffect, useState, type FormEvent } from 'react'
import type { CapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import { EmptyState, PageHeader } from '../../shared/components/ui/DataDisplay'
import { Alerta, Field } from '../../shared/components/ui/Field'
import { claseControl } from '../../shared/components/ui/estilos'
import { leerRespuesta } from '../../shared/lib/respuestaApi'
import { abrirEnAplicacion } from '../../shared/lib/navegacion'
import { apiFetch } from '../../shared/lib/sesion'

function NotaCurso({ curso }: { curso: CapacitacionDto }) {
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [exito, setExito] = useState(false)
  const editable = curso.estado === 'DRAFT' || curso.estado === 'OBSERVED'

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!editable || guardando) return
    const notaMinima = Number(new FormData(evento.currentTarget).get('nota'))
    setGuardando(true)
    setError('')
    setExito(false)
    try {
      await leerRespuesta(
        await apiFetch(`/api/capacitaciones/${curso.id}/evaluacion`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ notaMinima }),
        }),
      )
      setExito(true)
    } catch (fallo) {
      setError(fallo instanceof Error ? fallo.message : 'No se pudo guardar la nota mínima.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={guardar} className="space-y-3 rounded-ds-card bg-ds-surface p-4 sm:p-5">
      <h2 className="break-words font-semibold">{curso.titulo}</h2>
      {error && <Alerta>{error}</Alerta>}
      {exito && (
        <p role="status" className="text-sm text-ds-active">
          Nota mínima guardada.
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
        {editable && (
          <Button type="submit" cargando={guardando}>
            Guardar nota mínima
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
      {!editable && (
        <p className="text-sm text-ds-text-secondary">
          Se puede cambiar en borradores y capacitaciones observadas.
        </p>
      )}
    </form>
  )
}

export function EvaluacionPage() {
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

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Evaluación">
      <PageHeader
        titulo="Evaluación"
        descripcion="Consulta y configura la nota mínima de las capacitaciones de tu empresa."
      />
      {error ? (
        <Alerta>{error}</Alerta>
      ) : cursos?.length ? (
        <div className="grid gap-4 lg:grid-cols-2">
          {cursos.map((curso) => (
            <NotaCurso key={curso.id} curso={curso} />
          ))}
        </div>
      ) : cursos ? (
        <EmptyState titulo="Aún no hay capacitaciones" />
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
