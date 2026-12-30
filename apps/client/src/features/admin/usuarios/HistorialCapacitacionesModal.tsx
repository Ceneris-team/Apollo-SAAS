import { useEffect, useState } from 'react'
import { BookOpen, Download, ExternalLink } from 'lucide-react'
import type { UsuarioListadoDto } from '@apollo/shared/src/dtos/usuario.dto'
import type { HistorialCapacitacionesDto } from '@apollo/shared/src/dtos/historial-capacitaciones.dto'
import { ETIQUETA_ESTADO_FORMACION } from '@apollo/shared/src/dtos/reporte-formacion.dto'
import { apiFetch } from '../../../shared/lib/sesion'
import { leerRespuesta } from '../../../shared/lib/respuestaApi'
import { Button } from '../../../shared/components/ui/Button'
import { Modal } from '../../../shared/components/ui/Modal'
import { Alerta } from '../../../shared/components/ui/Field'

const fecha = (valor: string | null) =>
  valor ? new Date(valor).toLocaleDateString('es-PE', { timeZone: 'America/Lima' }) : '—'

export function HistorialCapacitacionesModal({
  usuario,
  onCerrar,
}: {
  usuario: UsuarioListadoDto
  onCerrar: () => void
}) {
  const [historial, setHistorial] = useState<HistorialCapacitacionesDto | null>(null)
  const [error, setError] = useState('')
  const [descargando, setDescargando] = useState(false)
  const ruta = `/api/espacios/trabajadores/${usuario.id}/historial`

  useEffect(() => {
    let activo = true
    apiFetch(ruta)
      .then(leerRespuesta<HistorialCapacitacionesDto>)
      .then((datos) => {
        if (activo) setHistorial(datos)
      })
      .catch((e: unknown) => {
        if (activo) setError(e instanceof Error ? e.message : 'No se pudo cargar el historial.')
      })
    return () => {
      activo = false
    }
  }, [ruta])

  async function exportar() {
    setDescargando(true)
    setError('')
    try {
      const respuesta = await apiFetch(`${ruta}/pdf`)
      if (!respuesta.ok) throw new Error('No se pudo generar el PDF del historial.')
      const url = URL.createObjectURL(await respuesta.blob())
      const enlace = document.createElement('a')
      enlace.href = url
      enlace.download = `historial-capacitaciones-${usuario.id}.pdf`
      enlace.click()
      window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo exportar el historial.')
    } finally {
      setDescargando(false)
    }
  }

  return (
    <Modal
      abierto
      ancho={1200}
      titulo="Historial de capacitaciones"
      subtitulo={`${usuario.nombres} ${usuario.apellidos}`}
      onCerrar={onCerrar}
      footer={
        <div className="flex w-full flex-wrap justify-end gap-3">
          <Button variante="outline" onClick={onCerrar}>
            Cerrar
          </Button>
          <Button disabled={!historial || descargando} onClick={() => void exportar()}>
            <Download className="size-4" aria-hidden />{' '}
            {descargando ? 'Generando PDF…' : 'Exportar a PDF'}
          </Button>
        </div>
      }
    >
      {error && <Alerta>{error}</Alerta>}
      {!historial ? (
        !error && (
          <p role="status" className="py-5 text-ds-text-secondary">
            Cargando historial…
          </p>
        )
      ) : (
        <div className="space-y-4 pb-4">
          <p className="text-ds-text-secondary">
            {[historial.sede, historial.area, historial.puesto].filter(Boolean).join(' · ')}
          </p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              ['Capacitaciones', historial.capacitaciones.length],
              ['Aprobadas', historial.capacitaciones.filter((c) => c.estado === 'APROBADA').length],
              [
                'En progreso',
                historial.capacitaciones.filter((c) => c.estado === 'EN_CURSO').length,
              ],
              [
                'Certificados',
                historial.capacitaciones.reduce((total, c) => total + c.certificados.length, 0),
              ],
            ].map(([titulo, total]) => (
              <div key={titulo} className="rounded-lg border border-ds-border p-3">
                <p className="text-xs text-ds-text-secondary">{titulo}</p>
                <p className="mt-1 text-xl font-semibold">{total}</p>
              </div>
            ))}
          </div>
          {historial.capacitaciones.length === 0 ? (
            <div className="flex flex-col items-center gap-2 py-10 text-ds-text-secondary">
              <BookOpen aria-hidden className="size-6" />
              <p>El trabajador todavía no tiene capacitaciones registradas.</p>
            </div>
          ) : (
            <div className="overflow-x-auto rounded-lg border border-ds-border">
              <table className="w-full min-w-[850px] text-left text-sm">
                <thead className="bg-ds-input text-ds-text-secondary">
                  <tr>
                    {[
                      'Capacitación',
                      'Estado y avance',
                      'Nota /20',
                      'Intentos',
                      'Fechas',
                      'Certificados',
                    ].map((titulo) => (
                      <th key={titulo} scope="col" className="p-3 font-medium">
                        {titulo}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {historial.capacitaciones.map((curso) => (
                    <tr key={curso.id} className="border-t border-ds-border align-top">
                      <td className="p-3 font-medium">
                        {curso.titulo}
                        {(curso.aprobaciones?.length ?? 0) > 1 && (
                          <details className="mt-2 text-xs font-normal">
                            <summary className="cursor-pointer text-ds-accent">
                              Otras aprobaciones
                            </summary>
                            <ul className="mt-1 space-y-2">
                              {curso.aprobaciones?.slice(1).map((a) => (
                                <li key={a.aprobadoEn}>
                                  <strong>{a.titulo}</strong> · {fecha(a.aprobadoEn)}
                                  <p>Nota {a.nota === null ? '-' : `${a.nota}/20`}</p>
                                  {a.version && <p>Versión {a.version}</p>}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                      <td className="p-3">
                        <p>{ETIQUETA_ESTADO_FORMACION[curso.estado]}</p>
                        <progress
                          className="mt-2 h-2 w-20 accent-ds-accent"
                          value={curso.avance}
                          max={100}
                          aria-label={`Avance de ${curso.titulo}`}
                        />{' '}
                        <span className="text-xs">{curso.avance}%</span>
                      </td>
                      <td className="p-3 tabular-nums">{curso.nota ?? '—'}</td>
                      <td className="p-3 tabular-nums">
                        {curso.intentosUsados ?? '-'}/{curso.intentosMaximos ?? '-'}
                        {curso.evaluaciones.length > 0 && (
                          <details className="mt-2 text-xs">
                            <summary className="cursor-pointer text-ds-accent">
                              Ver evaluaciones ({curso.evaluaciones.length})
                            </summary>
                            <ul className="mt-1 space-y-1">
                              {curso.evaluaciones.map((e) => (
                                <li key={e.id}>
                                  {fecha(e.fecha)} · {e.nota === null ? 'Sin nota' : `${e.nota}/20`}
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </td>
                      <td className="space-y-1 p-3 text-xs whitespace-nowrap">
                        <p>Asignación: {fecha(curso.asignadaEn)}</p>
                        <p>Inicio: {fecha(curso.iniciadoEn)}</p>
                        <p>Fin: {fecha(curso.completadoEn)}</p>
                        <p>Aprobación: {fecha(curso.aprobadoEn)}</p>
                      </td>
                      <td className="p-3 text-xs">
                        {curso.certificados.length === 0
                          ? 'Sin certificado'
                          : curso.certificados.map((c) => (
                              <div
                                key={c.codigo}
                                className="mb-2 rounded-md border border-ds-border p-2 last:mb-0"
                              >
                                <p className="font-medium">
                                  {c.titulo} ·{' '}
                                  {c.vigente ? 'Vigente' : c.vencido ? 'Vencido' : 'Anterior'}
                                </p>
                                <p className="mt-1 text-ds-text-secondary">
                                  Nota {c.nota === null ? '—' : `${c.nota}/20`} · Aprobado{' '}
                                  {fecha(c.aprobadoEn)}
                                </p>
                                <p className="text-ds-text-secondary">
                                  Emitido {fecha(c.emitidoEn)}
                                </p>
                                <a
                                  className="mt-1 inline-flex items-center gap-1 text-ds-accent underline"
                                  href={`/certificados/${encodeURIComponent(c.codigo)}`}
                                  target="_blank"
                                  rel="noreferrer"
                                >
                                  Ver certificado <ExternalLink aria-hidden className="size-3" />
                                </a>
                              </div>
                            ))}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
