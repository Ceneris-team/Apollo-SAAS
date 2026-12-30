import { useEffect, useState } from 'react'
import { Coins, Cpu, Zap } from 'lucide-react'
import type { ConsumoIaCapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Alerta } from '../../../shared/components/ui/Field'
import { DataPanel } from '../../../shared/components/ui/DataDisplay'
import { Button } from '../../../shared/components/ui/Button'
import { apiFetch, obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'

const entero = new Intl.NumberFormat('es-PE')
const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  minimumFractionDigits: 4,
  maximumFractionDigits: 6,
})
const fechaPeru = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  dateStyle: 'short',
  timeStyle: 'medium',
})

const operacionNombre: Record<string, string> = {
  GENERAR_PAQUETE_CAPACITACION: 'Generar paquete',
  GENERAR_CAPSULAS: 'Generar cápsulas',
  GENERAR_PREGUNTAS: 'Generar preguntas',
  REGENERAR_PREGUNTA: 'Regenerar pregunta',
  GENERAR_ESCENARIO: 'Generar escenario',
  SUGERIR_PROPUESTA: 'Sugerir propuesta',
}

async function leer<T>(response: Response): Promise<T> {
  const body = await response.json().catch(() => null)
  if (!response.ok)
    throw new Error(
      Array.isArray(body?.message)
        ? body.message.join('. ')
        : body?.message || 'No se pudo cargar el consumo de IA.',
    )
  return body as T
}

export function ConsumoIaPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const rol = sesion?.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA' | undefined
  const [datos, setDatos] = useState<ConsumoIaCapacitacionDto | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [intento, setIntento] = useState(0)

  useEffect(() => {
    let vigente = true
    setCargando(true)
    setError('')
    void apiFetch(`/api/capacitaciones/${cursoId}/consumo-ia`)
      .then(leer<ConsumoIaCapacitacionDto>)
      .then((resultado) => {
        if (vigente) setDatos(resultado)
      })
      .catch((fallo) => {
        if (vigente) {
          setDatos(null)
          setError(fallo instanceof Error ? fallo.message : 'No se pudo cargar el consumo de IA.')
        }
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })
    return () => {
      vigente = false
    }
  }, [cursoId, intento])

  if (!rol) return null

  return (
    <AdminLayout rol={rol} modulo="Consumo de IA">
      <CabeceraCapacitacion
        rol={rol}
        cursoId={cursoId}
        actual="consumo"
        titulo={datos?.capacitacion.titulo ?? 'Consumo de IA'}
        descripcion="Tokens y costo estimado de las llamadas de IA asociadas a esta capacitación."
      />
      {error && (
        <Alerta>
          <span>{error}</span>
          <Button
            variante="secondary"
            className="ml-3"
            onClick={() => {
              setError('')
              setCargando(true)
              setIntento((valor) => valor + 1)
            }}
          >
            Reintentar
          </Button>
        </Alerta>
      )}
      {cargando ? (
        <p role="status" className="text-sm text-ds-text-secondary">
          Cargando consumo de IA…
        </p>
      ) : datos ? (
        <div className="grid gap-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <section className="flex items-center gap-3 rounded-ds-card bg-ds-surface p-4">
              <Cpu className="size-5 text-ds-accent" aria-hidden />
              <div>
                <p className="text-xs text-ds-text-secondary">Llamadas</p>
                <p className="text-xl font-semibold">{entero.format(datos.totales.llamadas)}</p>
              </div>
            </section>
            <section className="flex items-center gap-3 rounded-ds-card bg-ds-surface p-4">
              <Zap className="size-5 text-ds-accent" aria-hidden />
              <div>
                <p className="text-xs text-ds-text-secondary">Tokens totales</p>
                <p className="text-xl font-semibold">
                  {entero.format(datos.totales.tokensTotales)}
                </p>
              </div>
            </section>
            <section className="flex items-center gap-3 rounded-ds-card bg-ds-surface p-4">
              <Coins className="size-5 text-ds-accent" aria-hidden />
              <div>
                <p className="text-xs text-ds-text-secondary">Costo estimado</p>
                <p className="text-xl font-semibold">
                  {usd.format(datos.totales.costoEstimadoUsd)}
                </p>
              </div>
            </section>
          </div>
          <DataPanel titulo="Generaciones" contador={`${datos.generaciones.length} llamadas`}>
            {datos.generaciones.length === 0 ? (
              <p className="px-4 py-8 text-center text-sm text-ds-text-secondary">
                Esta capacitación todavía no tiene consumo de IA registrado.
              </p>
            ) : (
              <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto">
                <table aria-label="Consumo de IA de la capacitación" className="w-full">
                  <thead>
                    <tr className="border-y border-ds-border text-left text-xs text-ds-text-secondary">
                      <th className="px-3 py-3">Operación</th>
                      <th className="px-3 py-3">Modelo</th>
                      <th className="px-3 py-3 text-right">Entrada</th>
                      <th className="px-3 py-3 text-right">Salida</th>
                      <th className="px-3 py-3 text-right">Caché lectura</th>
                      <th className="px-3 py-3 text-right">Caché escritura</th>
                      <th className="px-3 py-3 text-right">Total</th>
                      <th className="px-3 py-3 text-right">Costo USD</th>
                      <th className="px-3 py-3 text-right">Fecha</th>
                    </tr>
                  </thead>
                  <tbody>
                    {datos.generaciones.map((uso) => (
                      <tr key={uso.id} className="border-b border-ds-border text-sm last:border-0">
                        <td className="px-3 py-3">
                          <span className="block font-semibold">
                            {operacionNombre[uso.operacion] ?? uso.operacion}
                          </span>
                          {uso.generacionId && (
                            <span className="block text-xs text-ds-text-secondary">
                              Generación {uso.generacionId.slice(0, 8)}
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-3">
                          <span className="block">{uso.modelo}</span>
                          <span className="block text-xs text-ds-text-secondary">
                            {uso.proveedor}
                          </span>
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(uso.tokensEntrada)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(uso.tokensSalida)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(uso.tokensCacheLectura)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {entero.format(uso.tokensCacheEscritura)}
                        </td>
                        <td className="px-3 py-3 text-right font-semibold tabular-nums">
                          {entero.format(uso.tokensTotales)}
                        </td>
                        <td className="px-3 py-3 text-right tabular-nums">
                          {usd.format(uso.costoEstimadoUsd)}
                        </td>
                        <td className="px-3 py-3 text-right whitespace-nowrap text-ds-text-secondary">
                          {fechaPeru.format(new Date(uso.creadoEn))}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </DataPanel>
        </div>
      ) : null}
    </AdminLayout>
  )
}
