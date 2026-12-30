import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { History, RotateCcw, Search, SearchX, ShieldCheck } from 'lucide-react'
import type {
  EventoBitacoraItemDto,
  OpcionAccionBitacoraDto,
  RespuestaBitacoraDto,
  TipoAccionBitacora,
} from '@apollo/shared/src/dtos/bitacora.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import {
  Avatar,
  DataPanel,
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  Pastilla,
  type TonoPastilla,
} from '../../shared/components/ui/DataDisplay'
import { Alerta, Field, Select } from '../../shared/components/ui/Field'
import { claseCelda, claseControl, claseFila, iniciales } from '../../shared/components/ui/estilos'
import { NOMBRE_ROL } from '../../shared/lib/sesion'
import { mensajeDeFallo } from '../../shared/lib/respuestaApi'
import { consultarBitacoraApi } from './bitacoraApi'

export type RolBitacora = 'SUPERADMIN' | 'ADMINISTRADOR_EMPRESA'

const TAMANO_PAGINA = 15

const formateadorFechaPeru = new Intl.DateTimeFormat('es-PE', {
  timeZone: 'America/Lima',
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
})

export function formatearFechaHoraBitacora(iso: string): string {
  const fecha = new Date(iso)
  if (Number.isNaN(fecha.getTime())) return iso
  return formateadorFechaPeru.format(fecha)
}

function tonoPorAccion(accion: TipoAccionBitacora): TonoPastilla {
  switch (accion) {
    case 'EMPRESA_SUSPENDIDA':
    case 'USUARIO_DESACTIVADO':
    case 'IDENTIDAD_RECHAZADA':
      return 'peligro'
    case 'EMPRESA_REACTIVADA':
    case 'USUARIO_REACTIVADO':
    case 'IDENTIDAD_APROBADA':
    case 'EMPRESA_CREADA':
    case 'USUARIO_CREADO':
    case 'ADMIN_EMPRESA_CREADO':
      return 'exito'
    case 'PASSWORD_ADMIN_RESTABLECIDO':
    case 'PASSWORD_USUARIO_RESTABLECIDO':
    case 'ACCESO_DOCUMENTO_IDENTIDAD':
      return 'aviso'
    case 'PLAN_LIMITES_ACTUALIZADOS':
    case 'TEMA_EMPRESA_ACTUALIZADO':
    case 'PUESTO_USUARIO_CAMBIADO':
    case 'USUARIO_EDITADO':
    default:
      return 'primario'
  }
}

interface FiltrosAplicados {
  desde: string
  hasta: string
  actor: string
  accion: TipoAccionBitacora | ''
  empresaId: string
  pagina: number
}

const FILTROS_INICIALES: FiltrosAplicados = {
  desde: '',
  hasta: '',
  actor: '',
  accion: '',
  empresaId: '',
  pagina: 1,
}

