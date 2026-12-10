import { useCallback, useEffect, useMemo, useState } from 'react'
import { CircleCheck, CircleX, MapPin, Pencil, Plus, RotateCcw, Search } from 'lucide-react'
import type { EstadoSede, SedeDto } from '@apollo/shared/src/dtos/sede.dto'
import { notify } from '../../../shared/lib/toast'
import { cn } from '../../../shared/lib/cn'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { ActionMenu } from '../../../shared/components/ui/ActionMenu'
import { Button } from '../../../shared/components/ui/Button'
import {
  DataPanel,
  DataTable,
  EmptyState,
  PageHeader,
  StatCard,
  StatusBadge,
} from '../../../shared/components/ui/DataDisplay'
import { ConfirmDialog } from '../../../shared/components/ui/Dialogs'
import { Alerta, Select } from '../../../shared/components/ui/Field'
import { claseCelda, claseControl, claseFila } from '../../../shared/components/ui/estilos'
import { SedeModal } from './SedeModal'
import { cambiarActivaSede, listarSedes } from './sedesApi'

const COLUMNAS = [
  { titulo: 'Sede / Ubicación' },
  { titulo: 'Vigencia' },
  { titulo: 'Usuarios', className: 'text-right' },
  { titulo: 'Estado' },
  { titulo: 'Acciones', className: 'w-[1%] text-right' },
]

const ESTADOS: Record<EstadoSede, { etiqueta: string; detalle?: string }> = {
  ACTIVA: { etiqueta: 'Activa' },
  INACTIVA: { etiqueta: 'Inactiva', detalle: 'No admite usuarios nuevos' },
  PROGRAMADA: { etiqueta: 'Programada', detalle: 'Su vigencia aún no empieza' },
  VENCIDA: { etiqueta: 'Vencida', detalle: 'Su vigencia ya terminó' },
}

const formatoFecha = new Intl.DateTimeFormat('es-PE', {
  day: '2-digit',
  month: 'short',
  year: 'numeric',
  timeZone: 'UTC',
})
const fecha = (texto: string) => formatoFecha.format(new Date(`${texto}T00:00:00Z`))

function textoVigencia(s: SedeDto) {
  if (s.vigenciaDesde && s.vigenciaHasta)
    return `${fecha(s.vigenciaDesde)} – ${fecha(s.vigenciaHasta)}`
  if (s.vigenciaDesde) return `Desde ${fecha(s.vigenciaDesde)}`
  if (s.vigenciaHasta) return `Hasta ${fecha(s.vigenciaHasta)}`
  return 'Sin vencimiento'
}

/** Mismo orden que el API: español, sin distinguir tildes ni mayúsculas, números naturales. */
const ordenNombre = new Intl.Collator('es', { sensitivity: 'base', numeric: true })

/** Sin tildes ni mayúsculas, para la búsqueda local. */
const plano = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

type FiltroEstado = '' | 'disponibles' | 'no-disponibles'

