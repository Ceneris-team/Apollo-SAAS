import { useCallback, useEffect, useState } from 'react'
import { CalendarClock, CheckCircle2, Info, Mail, MailWarning } from 'lucide-react'
import { ETIQUETA_ESTADO_FORMACION } from '@apollo/shared/src/dtos/reporte-formacion.dto'
import type {
  EstadoEnvioResumenSemanal,
  RespuestaHistorialResumenSemanalDto,
} from '@apollo/shared/src/dtos/resumen-semanal.dto'
import { Button } from '../../shared/components/ui/Button'
import {
  DataPanel,
  DataTable,
  EmptyState,
  Pastilla,
  type TonoPastilla,
} from '../../shared/components/ui/DataDisplay'
import { Alerta } from '../../shared/components/ui/Field'
import { claseCelda, claseFila } from '../../shared/components/ui/estilos'
import { mensajeDeFallo } from '../../shared/lib/respuestaApi'
import { obtenerResumenSemanalApi } from './resumenSemanalApi'

const formateadorFechaPeru = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

function formatearFechaHoraPeru(iso: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return iso
  return formateadorFechaPeru.format(fecha)
}

function formatearFechaLimite(iso: string | null): string {
  if (!iso) return 'Sin fecha límite'
  const [anio, mes, dia] = iso.split('-')
  return `${dia}/${mes}/${anio}`
}

function tonoEstadoEnvio(estado: EstadoEnvioResumenSemanal): TonoPastilla {
  switch (estado) {
    case 'ACEPTADO_PROVEEDOR':
      return 'exito'
    case 'SIN_CORREO_VALIDO':
    case 'SIN_ALCANCE':
      return 'aviso'
    case 'FALLIDO':
      return 'peligro'
  }
}

