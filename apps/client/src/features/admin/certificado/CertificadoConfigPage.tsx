import { useEffect, useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ExternalLink, RefreshCw } from 'lucide-react'
import { MAX_FIRMAS_CERTIFICADO } from '@apollo/schemas'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { DataPanel, PageHeader } from '../../../shared/components/ui/DataDisplay'
import { Alerta, Select } from '../../../shared/components/ui/Field'
import { abrirEnAplicacion } from '../../../shared/lib/navegacion'
import { notify } from '../../../shared/lib/toast'
import { ErrorCargaFirmas } from '../../firmas/ErrorCargaFirmas'
import { firmasConsulta, imagenFirmaUrl } from '../../firmas/firmasApi'
import { firmaConfigurable } from '../../firmas/firmas.types'
import { guardarFirmantes, listarFirmantes, vistaPrevia } from './certificadoApi'

export function CertificadoConfigPage() {
  const cliente = useQueryClient()
  const consultaCatalogo = firmasConsulta()
  const catalogo = useQuery(consultaCatalogo)
  const firmas = catalogo.data
  const claveFirmantes = [...consultaCatalogo.queryKey, 'predeterminadas']
  const configuracion = useQuery({ queryKey: claveFirmantes, queryFn: listarFirmantes })
  const previa = useQuery({
    queryKey: [...consultaCatalogo.queryKey, 'vista-previa-certificado'],
    queryFn: vistaPrevia,
  })
  const [urlPrevia, setUrlPrevia] = useState<string>()
  const [borrador, setBorrador] = useState<string[] | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [errorGuardar, setErrorGuardar] = useState('')
  const guardadas = configuracion.data?.firmaIds ?? []
  const seleccion = borrador ?? guardadas
  const seleccionLimpia = seleccion.filter(Boolean)
  const hayCambios = JSON.stringify(seleccionLimpia) !== JSON.stringify(guardadas)
  const incompletas = seleccionLimpia.some(
    (id) => !firmas?.some((firma) => firma.id === id && firmaConfigurable(firma)),
  )
  const errorCarga = configuracion.error ?? catalogo.error

  useEffect(() => {
    if (!previa.data) return
    const url = URL.createObjectURL(previa.data)
    setUrlPrevia(url)
    return () => URL.revokeObjectURL(url)
  }, [previa.data])

  async function guardar() {
    if (!hayCambios || incompletas || guardando) return
    setGuardando(true)
    setErrorGuardar('')
    try {
      const resultado = await guardarFirmantes(seleccionLimpia)
      await cliente.cancelQueries({ queryKey: claveFirmantes })
      cliente.setQueryData(claveFirmantes, resultado)
      void cliente.invalidateQueries({ queryKey: consultaCatalogo.queryKey, exact: true })
      setBorrador(null)
      notify.success('Firmantes guardados', 'Los próximos certificados usarán esta selección.')
      void previa.refetch()
    } catch (causa) {
      setErrorGuardar(
        causa instanceof Error ? causa.message : 'No se pudieron guardar los firmantes.',
      )
    } finally {
      setGuardando(false)
    }
  }

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Certificado">
      <PageHeader
        titulo="Certificado"
        descripcion="Elige las firmas predeterminadas para los cursos que no tienen firmas propias."
        accion={
          <Button asChild variante="outline">
            <a href="/admin/firmas" onClick={abrirEnAplicacion}>
              Catálogo de firmantes
            </a>
          </Button>
        }
      />
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <DataPanel
          titulo="Firmantes predeterminados"
          contador={`${seleccionLimpia.length} de ${MAX_FIRMAS_CERTIFICADO}`}
          pie={
            <>
              {hayCambios && (
                <Button variante="ghost" disabled={guardando} onClick={() => setBorrador(null)}>
                  Descartar
                </Button>
              )}
              <Button
                onClick={() => void guardar()}
                cargando={guardando}
                disabled={!hayCambios || incompletas}
              >
                Guardar cambios
              </Button>
            </>
          }
        >
          <div className="grid gap-4 px-6 pb-6 pt-4">
            {errorGuardar && <Alerta>{errorGuardar}</Alerta>}
            {errorCarga && (
              <ErrorCargaFirmas
                error={errorCarga}
                cargando={configuracion.isFetching || catalogo.isFetching}
                hayDatos={Boolean(catalogo.data && configuracion.data)}
                reintentar={() => {
                  void configuracion.refetch()
                  void catalogo.refetch()
                }}
              />
            )}
            {!errorCarga && (!catalogo.data || !configuracion.data) && (
              <p role="status">Cargando firmantes…</p>
            )}
            {firmas && configuracion.data && (
              <>
                {firmas.length === 0 && (
                  <p className="text-sm text-ds-text-secondary">
                    Registra un firmante en el catálogo para seleccionarlo aquí.
                  </p>
                )}
                {Array.from({ length: MAX_FIRMAS_CERTIFICADO }, (_, indice) => {
                  const asignada = firmas.find(({ id }) => id === seleccion[indice])
                  return (
                    <div key={indice} className="flex flex-wrap items-end gap-3">
                      <label className="grid min-w-36 flex-1 gap-1 text-sm font-medium">
                        Firmante {indice + 1}
                        <Select
                          value={seleccion[indice] ?? ''}
                          disabled={guardando}
                          onChange={(evento) => {
                            const siguiente = [...seleccion]
                            siguiente[indice] = evento.target.value
                            setBorrador(siguiente)
                            setErrorGuardar('')
                          }}
                        >
                          <option value="">Sin firma</option>
                          {firmas
                            .filter(({ id }) => id === seleccion[indice] || !seleccion.includes(id))
                            .map((firma) => (
                              <option
                                key={firma.id}
                                value={firma.id}
                                disabled={!firmaConfigurable(firma)}
                              >
                                {firma.nombre}
                                {firma.cargo ? ` · ${firma.cargo}` : ''}
                              </option>
                            ))}
                        </Select>
                      </label>
                      {asignada && !asignada.sinImagen && (
                        <img
                          src={imagenFirmaUrl(asignada.id, undefined, catalogo.dataUpdatedAt)}
                          alt={`Firma de ${asignada.nombre}`}
                          className="h-10 w-20 rounded-ds-control border border-ds-border bg-white object-contain p-1"
                        />
                      )}
                    </div>
                  )
                })}
                {incompletas && (
                  <Alerta>
                    Completa el cargo y la imagen en el catálogo o quita la selección.
                  </Alerta>
                )}
              </>
            )}
          </div>
        </DataPanel>

        <DataPanel
          titulo="Vista previa"
          contador="Con los firmantes guardados y datos de ejemplo"
          pie={
            <>
              <Button
                variante="ghost"
                cargando={previa.isFetching}
                onClick={() => void previa.refetch()}
              >
                <RefreshCw aria-hidden />
                {previa.data ? 'Actualizar' : 'Generar vista previa'}
              </Button>
              {urlPrevia && (
                <a
                  href={urlPrevia}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ds-accent underline"
                >
                  <ExternalLink aria-hidden className="size-4" />
                  Abrir en otra pestaña
                </a>
              )}
            </>
          }
        >
          <div className="px-6 pb-6 pt-4">
            {previa.error && <Alerta>{previa.error.message}</Alerta>}
            {previa.isPending && <p role="status">Generando vista previa…</p>}
            {urlPrevia && (
              <iframe
                title="Vista previa del certificado"
                src={`${urlPrevia}#toolbar=0&navpanes=0&view=Fit`}
                className="aspect-[1.414] w-full rounded-ds-control border border-ds-border bg-white"
              />
            )}
          </div>
        </DataPanel>
      </div>
    </AdminLayout>
  )
}
