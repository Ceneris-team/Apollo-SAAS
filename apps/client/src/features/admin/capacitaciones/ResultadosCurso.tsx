import { useState } from 'react'
import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { RefreshCw } from 'lucide-react'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Pastilla, StatusBadge } from '../../../shared/components/ui/DataDisplay'
import { Alerta } from '../../../shared/components/ui/Field'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import ConfiguracionCurso from './RevisionCursoPage'
import { resultadosCursoConsulta, revisionCursoConsulta } from './revisionCursoConsultas'
import { revisionCursoApi } from './revisionCursoApi'

const nota = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })
const fecha = new Intl.DateTimeFormat('es-PE', {
  dateStyle: 'medium',
  timeStyle: 'short',
  timeZone: 'America/Lima',
})

export function GestionCursoPage({
  cursoId,
  rol,
  seccion,
}: {
  cursoId: string
  rol: 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR'
  seccion: 'resultados' | 'revision'
}) {
  const { data, error, isPending } = useQuery(revisionCursoConsulta(cursoId))
  const curso = data?.curso
  const esConfiguracion = seccion === 'revision'

  return (
    <AdminLayout rol={rol} modulo="Capacitaciones">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual={seccion}
        titulo={curso?.titulo ?? 'Capacitación'}
        descripcion={
          esConfiguracion
            ? rol === 'SUPERVISOR'
              ? 'Envía la capacitación a revisión y sigue su estado.'
              : 'Gestiona la publicación, el reproductor, las firmas y las asignaciones.'
            : 'Consulta las evaluaciones registradas y las mejores notas del curso.'
        }
      />
      {esConfiguracion ? (
        <ConfiguracionCurso
          key={cursoId}
          cursoId={cursoId}
          administrador={rol === 'ADMINISTRADOR_EMPRESA'}
        />
      ) : (
        <>
          {error && <Alerta>{error.message}</Alerta>}
          {isPending && <CargaResultados />}
          {curso && (curso.estado === 'PUBLISHED' || data?.publicadaEn) && (
            <ResultadosCurso
              key={cursoId}
              cursoId={cursoId}
              administrador={rol === 'ADMINISTRADOR_EMPRESA'}
            />
          )}
          {curso && curso.estado !== 'PUBLISHED' && !data?.publicadaEn && (
            <p>Los resultados estarán disponibles cuando se publique el curso.</p>
          )}
        </>
      )}
    </AdminLayout>
  )
}

export function ResultadosCurso({
  cursoId,
  administrador = false,
}: {
  cursoId: string
  administrador?: boolean
}) {
  const [pagina, setPagina] = useState(1)
  const [paraReemitir, setParaReemitir] = useState<{ id: string; nombre: string }>()
  const [reemitiendo, setReemitiendo] = useState(false)
  const [errorReemision, setErrorReemision] = useState('')
  const [emision, setEmision] = useState<{ codigo: string; reemitido: boolean }>()
  const {
    data: datos,
    error,
    isPending,
    isFetching: cargando,
    refetch,
  } = useQuery({
    ...resultadosCursoConsulta(cursoId, pagina),
    placeholderData: keepPreviousData,
  })

  async function reemitir() {
    if (!paraReemitir || reemitiendo) return
    setErrorReemision('')
    setReemitiendo(true)
    try {
      const resultado = await revisionCursoApi<{ codigo: string; reemitido: boolean }>(
        cursoId,
        `intentos/${paraReemitir.id}/reemitir-certificado`,
        'POST',
      )
      setEmision(resultado)
      setParaReemitir(undefined)
      void refetch()
    } catch (fallo) {
      setErrorReemision(
        fallo instanceof Error ? fallo.message : 'No se pudo reemitir el certificado.',
      )
    } finally {
      setReemitiendo(false)
    }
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
        <Button variante="outline" cargando={cargando} onClick={() => void refetch()}>
          <RefreshCw /> Actualizar
        </Button>
      </header>
      {error && <Alerta>{error.message}</Alerta>}
      {emision && (
        <p role="status" className="text-sm">
          {emision.reemitido
            ? 'Certificado reemitido con las firmas del curso.'
            : 'El certificado ya tiene las firmas vigentes.'}{' '}
          <a className="underline" href={`/certificados/${emision.codigo}/documento`}>
            Ver certificado
          </a>
        </p>
      )}
      {isPending && <CargaResultados />}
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
                    {administrador && (
                      <th scope="col" className="p-3">
                        Certificado
                      </th>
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
                      {administrador && (
                        <td className="p-3">
                          {p.aprobado && p.certificadoCodigo ? (
                            <Button
                              variante="outline"
                              onClick={() => {
                                setErrorReemision('')
                                setParaReemitir({ id: p.id, nombre: `${p.nombres} ${p.apellidos}` })
                              }}
                            >
                              Reemitir certificado
                            </Button>
                          ) : p.certificadoRetenido ? (
                            <Pastilla tono="aviso">Retenido</Pastilla>
                          ) : (
                            '—'
                          )}
                        </td>
                      )}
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
                onClick={() => setPagina(datos.pagina - 1)}
              >
                Anterior
              </Button>
              <span className="text-sm">
                Página {datos.pagina} de {datos.paginas}
              </span>
              <Button
                variante="outline"
                disabled={cargando || datos.pagina >= datos.paginas}
                onClick={() => setPagina(datos.pagina + 1)}
              >
                Siguiente
              </Button>
            </div>
          )}
        </>
      )}
      <ConfirmDialog
        abierto={!!paraReemitir}
        titulo="Reemitir certificado"
        textoConfirmar="Reemitir"
        cargando={reemitiendo}
        error={errorReemision}
        onConfirmar={() => void reemitir()}
        onCerrar={() => setParaReemitir(undefined)}
      >
        <p>
          Se emitirá un certificado para {paraReemitir?.nombre} con las firmas actuales y un nuevo
          código de verificación. El anterior quedará disponible como reemplazado.
        </p>
      </ConfirmDialog>
    </section>
  )
}

function CargaResultados() {
  return (
    <div
      role="status"
      aria-label="Cargando resultados"
      className="grid grid-cols-2 gap-3 motion-safe:animate-pulse lg:grid-cols-4"
    >
      {['evaluados', 'aprobados', 'no-aprobados', 'promedio'].map((id) => (
        <span key={id} aria-hidden className="h-20 rounded-ds-control bg-ds-secondary" />
      ))}
    </div>
  )
}
