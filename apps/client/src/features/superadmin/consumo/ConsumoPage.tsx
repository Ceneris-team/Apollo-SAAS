import { useEffect, useState } from 'react'
import { Building2, Coins, Database, Download } from 'lucide-react'
import type { ConsumoPlataformaDto } from '@apollo/shared/src/dtos/consumo-plataforma.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { DataPanel } from '../../../shared/components/ui/DataDisplay'
import { Alerta, Field } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import { consultarConsumo, descargarConsumoExcel } from './consumoApi'

const entero = new Intl.NumberFormat('es-PE')
const gb = new Intl.NumberFormat('es-PE', { minimumFractionDigits: 3, maximumFractionDigits: 3 })
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 4,
  maximumFractionDigits: 6,
})

function mesActual() {
  const partes = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Lima',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(new Date())
  const anio = partes.find((p) => p.type === 'year')?.value
  const mes = partes.find((p) => p.type === 'month')?.value
  return `${anio}-${mes}`
}

function Indicador({
  etiqueta,
  valor,
  icono,
}: {
  etiqueta: string
  valor: string
  icono: React.ReactNode
}) {
  return (
    <section className="flex min-w-0 items-center gap-3 rounded-ds-card bg-ds-surface p-4">
      <span className="grid size-11 shrink-0 place-items-center rounded-ds-control bg-ds-accent-subtle text-ds-accent">
        {icono}
      </span>
      <div className="min-w-0">
        <p className="text-[12px] font-medium text-ds-text-secondary">{etiqueta}</p>
        <p className="truncate text-[20px] font-semibold tabular-nums text-ds-text">{valor}</p>
      </div>
    </section>
  )
}

