import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus, Signature } from 'lucide-react'
import { MAX_FIRMAS_CERTIFICADO } from '@apollo/schemas'
import type { FirmaCertificadoDto } from '@apollo/shared/src/dtos/firmas.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import { DataPanel, EmptyState, PageHeader } from '../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../shared/components/ui/Dialogs'
import { abrirEnAplicacion } from '../../shared/lib/navegacion'
import { notify } from '../../shared/lib/toast'
import { ErrorCargaFirmas } from './ErrorCargaFirmas'
import { FirmaModal } from './FirmaModal'
import {
  eliminarFirma,
  empresasParaFirmasConsulta,
  ErrorFirmas,
  firmasConsulta,
  guardarFirma,
  imagenFirmaUrl,
} from './firmasApi'
import type { EdicionFirma } from './firmas.types'

const campo = 'rounded-ds-control border border-ds-border bg-ds-bg p-2'

export function FirmasPage({ rol }: { rol: 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA' }) {
  const plataforma = rol === 'SUPERADMIN'
  const [empresaId, setEmpresaId] = useState('')
  const empresas = useQuery({
    ...empresasParaFirmasConsulta(),
    enabled: plataforma,
  })

  return (
    <AdminLayout rol={rol} modulo="Firmas">
      <div className="grid gap-5">
        <PageHeader
          titulo="Firmas"
          descripcion={`Registra firmantes en el catálogo de la empresa y asigna hasta ${MAX_FIRMAS_CERTIFICADO} a cada capacitación.`}
          accion={
            !plataforma && (
              <Button asChild variante="outline">
                <a href="/admin/certificado" onClick={abrirEnAplicacion}>
                  Firmas predeterminadas
                </a>
              </Button>
            )
          }
        />
        {plataforma && (
          <label className="grid w-full max-w-sm gap-1 text-sm font-medium">
            Empresa
            <select
              className={campo}
              value={empresaId}
              onChange={(e) => setEmpresaId(e.target.value)}
              disabled={empresas.isPending}
            >
              <option value="">
                {empresas.isPending ? 'Cargando empresas…' : 'Selecciona una empresa'}
              </option>
              {empresas.data?.map((empresa) => (
                <option key={empresa.id} value={empresa.id}>
                  {empresa.razonSocial}
                </option>
              ))}
            </select>
          </label>
        )}
        {plataforma && empresas.error && (
          <ErrorCargaFirmas
            error={empresas.error}
            cargando={empresas.isFetching}
            reintentar={() => void empresas.refetch()}
          />
        )}
        {(!plataforma || empresaId) && (
          <Catalogo key={empresaId} empresaId={empresaId || undefined} />
        )}
      </div>
    </AdminLayout>
  )
}

function Catalogo({ empresaId }: { empresaId?: string }) {
  const cliente = useQueryClient()
  const consulta = firmasConsulta(empresaId)
  const { data, isPending, isFetching, error, dataUpdatedAt, refetch } = useQuery(consulta)
  const firmas = !error || (error instanceof ErrorFirmas && error.temporal) ? data : undefined
  const [edicion, setEdicion] = useState<EdicionFirma>()
  const [paraEliminar, setParaEliminar] = useState<FirmaCertificadoDto>()
  const [eliminando, setEliminando] = useState(false)
  const [errorEliminar, setErrorEliminar] = useState('')

  async function eliminar() {
    if (!paraEliminar) return
    setEliminando(true)
    setErrorEliminar('')
    try {
      await eliminarFirma(paraEliminar.id, empresaId)
      await cliente.invalidateQueries({ queryKey: consulta.queryKey })
      setParaEliminar(undefined)
      notify.success('Firma eliminada')
    } catch (fallo) {
      setErrorEliminar(fallo instanceof Error ? fallo.message : 'No se pudo eliminar la firma.')
    } finally {
      setEliminando(false)
    }
  }

  return (
    <DataPanel
      titulo="Catálogo de firmantes"
      contador={firmas && `${firmas.length} ${firmas.length === 1 ? 'firmante' : 'firmantes'}`}
      toolbar={
        <Button disabled={!firmas} onClick={() => setEdicion({ modo: 'crear' })}>
          <Plus aria-hidden /> Nueva firma
        </Button>
      }
    >
      <div className="px-6 pb-6">
        {isPending && <p role="status">Cargando firmas…</p>}
        {error && (
          <ErrorCargaFirmas
            error={error}
            cargando={isFetching}
            reintentar={() => void refetch()}
            hayDatos={Boolean(firmas?.length)}
          />
        )}
        {!error && firmas?.length === 0 && (
          <EmptyState
            icono={<Signature />}
            titulo="Aún no hay firmantes"
            descripcion="Registra una firma para seleccionarla como predeterminada de la empresa o asignarla a un curso."
          />
        )}
        {Boolean(firmas?.length) && (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {firmas?.map((firma) => (
              <li
                key={firma.id}
                className="grid min-w-0 content-start gap-3 rounded-ds-card border border-ds-border p-4"
              >
                {!firma.sinImagen && (
                  <img
                    className="h-20 w-full rounded-ds-control bg-white object-contain p-1"
                    src={imagenFirmaUrl(firma.id, empresaId, dataUpdatedAt)}
                    alt={`Firma de ${firma.nombre}`}
                    loading="lazy"
                  />
                )}
                <div className="min-w-0 break-words">
                  <h2 className="font-semibold">{firma.nombre}</h2>
                  {firma.cargo.trim() && (
                    <p className="text-sm text-ds-text-secondary">{firma.cargo}</p>
                  )}
                  {(!firma.cargo.trim() || firma.sinImagen) && (
                    <p className="text-sm text-ds-warning">
                      Completa el cargo y la imagen para usar esta firma.
                    </p>
                  )}
                  {firma.predeterminada && (
                    <p className="text-sm text-ds-text-secondary">Predeterminada de la empresa</p>
                  )}
                  <p className="text-sm text-ds-text-secondary">
                    {firma.cursos === 0
                      ? 'Sin cursos asignados'
                      : `En uso en ${firma.cursos} ${firma.cursos === 1 ? 'curso' : 'cursos'}`}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    variante="outline"
                    aria-label={`Editar firma de ${firma.nombre}`}
                    onClick={() =>
                      setEdicion({
                        modo: 'editar',
                        firma,
                        imagenActual: firma.sinImagen
                          ? undefined
                          : imagenFirmaUrl(firma.id, empresaId, dataUpdatedAt),
                      })
                    }
                  >
                    Editar
                  </Button>
                  <Button
                    variante="outline"
                    aria-label={`Eliminar firma de ${firma.nombre}`}
                    disabled={firma.cursos > 0 || firma.predeterminada}
                    aria-describedby={
                      firma.cursos > 0 || firma.predeterminada ? `en-uso-${firma.id}` : undefined
                    }
                    onClick={() => {
                      setErrorEliminar('')
                      setParaEliminar(firma)
                    }}
                  >
                    Eliminar
                  </Button>
                </div>
                {(firma.cursos > 0 || firma.predeterminada) && (
                  <p id={`en-uso-${firma.id}`} className="text-xs text-ds-text-secondary">
                    {firma.predeterminada
                      ? 'Retira esta firma de las asignaciones antes de eliminarla.'
                      : 'Retírala de esos cursos para eliminarla.'}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        {edicion && (
          <FirmaModal
            edicion={edicion}
            onCerrar={() => setEdicion(undefined)}
            onGuardar={async (datos) => {
              await guardarFirma(datos, empresaId)
              await cliente.invalidateQueries({ queryKey: consulta.queryKey })
              notify.success('Firma guardada')
            }}
          />
        )}
        <ConfirmDialog
          abierto={!!paraEliminar}
          titulo="Eliminar firma"
          textoConfirmar="Eliminar"
          destructiva
          cargando={eliminando}
          error={errorEliminar || undefined}
          onCerrar={() => {
            if (!eliminando) setParaEliminar(undefined)
          }}
          onConfirmar={() => void eliminar()}
        >
          <p>La firma de {paraEliminar?.nombre} se retirará del catálogo.</p>
        </ConfirmDialog>
      </div>
    </DataPanel>
  )
}
