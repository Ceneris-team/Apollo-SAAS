import { useEffect, useState } from 'react'
import { RefreshCw } from 'lucide-react'
import type { ResultadosCursoDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import { Button } from '../../../shared/components/ui/Button'
import { StatusBadge } from '../../../shared/components/ui/DataDisplay'
import { Alerta } from '../../../shared/components/ui/Field'
import { revisionCursoApi } from './revisionCursoApi'

const nota = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })
const fecha = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Lima',
})

export function ResultadosCurso({ cursoId }: { cursoId: string }) {
  const [datos, setDatos] = useState<ResultadosCursoDto>()
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(true)
  const [pagina, setPagina] = useState(1)
  const [recarga, setRecarga] = useState(0)

  useEffect(() => {
    let vigente = true
    void revisionCursoApi<ResultadosCursoDto>(cursoId, `intentos/resultados?pagina=${pagina}`)
      .then((r) => {
        if (vigente) setDatos(r)
      })
      .catch((e: Error) => {
        if (vigente) setError(e.message)
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [cursoId, pagina, recarga])

  function actualizar(nueva?: number) {
    setCargando(true)
    setError('')
    if (nueva === undefined) setRecarga((n) => n + 1)
    else setPagina(nueva)
  }

  return (
    <section
      aria-labelledby="resultados-curso"
      className="grid gap-4 rounded-ds-card bg-ds-surface p-5"
    >
      <header className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-lg font-semibold" id="resultados-curso">
          Resultados de la evaluación
        </h3>
        <Button variante="outline" cargando={cargando} onClick={() => actualizar()}>
          <RefreshCw /> Actualizar
        </Button>
      </header>
      {error && <Alerta>{error}</Alerta>}
      {!datos && cargando && <p role="status">Cargando resultados…</p>}
      {datos && (
        <>
          <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            {[
              ['Evaluados', datos.total],
              ['Aprobados', datos.aprobados],
              ['No aprobados', datos.total - datos.aprobados],
              [
                'Promedio de mejores notas',
                datos.promedio === null ? '—' : `${nota.format(datos.promedio)} / 20`,
              ],
            ].map(([etiqueta, valor]) => (
              <div key={etiqueta} className="rounded-ds-control bg-ds-secondary p-3">
                <dt className="text-sm text-ds-text-secondary">{etiqueta}</dt>
                <dd className="mt-1 text-xl font-semibold tabular-nums">{valor}</dd>
              </div>
            ))}
          </dl>
          <p className="text-sm text-ds-text-secondary">
            Nota mínima {nota.format(datos.notaMinima)} / 20
          </p>
          {datos.total === 0 ? (
            <p role="status">
              Todavía no hay evaluaciones registradas. El resultado se guarda cuando el trabajador
              pulsa <strong>Finalizar curso</strong>.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-ds-secondary">
                  <tr>
                    {['Trabajador', 'Mejor nota', 'Intentos usados', 'Estado', 'Finalización'].map(
                      (item) => (
                        <th scope="col" className="p-3" key={item}>
                          {item}
                        </th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {datos.trabajadores.map((p) => (
                    <tr key={p.id} className="border-b border-ds-border">
                      <th scope="row" className="p-3 text-left font-medium">
                        {p.nombres} {p.apellidos}
                        <span className="block text-xs text-ds-text-secondary">@{p.usuario}</span>
                      </th>
                      <td className="whitespace-nowrap p-3 tabular-nums">
                        {p.mejorNota === null ? '—' : `${nota.format(p.mejorNota)} / 20`}
                      </td>
                      <td className="p-3 tabular-nums">{p.intentosUsados}</td>
                      <td className="p-3">
                        <StatusBadge activo={p.aprobado}>
                          {p.aprobado ? 'Aprobado' : 'No aprobado'}
                        </StatusBadge>
                      </td>
                      <td className="whitespace-nowrap p-3">
                        {p.completadoEn ? fecha.format(new Date(p.completadoEn)) : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {datos.paginas > 1 && (
            <div className="flex flex-wrap items-center justify-end gap-3">
              <Button
                variante="outline"
                disabled={cargando || datos.pagina <= 1}
                onClick={() => actualizar(datos.pagina - 1)}
              >
                Anterior
              </Button>
              <span className="text-sm">
                Página {datos.pagina} de {datos.paginas}
              </span>
              <Button
                variante="outline"
                disabled={cargando || datos.pagina >= datos.paginas}
                onClick={() => actualizar(datos.pagina + 1)}
              >
                Siguiente
              </Button>
            </div>
          )}
        </>
      )}
    </section>
  )
}
