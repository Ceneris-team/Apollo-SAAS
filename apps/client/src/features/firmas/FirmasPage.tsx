import { useState } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Plus } from 'lucide-react'
import type { FirmaCertificadoDto } from '@apollo/shared/src/dtos/firmas.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import { ConfirmDialog } from '../../shared/components/ui/Dialogs'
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
        <header className="space-y-1">
          <h1 className="text-2xl font-semibold">Firmas</h1>
          <p className="text-sm text-ds-text-secondary">
            Guarda firmas y reutilízalas en los certificados de los cursos.
          </p>
        </header>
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
    <section className="grid gap-4" aria-label="Firmas guardadas">
      <Button className="w-fit" disabled={!firmas} onClick={() => setEdicion({ modo: 'crear' })}>
        <Plus /> Nueva firma
      </Button>
      {isPending && <p role="status">Cargando firmas…</p>}
      {error && (
        <ErrorCargaFirmas
          error={error}
          cargando={isFetching}
          reintentar={() => void refetch()}
          hayDatos={Boolean(firmas?.length)}
        />
      )}
      {!error && firmas?.length === 0 && <p>La empresa aún no tiene firmas registradas.</p>}
      {Boolean(firmas?.length) && (
        <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {firmas?.map((firma) => (
            <li key={firma.id} className="grid gap-3 rounded-ds-card border border-ds-border p-4">
              <img
                className="h-20 w-full rounded-ds-control bg-white object-contain p-1"
                src={imagenFirmaUrl(firma.id, empresaId, dataUpdatedAt)}
                alt={`Firma de ${firma.nombre}`}
                loading="lazy"
              />
              <div className="min-w-0 break-words">
                <h2 className="font-semibold">{firma.nombre}</h2>
                {firma.cargo && <p className="text-sm text-ds-text-secondary">{firma.cargo}</p>}
                <p className="text-sm text-ds-text-secondary">
                  {firma.cursos} {firma.cursos === 1 ? 'curso' : 'cursos'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Button
                  variante="outline"
                  onClick={() =>
                    setEdicion({
                      modo: 'editar',
                      firma,
                      imagenActual: imagenFirmaUrl(firma.id, empresaId, dataUpdatedAt),
                    })
                  }
                >
                  Editar
                </Button>
                <Button
                  variante="outline"
                  onClick={() => {
                    setErrorEliminar('')
                    setParaEliminar(firma)
                  }}
                >
                  Eliminar
                </Button>
              </div>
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
            void cliente.invalidateQueries({ queryKey: consulta.queryKey })
            notify.success('Firma guardada')
          }}
        />
      )}
      <ConfirmDialog
        abierto={!!paraEliminar}
        titulo="Eliminar firma"
        textoConfirmar="Eliminar"
        cargando={eliminando}
        error={errorEliminar || undefined}
        onCerrar={() => {
          if (!eliminando) setParaEliminar(undefined)
        }}
        onConfirmar={() => void eliminar()}
      >
        <p>{paraEliminar?.nombre}</p>
        {Boolean(paraEliminar?.cursos) && (
          <p>Para eliminarla, retírala primero de los cursos que la usan.</p>
        )}
      </ConfirmDialog>
    </section>
  )
}