export function BitacoraPage({ rol }: { rol: RolBitacora }) {
  const idBase = useId()
  const desdeRef = useRef<HTMLInputElement>(null)
  const [desdeInput, setDesdeInput] = useState('')
  const [hastaInput, setHastaInput] = useState('')
  const [actorInput, setActorInput] = useState('')
  const [accionInput, setAccionInput] = useState<TipoAccionBitacora | ''>('')
  const [empresaInput, setEmpresaInput] = useState('')
  const [errorFecha, setErrorFecha] = useState<string | null>(null)

  const [filtros, setFiltros] = useState<FiltrosAplicados>(FILTROS_INICIALES)
  const [respuesta, setRespuesta] = useState<RespuestaBitacoraDto | null>(null)
  const [opcionesAccion, setOpcionesAccion] = useState<OpcionAccionBitacoraDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorServidor, setErrorServidor] = useState<string | null>(null)

  const esSuperadmin = rol === 'SUPERADMIN'

  const cargar = useCallback(async (actuales: FiltrosAplicados, signal?: AbortSignal) => {
    setCargando(true)
    setErrorServidor(null)
    try {
      const datos = await consultarBitacoraApi({
        desde: actuales.desde,
        hasta: actuales.hasta,
        actor: actuales.actor,
        accion: actuales.accion,
        empresaId: actuales.empresaId,
        pagina: actuales.pagina,
        tamano: TAMANO_PAGINA,
        signal,
      })
      if (signal?.aborted) return
      setRespuesta(datos)
      if (datos.tiposAccionDisponibles.length > 0) {
        setOpcionesAccion(datos.tiposAccionDisponibles)
      }
    } catch (error) {
      if (signal?.aborted) return
      setErrorServidor(mensajeDeFallo(error, 'No se pudo consultar la bitácora.'))
    } finally {
      if (!signal?.aborted) setCargando(false)
    }
  }, [])

  useEffect(() => {
    const controller = new AbortController()
    void cargar(filtros, controller.signal)
    return () => controller.abort()
  }, [filtros, cargar])

  function aplicarFiltros(evento: FormEvent) {
    evento.preventDefault()
    if (desdeInput && hastaInput && desdeInput > hastaInput) {
      setErrorFecha('La fecha inicial no puede ser posterior a la fecha final.')
      desdeRef.current?.focus()
      return
    }
    setErrorFecha(null)
    setFiltros({
      desde: desdeInput,
      hasta: hastaInput,
      actor: actorInput.trim(),
      accion: accionInput,
      empresaId: esSuperadmin ? empresaInput : '',
      pagina: 1,
    })
  }

  function limpiarFiltros() {
    setDesdeInput('')
    setHastaInput('')
    setActorInput('')
    setAccionInput('')
    setEmpresaInput('')
    setErrorFecha(null)
    setFiltros(FILTROS_INICIALES)
  }

  function cambiarPagina(nuevaPagina: number) {
    setFiltros((prev) => ({ ...prev, pagina: nuevaPagina }))
  }

  const hayFiltrosActivos = Boolean(
    filtros.desde || filtros.hasta || filtros.actor || filtros.accion || filtros.empresaId,
  )

  const items: EventoBitacoraItemDto[] = respuesta?.items ?? []
  const total = respuesta?.total ?? 0
  const paginas = respuesta?.paginas ?? 0
  const retencionAnios = respuesta?.retencionAnios ?? 5
  const empresasDisponibles = respuesta?.empresasDisponibles ?? []

  const contadorTexto = cargando
    ? 'Consultando bitácora…'
    : total === 1
      ? '1 evento registrado'
      : `${total.toLocaleString('es-PE')} eventos registrados`

  const columnas = [
    { titulo: 'Fecha y hora' },
    { titulo: 'Actor' },
    { titulo: 'Acción' },
    { titulo: 'Recurso afectado' },
    { titulo: 'Detalle' },
  ]

  const descripcionCabecera = esSuperadmin
    ? 'Consulta las acciones administrativas de plataforma sobre empresas, planes y administradores.'
    : 'Consulta quién realizó acciones administrativas y de verificación dentro de tu empresa y cuándo ocurrieron.'

  return (
    <AdminLayout rol={rol} modulo="Bitácora">
      <PageHeader
        titulo="Bitácora de acciones"
        descripcion={descripcionCabecera}
        accion={
          <span className="inline-flex min-h-9 items-center gap-1.5 rounded-full bg-ds-surface px-3.5 py-1.5 text-[12px] font-medium text-ds-text-secondary">
            <ShieldCheck aria-hidden className="size-4 shrink-0 text-ds-accent" />
            <span>
              Conservación mínima: {retencionAnios} {retencionAnios === 1 ? 'año' : 'años'} · Solo
              lectura
            </span>
          </span>
        }
      />

      <DataPanel
        titulo="Eventos administrativos"
        contador={contadorTexto}
        toolbar={
          <form onSubmit={aplicarFiltros} className="space-y-4" noValidate>
            <div
              className={
                esSuperadmin
                  ? 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5'
                  : 'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4'
              }
            >
              <Field id={`${idBase}-desde`} label="Desde" error={errorFecha}>
                <input
                  ref={desdeRef}
                  id={`${idBase}-desde`}
                  type="date"
                  value={desdeInput}
                  onChange={(e) => {
                    setDesdeInput(e.target.value)
                    if (errorFecha) setErrorFecha(null)
                  }}
                  className={claseControl}
                />
              </Field>

              <Field id={`${idBase}-hasta`} label="Hasta">
                <input
                  id={`${idBase}-hasta`}
                  type="date"
                  value={hastaInput}
                  onChange={(e) => {
                    setHastaInput(e.target.value)
                    if (errorFecha) setErrorFecha(null)
                  }}
                  className={claseControl}
                />
              </Field>

              <Field id={`${idBase}-actor`} label="Actor">
                <input
                  id={`${idBase}-actor`}
                  type="search"
                  maxLength={120}
                  value={actorInput}
                  onChange={(e) => setActorInput(e.target.value)}
                  placeholder="Nombre o usuario…"
                  className={claseControl}
                />
              </Field>

              <Field id={`${idBase}-accion`} label="Tipo de acción">
                <Select
                  id={`${idBase}-accion`}
                  value={accionInput}
                  onChange={(e) => setAccionInput(e.target.value as TipoAccionBitacora | '')}
                >
                  <option value="">Todas las acciones</option>
                  {opcionesAccion.map((op) => (
                    <option key={op.codigo} value={op.codigo}>
                      {op.etiqueta}
                    </option>
                  ))}
                </Select>
              </Field>

              {esSuperadmin && (
                <Field id={`${idBase}-empresa`} label="Empresa">
                  <Select
                    id={`${idBase}-empresa`}
                    value={empresaInput}
                    onChange={(e) => setEmpresaInput(e.target.value)}
                  >
                    <option value="">Todas las empresas</option>
                    {empresasDisponibles.map((emp) => (
                      <option key={emp.id} value={emp.id}>
                        {emp.razonSocial}
                      </option>
                    ))}
                  </Select>
                </Field>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <Button type="submit" className="min-h-11" disabled={cargando}>
                <Search aria-hidden className="size-4" />
                Filtrar bitácora
              </Button>
              {(hayFiltrosActivos ||
                desdeInput ||
                hastaInput ||
                actorInput ||
                accionInput ||
                empresaInput) && (
                <Button
                  type="button"
                  variante="outline"
                  className="min-h-11"
                  disabled={cargando}
                  onClick={limpiarFiltros}
                >
                  <RotateCcw aria-hidden className="size-4" />
                  Limpiar filtros
                </Button>
              )}
            </div>

            {errorServidor && (
              <div className="flex flex-wrap items-center gap-3">
                <div className="min-w-0 flex-1">
                  <Alerta>{errorServidor}</Alerta>
                </div>
                <Button
                  type="button"
                  variante="outline"
                  className="min-h-11"
                  disabled={cargando}
                  onClick={() => void cargar(filtros)}
                >
                  Reintentar
                </Button>
              </div>
            )}
          </form>
        }
        pie={
          paginas > 1 ? (
            <>
              <p className="text-[12px] text-ds-text-secondary">
                Página {filtros.pagina} de {paginas}
              </p>
              <Pagination
                pagina={filtros.pagina}
                paginas={paginas}
                deshabilitada={cargando}
                onPagina={cambiarPagina}
              />
            </>
          ) : undefined
        }
      >
        <DataTable
          etiqueta="Eventos de la bitácora administrativa"
          columnas={columnas}
          ocupada={cargando}
          estado={
            !errorServidor && !cargando && items.length === 0 ? (
              hayFiltrosActivos ? (
                <EmptyState
                  icono={<SearchX aria-hidden />}
                  titulo="No se encontraron eventos con los filtros aplicados"
                  descripcion="Ajusta el rango de fechas, el actor o el tipo de acción para ampliar la búsqueda."
                  accion={
                    <Button
                      type="button"
                      variante="outline"
                      className="min-h-11"
                      onClick={limpiarFiltros}
                    >
                      Limpiar filtros
                    </Button>
                  }
                />
              ) : (
                <EmptyState
                  icono={<History aria-hidden />}
                  titulo="Aún no hay eventos registrados en la bitácora"
                  descripcion="Las acciones administrativas realizadas dentro de tu ámbito aparecerán aquí con su fecha, actor y recurso afectado."
                />
              )
            ) : undefined
          }
        >
          {items.map((evento) => {
            const nombreRol = NOMBRE_ROL[evento.actor.rol] ?? evento.actor.rol
            return (
              <tr key={evento.id} className={claseFila}>
                <td className={`${claseCelda} whitespace-nowrap tabular-nums text-[13px]`}>
                  {formatearFechaHoraBitacora(evento.ocurridoEn)}
                </td>
                <td className={claseCelda}>
                  <div className="flex items-center gap-3">
                    <Avatar
                      texto={iniciales(evento.actor.nombre)}
                      semilla={evento.actor.id ?? evento.actor.nombre}
                    />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-ds-text">{evento.actor.nombre}</p>
                      <p className="truncate text-[12px] text-ds-text-secondary">
                        {evento.actor.usuario ? `${evento.actor.usuario} · ` : ''}
                        {nombreRol}
                      </p>
                    </div>
                  </div>
                </td>
                <td className={claseCelda}>
                  <Pastilla tono={tonoPorAccion(evento.accion)}>{evento.accionEtiqueta}</Pastilla>
                </td>
                <td className={claseCelda}>
                  <div className="min-w-0">
                    <p className="font-medium text-ds-text">{evento.recurso.etiqueta}</p>
                    <p className="text-[12px] text-ds-text-secondary">
                      {evento.recurso.tipo}
                      {esSuperadmin &&
                      evento.recurso.empresaNombre &&
                      evento.recurso.empresaNombre !== evento.recurso.etiqueta
                        ? ` · ${evento.recurso.empresaNombre}`
                        : ''}
                    </p>
                  </div>
                </td>
                <td className={`${claseCelda} max-w-[340px] text-[13px] text-ds-text-secondary`}>
                  {evento.detalle ?? '—'}
                </td>
              </tr>
            )
          })}
        </DataTable>
      </DataPanel>
    </AdminLayout>
  )
}