export function ConsumoPage() {
  const [mes, setMes] = useState(mesActual)
  const [datos, setDatos] = useState<ConsumoPlataformaDto | null>(null)
  const [cargando, setCargando] = useState(true)
  const [exportando, setExportando] = useState(false)
  const [errorCarga, setErrorCarga] = useState<string | null>(null)
  const [errorExportacion, setErrorExportacion] = useState<string | null>(null)
  const [intentoCarga, setIntentoCarga] = useState(0)

  useEffect(() => {
    let vigente = true
    setCargando(true)
    setErrorCarga(null)
    void consultarConsumo(mes).then(
      (resultado) => {
        if (!vigente) return
        setDatos(resultado)
        setCargando(false)
      },
      (fallo: Error) => {
        if (!vigente) return
        setDatos(null)
        setErrorCarga(fallo.message)
        setCargando(false)
      },
    )
    return () => {
      vigente = false
    }
  }, [mes, intentoCarga])

  async function exportar() {
    setErrorExportacion(null)
    setExportando(true)
    try {
      await descargarConsumoExcel(mes)
    } catch (fallo) {
      setErrorExportacion(
        fallo instanceof Error ? fallo.message : 'No se pudo exportar el consumo.',
      )
    } finally {
      setExportando(false)
    }
  }

  const empresas = datos?.empresas ?? []
  const totales = datos?.totales

  return (
    <AdminLayout rol="SUPERADMIN" modulo="Consumo">
      <div className="grid gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-[28px] font-bold tracking-[-0.025em] text-ds-text">
              Consumo de IA y almacenamiento
            </h1>
            <p className="mt-1 max-w-2xl text-[14px] text-ds-text-secondary">
              Consulta el uso mensual de IA por empresa. El almacenamiento corresponde al mes
              seleccionado y cuenta materiales no cancelados al cierre del mes.
            </p>
          </div>
          <Button onClick={() => void exportar()} disabled={exportando || cargando || !datos}>
            <Download aria-hidden />
            {exportando ? 'Preparando Excel…' : 'Exportar Excel'}
          </Button>
        </header>

        <div className="grid gap-4 sm:grid-cols-[minmax(12rem,18rem)_1fr] sm:items-end">
          <Field id="mes-consumo" label="Mes de consumo de IA">
            <input
              id="mes-consumo"
              type="month"
              value={mes}
              onChange={(event) => setMes(event.currentTarget.value)}
              className={claseControl}
            />
          </Field>
          {datos && (
            <p className="pb-2 text-[12px] text-ds-text-secondary">
              Almacenamiento consultado el{' '}
              {new Intl.DateTimeFormat('es-PE', {
                timeZone: 'America/Lima',
                dateStyle: 'short',
                timeStyle: 'medium',
              }).format(new Date(datos.almacenamientoConsultadoEn))}
            </p>
          )}
        </div>

        {errorCarga && (
          <div className="flex flex-wrap items-center gap-3">
            <Alerta>{errorCarga}</Alerta>
            <Button
              variante="secondary"
              onClick={() => {
                setDatos(null)
                setErrorCarga(null)
                setCargando(true)
                setIntentoCarga((valor) => valor + 1)
              }}
            >
              Reintentar
            </Button>
          </div>
        )}
        {errorExportacion && (
          <div className="flex flex-wrap items-center gap-3">
            <Alerta>{errorExportacion}</Alerta>
            <Button variante="secondary" disabled={exportando} onClick={() => void exportar()}>
              Reintentar
            </Button>
          </div>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <Indicador
            etiqueta="Tokens del mes"
            valor={cargando || !totales ? '—' : entero.format(totales.tokensTotales)}
            icono={<Building2 aria-hidden className="size-5" />}
          />
          <Indicador
            etiqueta="Costo estimado de IA"
            valor={cargando || !totales ? '—' : usd.format(totales.costoEstimadoUsd)}
            icono={<Coins aria-hidden className="size-5" />}
          />
          <Indicador
            etiqueta="Almacenamiento del mes"
            valor={cargando || !totales ? '—' : `${gb.format(totales.almacenamientoGb)} GB`}
            icono={<Database aria-hidden className="size-5" />}
          />
        </div>

        {!errorCarga && (
          <DataPanel titulo="Consumo por empresa" contador={`${empresas.length} empresas`}>
            <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto">
              <table aria-label="Consumo de IA y almacenamiento por empresa" className="w-full">
                <thead>
                  <tr className="border-y border-ds-border text-left text-[12px] text-ds-text-secondary">
                    <th scope="col" className="px-3 py-3 font-semibold">
                      Empresa
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Tokens entrada
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Tokens salida
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Caché lectura
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Caché escritura
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Tokens total
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Costo estimado
                    </th>
                    <th scope="col" className="px-3 py-3 text-right font-semibold">
                      Almacenamiento del mes
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {cargando ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-8 text-center text-sm text-ds-text-secondary"
                      >
                        Cargando consumo…
                      </td>
                    </tr>
                  ) : empresas.length === 0 ? (
                    <tr>
                      <td
                        colSpan={8}
                        className="px-3 py-8 text-center text-sm text-ds-text-secondary"
                      >
                        No hay empresas para mostrar.
                      </td>
                    </tr>
                  ) : (
                    empresas.map((empresa) => (
                      <tr
                        key={empresa.empresaId}
                        className="border-b border-ds-border text-[13px] text-ds-text last:border-0"
                      >
                        <th scope="row" className="px-3 py-3 text-left font-semibold">
                          <span className="block">{empresa.empresa}</span>
                          <span className="block text-[11px] font-normal text-ds-text-secondary">
                            RUC {empresa.ruc}
                          </span>
                        </th>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(empresa.tokensEntrada)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(empresa.tokensSalida)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(empresa.tokensCacheLectura)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(empresa.tokensCacheEscritura)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums">
                          {entero.format(empresa.tokensTotales)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {usd.format(empresa.costoEstimadoUsd)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {gb.format(empresa.almacenamientoGb)} GB
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {!cargando && totales && empresas.length > 0 && (
                  <tfoot>
                    <tr className="border-t-2 border-ds-border bg-ds-secondary text-[13px] font-bold text-ds-text">
                      <th scope="row" className="px-3 py-3 text-left">
                        Total
                      </th>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {entero.format(totales.tokensEntrada)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {entero.format(totales.tokensSalida)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {entero.format(totales.tokensCacheLectura)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {entero.format(totales.tokensCacheEscritura)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {entero.format(totales.tokensTotales)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {usd.format(totales.costoEstimadoUsd)}
                      </td>
                      <td className="px-3 py-3 text-right tabular-nums">
                        {gb.format(totales.almacenamientoGb)} GB
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </DataPanel>
        )}
      </div>
    </AdminLayout>
  )
}