export function ResumenSemanalPanel({ rol }: { rol: 'ADMINISTRADOR_EMPRESA' | 'SUPERVISOR' }) {
  const [datos, setDatos] = useState<RespuestaHistorialResumenSemanalDto | null>(null)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const cargar = useCallback(async (signal?: AbortSignal) => {
    setCargando(true)
    setError(null)
    try {
      const respuesta = await obtenerResumenSemanalApi(signal)
      if (!signal?.aborted) setDatos(respuesta)
    } catch (fallo) {
      if (!signal?.aborted) {
        setError(mensajeDeFallo(fallo, 'No se pudo cargar el seguimiento del resumen semanal.'))
      }
    } finally {
      if (!signal?.aborted) setCargando(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void cargar(controller.signal)
    return () => controller.abort()
  }, [cargar])

  const esSupervisor = rol === 'SUPERVISOR'
  const items = datos?.items ?? []
  const vistaPrevia = datos?.vistaPrevia ?? null
  const programacion = datos?.programacion

  const columnas = esSupervisor
    ? [
        { titulo: 'Periodo' },
        { titulo: 'Correo destino' },
        { titulo: 'Pendientes' },
        { titulo: 'Estado de envío' },
        { titulo: 'Procesado' },
      ]
    : [
        { titulo: 'Periodo' },
        { titulo: 'Supervisor' },
        { titulo: 'Correo destino' },
        { titulo: 'Pendientes' },
        { titulo: 'Estado de envío' },
        { titulo: 'Detalle' },
      ]

  const contador = cargando
    ? 'Consultando envíos…'
    : items.length === 1
      ? '1 envío registrado'
      : `${items.length} envíos registrados`

  return (
    <div className="space-y-4">
      <DataPanel
        titulo={
          esSupervisor
            ? 'Resumen semanal por correo'
            : 'Seguimiento de resúmenes semanales a supervisores'
        }
        contador={contador}
        toolbar={
          <div className="space-y-3">
            {programacion && (
              <div className="flex flex-wrap items-center gap-2 text-[13px] text-ds-text-secondary">
                <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-ds-canvas px-3 py-1 font-medium text-ds-text">
                  <CalendarClock aria-hidden className="size-4 text-ds-accent" />
                  <span>
                    Envío automático: {programacion.diaSemana} · {programacion.hora} (hora de Perú)
                  </span>
                </span>
                <span className="text-[12px] text-ds-text-secondary">
                  Periodo en curso: {programacion.periodoEtiqueta}
                </span>
              </div>
            )}

            {datos?.notaProveedor && (
              <p className="flex items-start gap-2 rounded-ds-control bg-ds-canvas px-3.5 py-2.5 text-[12px] text-ds-text-secondary">
                <Info aria-hidden className="mt-0.5 size-4 shrink-0 text-ds-accent" />
                <span>{datos.notaProveedor}</span>
              </p>
            )}

            {esSupervisor && vistaPrevia && (
              <div className="space-y-3 rounded-ds-control border border-ds-border p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="space-y-0.5">
                    <p className="text-[14px] font-semibold text-ds-text">
                      Vista previa del periodo actual
                    </p>
                    <p className="text-[12px] text-ds-text-secondary">
                      {vistaPrevia.correoValido
                        ? `Destino configurado: ${vistaPrevia.correoDestino}`
                        : 'Sin correo electrónico válido registrado en tu perfil.'}
                    </p>
                  </div>
                  <Pastilla tono={vistaPrevia.totalPendientes === 0 ? 'exito' : 'primario'}>
                    {vistaPrevia.totalPendientes === 0
                      ? 'Sin pendientes'
                      : `${vistaPrevia.totalPendientes} ${vistaPrevia.totalPendientes === 1 ? 'pendiente' : 'pendientes'}${vistaPrevia.totalVencidas > 0 ? ` · ${vistaPrevia.totalVencidas} vencidas` : ''}`}
                  </Pastilla>
                </div>

                {!vistaPrevia.correoValido && (
                  <Alerta>
                    No tienes un correo electrónico válido configurado. Pide al administrador de tu
                    empresa que registre tu correo para recibir el resumen semanal.
                  </Alerta>
                )}

                {vistaPrevia.totalPendientes === 0 ? (
                  <p className="flex items-center gap-2 text-[13px] text-ds-active">
                    <CheckCircle2 aria-hidden className="size-4 shrink-0" />
                    <span>
                      Tu equipo no tiene capacitaciones pendientes registradas en este periodo.
                    </span>
                  </p>
                ) : (
                  <ul className="divide-y divide-ds-border text-[13px]">
                    {vistaPrevia.pendientes.slice(0, 8).map((p) => (
                      <li
                        key={`${p.trabajadorId}:${p.capacitacionId}`}
                        className="flex flex-wrap items-center justify-between gap-2 py-2"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-ds-text">{p.trabajador}</p>
                          <p className="text-[12px] text-ds-text-secondary">
                            {p.capacitacion} · {ETIQUETA_ESTADO_FORMACION[p.estado]} ({p.avance}%)
                          </p>
                        </div>
                        <span
                          className={
                            p.vencida
                              ? 'text-[12px] font-semibold text-ds-danger'
                              : 'text-[12px] text-ds-text-secondary'
                          }
                        >
                          {p.fechaLimite
                            ? `Límite: ${formatearFechaLimite(p.fechaLimite)}${p.vencida ? ' (vencida)' : ''}`
                            : 'Sin fecha límite'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {error && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Alerta>{error}</Alerta>
                </div>
                <Button
                  type="button"
                  variante="outline"
                  className="min-h-11"
                  disabled={cargando}
                  onClick={() => void cargar()}
                >
                  Reintentar
                </Button>
              </div>
            )}
          </div>
        }
      >
        <DataTable
          etiqueta="Historial de envíos del resumen semanal"
          columnas={columnas}
          ocupada={cargando}
          estado={
            !error && !cargando && items.length === 0 ? (
              <EmptyState
                icono={<Mail aria-hidden />}
                titulo="Aún no hay envíos semanales registrados"
                descripcion={
                  esSupervisor
                    ? 'Cuando se ejecute el próximo envío semanal aparecerá aquí el estado reportado por el proveedor de correo.'
                    : 'Cuando se ejecute el proceso semanal podrás revisar aquí los envíos aceptados por el proveedor y cualquier fallo o supervisor sin correo válido.'
                }
              />
            ) : undefined
          }
        >
          {items.map((item) => (
            <tr key={item.id} className={claseFila}>
              <td className={`${claseCelda} whitespace-nowrap`}>
                <p className="font-medium text-ds-text">{item.periodo}</p>
                <p className="text-[12px] text-ds-text-secondary">{item.periodoEtiqueta}</p>
              </td>
              {!esSupervisor && (
                <td className={claseCelda}>
                  <p className="font-medium text-ds-text">{item.supervisorNombre}</p>
                  <p className="text-[12px] text-ds-text-secondary">
                    {item.supervisorUsuario}
                    {item.sedeNombre || item.areaNombre
                      ? ` · ${[item.sedeNombre, item.areaNombre].filter(Boolean).join(' / ')}`
                      : ''}
                  </p>
                </td>
              )}
              <td className={claseCelda}>
                {item.correoDestino ? (
                  <span className="break-all text-[13px] text-ds-text">{item.correoDestino}</span>
                ) : (
                  <span className="inline-flex items-center gap-1 text-[12px] text-ds-warning">
                    <MailWarning aria-hidden className="size-3.5" />
                    Sin correo
                  </span>
                )}
              </td>
              <td className={`${claseCelda} whitespace-nowrap tabular-nums text-[13px]`}>
                {item.totalPendientes === 0
                  ? 'Sin pendientes'
                  : `${item.totalPendientes}${item.totalVencidas > 0 ? ` (${item.totalVencidas} venc.)` : ''}`}
              </td>
              <td className={claseCelda}>
                <Pastilla tono={tonoEstadoEnvio(item.estado)}>{item.estadoEtiqueta}</Pastilla>
              </td>
              <td className={`${claseCelda} max-w-[300px] text-[12px] text-ds-text-secondary`}>
                {esSupervisor ? (
                  <span className="whitespace-nowrap tabular-nums">
                    {formatearFechaHoraPeru(item.procesadoEn)}
                  </span>
                ) : item.motivoError ? (
                  <span>
                    {item.motivoError} ({item.intentos}{' '}
                    {item.intentos === 1 ? 'intento' : 'intentos'})
                  </span>
                ) : (
                  <span>
                    {formatearFechaHoraPeru(item.procesadoEn)} · {item.intentos}{' '}
                    {item.intentos === 1 ? 'intento' : 'intentos'}
                  </span>
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      </DataPanel>
    </div>
  )
}