/** HU-14: sedes de la empresa. No se eliminan: se desactivan y conservan su historial. */
export function SedesPage() {
  const [sedes, setSedes] = useState<SedeDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<FiltroEstado>('')
  const [editando, setEditando] = useState<SedeDto | 'nueva' | null>(null)
  const [pendiente, setPendiente] = useState<SedeDto | null>(null)
  const [guardandoAccion, setGuardandoAccion] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      setSedes(await listarSedes())
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las sedes')
    }
  }, [])
  useEffect(() => {
    void cargar()
  }, [cargar])

  const reemplazar = (sede: SedeDto) =>
    setSedes((lista) => {
      const resto = (lista ?? []).filter((s) => s.id !== sede.id)
      return [...resto, sede].sort((a, b) => ordenNombre.compare(a.nombre, b.nombre))
    })

  const visibles = useMemo(() => {
    const buscado = plano(texto.trim())
    return (sedes ?? []).filter(
      (s) =>
        (!buscado || plano(`${s.nombre} ${s.ubicacion ?? ''}`).includes(buscado)) &&
        (!estado || (estado === 'disponibles') === (s.estado === 'ACTIVA')),
    )
  }, [sedes, texto, estado])

  async function confirmarCambio() {
    if (!pendiente) return
    setGuardandoAccion(true)
    setErrorAccion(null)
    try {
      const sede = await cambiarActivaSede(pendiente.id, !pendiente.activa)
      reemplazar(sede)
      notify.success(sede.activa ? 'Sede reactivada' : 'Sede desactivada', sede.nombre)
      setPendiente(null)
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : 'No se pudo completar la operación')
    } finally {
      setGuardandoAccion(false)
    }
  }

  const disponibles = sedes?.filter((s) => s.estado === 'ACTIVA').length ?? null
  const hayFiltros = !!texto || !!estado

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Sedes">
      <PageHeader
        titulo="Sedes"
        descripcion="Organiza a tus trabajadores según el lugar donde operan."
        accion={
          <Button onClick={() => setEditando('nueva')}>
            <Plus aria-hidden />
            Nueva sede
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          destacada
          etiqueta="Total sedes"
          valor={sedes?.length ?? null}
          icono={<MapPin />}
        />
        <StatCard
          etiqueta="Admiten usuarios"
          valor={disponibles}
          icono={<CircleCheck className="text-ds-active" />}
        />
        <StatCard
          etiqueta="Inactivas o fuera de vigencia"
          valor={sedes && disponibles !== null ? sedes.length - disponibles : null}
          icono={<CircleX />}
        />
      </div>

      <DataPanel
        titulo="Listado de sedes"
        contador={
          sedes ? `${visibles.length} ${visibles.length === 1 ? 'sede' : 'sedes'}` : undefined
        }
        toolbar={
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative min-w-0 flex-1">
              <label htmlFor="buscar-sedes" className="sr-only">
                Buscar por nombre o ubicación
              </label>
              <Search
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
              />
              <input
                id="buscar-sedes"
                type="search"
                value={texto}
                maxLength={100}
                autoComplete="off"
                placeholder="Buscar por nombre o ubicación"
                className={cn(claseControl, 'pl-10')}
                onChange={(e) => setTexto(e.target.value)}
              />
            </div>
            <div className="flex gap-3">
              <div className="min-w-0 flex-1 lg:w-56 lg:flex-none">
                <label htmlFor="filtro-estado-sede" className="sr-only">
                  Estado
                </label>
                <Select
                  id="filtro-estado-sede"
                  value={estado}
                  onChange={(e) => setEstado(e.target.value as FiltroEstado)}
                >
                  <option value="">Todos los estados</option>
                  <option value="disponibles">Activas</option>
                  <option value="no-disponibles">Inactivas o fuera de vigencia</option>
                </Select>
              </div>
              {hayFiltros && (
                <Button
                  variante="ghost"
                  className="px-3"
                  onClick={() => {
                    setTexto('')
                    setEstado('')
                  }}
                >
                  <RotateCcw aria-hidden />
                  Limpiar
                </Button>
              )}
            </div>
          </div>
        }
      >
        {error && (
          <div className="px-4 pb-4">
            <Alerta>
              {error}{' '}
              <button type="button" className="font-medium underline" onClick={() => void cargar()}>
                Reintentar
              </button>
            </Alerta>
          </div>
        )}
        <DataTable
          etiqueta="Sedes de la empresa"
          columnas={COLUMNAS}
          estado={
            !sedes ? (
              error ? undefined : (
                <EmptyState titulo="Cargando sedes…" />
              )
            ) : sedes.length === 0 ? (
              <EmptyState
                icono={<MapPin />}
                titulo="Aún no tienes sedes"
                descripcion="Crea la primera sede para poder asignarle trabajadores."
                accion={
                  <Button onClick={() => setEditando('nueva')}>
                    <Plus aria-hidden />
                    Nueva sede
                  </Button>
                }
              />
            ) : visibles.length === 0 ? (
              <EmptyState
                icono={<Search />}
                titulo="Sin resultados"
                descripcion="Ninguna sede cumple los filtros aplicados."
                accion={
                  <Button
                    variante="outline"
                    onClick={() => {
                      setTexto('')
                      setEstado('')
                    }}
                  >
                    Limpiar filtros
                  </Button>
                }
              />
            ) : undefined
          }
        >
          {visibles.map((s) => (
            <tr key={s.id} className={claseFila}>
              <td className={claseCelda}>
                <div className="flex min-w-0 flex-col">
                  <span className="max-w-[320px] truncate font-medium" title={s.nombre}>
                    {s.nombre}
                  </span>
                  <span
                    className="max-w-[320px] truncate text-[12px] text-ds-text-secondary"
                    title={s.ubicacion ?? undefined}
                  >
                    {s.ubicacion ?? 'Sin ubicación'}
                  </span>
                </div>
              </td>
              <td className={cn(claseCelda, 'whitespace-nowrap')}>{textoVigencia(s)}</td>
              <td className={cn(claseCelda, 'text-right tabular-nums')}>
                {s.usuarios.toLocaleString('es-PE')}
              </td>
              <td className={claseCelda}>
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge activo={s.estado === 'ACTIVA'}>
                    {ESTADOS[s.estado].etiqueta}
                  </StatusBadge>
                  {ESTADOS[s.estado].detalle && (
                    <span className="text-[12px] text-ds-text-secondary">
                      {ESTADOS[s.estado].detalle}
                    </span>
                  )}
                </div>
              </td>
              <td className={cn(claseCelda, 'text-right')}>
                <ActionMenu
                  etiqueta={`Acciones para ${s.nombre}`}
                  acciones={[
                    {
                      etiqueta: 'Editar sede',
                      icono: <Pencil />,
                      deshabilitada: !s.activa && 'Reactívala primero',
                      onSeleccionar: () => setEditando(s),
                    },
                    s.activa
                      ? {
                          etiqueta: 'Desactivar sede',
                          icono: <CircleX />,
                          destructiva: true,
                          onSeleccionar: () => {
                            setErrorAccion(null)
                            setPendiente(s)
                          },
                        }
                      : {
                          etiqueta: 'Reactivar sede',
                          icono: <CircleCheck />,
                          onSeleccionar: () => {
                            setErrorAccion(null)
                            setPendiente(s)
                          },
                        },
                  ]}
                />
              </td>
            </tr>
          ))}
        </DataTable>
      </DataPanel>

      {editando && (
        <SedeModal
          sede={editando === 'nueva' ? undefined : editando}
          onCerrar={() => setEditando(null)}
          onGuardada={(sede) => {
            notify.success(editando === 'nueva' ? 'Sede creada' : 'Sede actualizada', sede.nombre)
            setEditando(null)
            reemplazar(sede)
            setTexto('')
            setEstado('')
          }}
        />
      )}

      <ConfirmDialog
        abierto={!!pendiente}
        titulo={pendiente?.activa ? 'Desactivar sede' : 'Reactivar sede'}
        textoConfirmar={pendiente?.activa ? 'Desactivar' : 'Reactivar'}
        destructiva={!!pendiente?.activa}
        cargando={guardandoAccion}
        error={errorAccion}
        onCerrar={() => setPendiente(null)}
        onConfirmar={() => void confirmarCambio()}
      >
        {pendiente &&
          (pendiente.activa ? (
            <p>
              <strong className="font-medium text-ds-text">{pendiente.nombre}</strong> dejará de
              recibir usuarios nuevos.
              {pendiente.usuarios > 0 &&
                ` ${pendiente.usuarios === 1 ? 'Su usuario actual sigue asignado' : `Sus ${pendiente.usuarios.toLocaleString('es-PE')} usuarios actuales siguen asignados`}.`}{' '}
              La sede y su historial se conservan; puedes reactivarla cuando quieras.
            </p>
          ) : (
            <p>
              <strong className="font-medium text-ds-text">{pendiente.nombre}</strong> volverá a
              admitir usuarios nuevos
              {pendiente.vigenciaHasta || pendiente.vigenciaDesde ? ' dentro de su vigencia' : ''}.
            </p>
          ))}
      </ConfirmDialog>
    </AdminLayout>
  )
}
