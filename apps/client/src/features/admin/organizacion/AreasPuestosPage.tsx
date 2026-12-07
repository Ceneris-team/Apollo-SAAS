import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  BriefcaseBusiness,
  CircleCheck,
  CircleX,
  Layers,
  ListTree,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react'
import type { AreaDto, PuestoDto } from '@apollo/shared/src/dtos/area-puesto.dto'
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
import { AreaModal, PuestoModal } from './OrganizacionModales'
import {
  cambiarActivaArea,
  cambiarActivoPuesto,
  eliminarArea,
  eliminarPuesto,
  listarAreas,
  listarPuestos,
} from './organizacionApi'

/** Mismo orden que el API: español, sin distinguir tildes ni mayúsculas, números naturales. */
const ordenNombre = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
const ordenar = <T extends { nombre: string }>(lista: T[]) =>
  [...lista].sort((a, b) => ordenNombre.compare(a.nombre, b.nombre))

/** Sin tildes ni mayúsculas, para la búsqueda local. */
const plano = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

const cantidad = (n: number, singular: string, plural: string) =>
  `${n.toLocaleString('es-PE')} ${n === 1 ? singular : plural}`

type Pestana = 'puestos' | 'areas'
type FiltroEstado = '' | 'activos' | 'inactivos'

type Pendiente =
  | { tipo: 'area'; accion: 'desactivar' | 'reactivar' | 'eliminar'; item: AreaDto }
  | { tipo: 'puesto'; accion: 'desactivar' | 'reactivar' | 'eliminar'; item: PuestoDto }

function estadoPuesto(p: PuestoDto): { etiqueta: string; detalle?: string } {
  if (!p.activo) return { etiqueta: 'Inactivo', detalle: 'No admite trabajadores nuevos' }
  if (!p.area) return { etiqueta: 'Sin área', detalle: 'Elige su área para poder asignarlo' }
  if (!p.area.activa) return { etiqueta: 'Área inactiva', detalle: 'No admite trabajadores nuevos' }
  return { etiqueta: 'Activo' }
}

/** HU-15: áreas y puestos de la empresa. Con trabajadores no se eliminan: se desactivan. */
export function AreasPuestosPage() {
  const [areas, setAreas] = useState<AreaDto[] | null>(null)
  const [puestos, setPuestos] = useState<PuestoDto[] | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [pestana, setPestana] = useState<Pestana>('puestos')
  const [texto, setTexto] = useState('')
  const [estado, setEstado] = useState<FiltroEstado>('')
  const [filtroArea, setFiltroArea] = useState('')
  const [editandoArea, setEditandoArea] = useState<AreaDto | 'nueva' | null>(null)
  const [editandoPuesto, setEditandoPuesto] = useState<{
    puesto?: PuestoDto
    areaId?: string
  } | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente | null>(null)
  const [guardandoAccion, setGuardandoAccion] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)

  const cargar = useCallback(async () => {
    try {
      const [a, p] = await Promise.all([listarAreas(), listarPuestos()])
      setAreas(a)
      setPuestos(p)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las áreas y puestos')
    }
  }, [])
  useEffect(() => {
    void cargar()
  }, [cargar])

  // Un cambio en un área altera los datos derivados de sus puestos (disponibilidad, nombre):
  // se recarga todo para no duplicar esas reglas aquí.
  const recargarTodo = () => void cargar()

  const reemplazarPuesto = (puesto: PuestoDto) =>
    setPuestos((lista) => ordenar([...(lista ?? []).filter((p) => p.id !== puesto.id), puesto]))

  const limpiarFiltros = () => {
    setTexto('')
    setEstado('')
    setFiltroArea('')
  }
  const cambiarPestana = (p: Pestana) => {
    setPestana(p)
    limpiarFiltros()
  }

  const puestosVisibles = useMemo(() => {
    const buscado = plano(texto.trim())
    return (puestos ?? []).filter(
      (p) =>
        (!buscado || plano(`${p.nombre} ${p.area?.nombre ?? ''}`).includes(buscado)) &&
        (!filtroArea || (filtroArea === 'sin-area' ? !p.area : p.area?.id === filtroArea)) &&
        (!estado || (estado === 'activos') === p.disponible),
    )
  }, [puestos, texto, estado, filtroArea])

  const areasVisibles = useMemo(() => {
    const buscado = plano(texto.trim())
    return (areas ?? []).filter(
      (a) =>
        (!buscado || plano(a.nombre).includes(buscado)) &&
        (!estado || (estado === 'activos') === a.activa),
    )
  }, [areas, texto, estado])

  function abrir(p: Pendiente) {
    setErrorAccion(null)
    setPendiente(p)
  }

  async function confirmar() {
    if (!pendiente) return
    setGuardandoAccion(true)
    setErrorAccion(null)
    try {
      const { item } = pendiente
      if (pendiente.tipo === 'puesto') {
        if (pendiente.accion === 'eliminar') {
          await eliminarPuesto(item.id)
          setPuestos((lista) => (lista ?? []).filter((p) => p.id !== item.id))
          notify.success('Puesto eliminado', item.nombre)
        } else {
          const puesto = await cambiarActivoPuesto(item.id, pendiente.accion === 'reactivar')
          reemplazarPuesto(puesto)
          notify.success(puesto.activo ? 'Puesto reactivado' : 'Puesto desactivado', puesto.nombre)
        }
      } else {
        if (pendiente.accion === 'eliminar') {
          await eliminarArea(item.id)
          notify.success('Área eliminada', item.nombre)
        } else {
          const area = await cambiarActivaArea(item.id, pendiente.accion === 'reactivar')
          notify.success(area.activa ? 'Área reactivada' : 'Área desactivada', area.nombre)
        }
        recargarTodo()
      }
      setPendiente(null)
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : 'No se pudo completar la operación')
      // Otro administrador pudo cambiar los datos: se refrescan los conteos.
      recargarTodo()
    } finally {
      setGuardandoAccion(false)
    }
  }

  const puestosDisponibles = puestos?.filter((p) => p.disponible).length ?? null
  const hayFiltros = !!texto || !!estado || !!filtroArea
  const hayPuestosSinArea = puestos?.some((p) => !p.area) ?? false
  const hayAreasActivas = areas?.some((a) => a.activa) ?? false
  const cargando = !areas || !puestos

  const nuevoPuesto = (areaId?: string) => setEditandoPuesto({ areaId })

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Áreas y puestos">
      <PageHeader
        titulo="Áreas y puestos"
        descripcion="Organiza los puestos de trabajo por área para asignar las capacitaciones de cada trabajador."
        accion={
          <div className="flex flex-wrap gap-2">
            <Button variante="outline" onClick={() => setEditandoArea('nueva')}>
              <Plus aria-hidden />
              Nueva área
            </Button>
            <Button onClick={() => nuevoPuesto()} disabled={!hayAreasActivas}>
              <Plus aria-hidden />
              Nuevo puesto
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard destacada etiqueta="Áreas" valor={areas?.length ?? null} icono={<Layers />} />
        <StatCard
          etiqueta="Puestos"
          valor={puestos?.length ?? null}
          icono={<BriefcaseBusiness />}
        />
        <StatCard
          etiqueta="Puestos que admiten trabajadores"
          valor={puestosDisponibles}
          icono={<CircleCheck className="text-ds-active" />}
        />
      </div>

      {hayPuestosSinArea && (
        <Alerta>
          Hay puestos creados antes de esta pantalla que aún no tienen área. Edítalos y elige su
          área para poder asignarles trabajadores nuevos.
        </Alerta>
      )}

      <div
        role="tablist"
        aria-label="Ver"
        className="inline-flex w-fit rounded-[8px] border border-ds-input-border bg-ds-surface p-1"
      >
        {(['puestos', 'areas'] as const).map((p) => (
          <button
            key={p}
            type="button"
            role="tab"
            aria-selected={pestana === p}
            aria-controls="panel-organizacion"
            className={cn(
              'rounded-[6px] px-4 py-1.5 text-[13px] font-medium transition-colors',
              pestana === p
                ? 'bg-ds-primary text-primary-foreground'
                : 'text-ds-text-secondary hover:text-ds-text',
            )}
            onClick={() => cambiarPestana(p)}
          >
            {p === 'puestos' ? 'Puestos' : 'Áreas'}
          </button>
        ))}
      </div>

      <div id="panel-organizacion" role="tabpanel">
        <DataPanel
          titulo={pestana === 'puestos' ? 'Listado de puestos' : 'Listado de áreas'}
          contador={
            cargando
              ? undefined
              : pestana === 'puestos'
                ? cantidad(puestosVisibles.length, 'puesto', 'puestos')
                : cantidad(areasVisibles.length, 'área', 'áreas')
          }
          toolbar={
            <div className="flex flex-col gap-3 lg:flex-row">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="buscar-organizacion" className="sr-only">
                  Buscar por nombre
                </label>
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
                />
                <input
                  id="buscar-organizacion"
                  type="search"
                  value={texto}
                  maxLength={100}
                  autoComplete="off"
                  placeholder={pestana === 'puestos' ? 'Buscar por puesto o área' : 'Buscar área'}
                  className={cn(claseControl, 'pl-10')}
                  onChange={(e) => setTexto(e.target.value)}
                />
              </div>
              <div className="flex flex-col gap-3 sm:flex-row">
                {pestana === 'puestos' && (
                  <div className="min-w-0 flex-1 lg:w-56 lg:flex-none">
                    <label htmlFor="filtro-area" className="sr-only">
                      Área
                    </label>
                    <Select
                      id="filtro-area"
                      value={filtroArea}
                      onChange={(e) => setFiltroArea(e.target.value)}
                    >
                      <option value="">Todas las áreas</option>
                      {areas?.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.nombre}
                        </option>
                      ))}
                      {hayPuestosSinArea && <option value="sin-area">Sin área</option>}
                    </Select>
                  </div>
                )}
                <div className="min-w-0 flex-1 lg:w-48 lg:flex-none">
                  <label htmlFor="filtro-estado-org" className="sr-only">
                    Estado
                  </label>
                  <Select
                    id="filtro-estado-org"
                    value={estado}
                    onChange={(e) => setEstado(e.target.value as FiltroEstado)}
                  >
                    <option value="">Todos los estados</option>
                    <option value="activos">
                      {pestana === 'puestos' ? 'Admiten trabajadores' : 'Activas'}
                    </option>
                    <option value="inactivos">
                      {pestana === 'puestos' ? 'No admiten trabajadores' : 'Inactivas'}
                    </option>
                  </Select>
                </div>
                {hayFiltros && (
                  <Button variante="ghost" className="px-3" onClick={limpiarFiltros}>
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
                <button
                  type="button"
                  className="font-medium underline"
                  onClick={() => void cargar()}
                >
                  Reintentar
                </button>
              </Alerta>
            </div>
          )}
          {pestana === 'puestos' ? (
            <DataTable
              etiqueta="Puestos de la empresa"
              columnas={[
                { titulo: 'Puesto / Área' },
                { titulo: 'Trabajadores', className: 'text-right' },
                { titulo: 'Estado' },
                { titulo: 'Acciones', className: 'w-[1%] text-right' },
              ]}
              estado={
                cargando ? (
                  error ? undefined : (
                    <EmptyState titulo="Cargando puestos…" />
                  )
                ) : puestos.length === 0 ? (
                  <EmptyState
                    icono={<BriefcaseBusiness />}
                    titulo="Aún no tienes puestos"
                    descripcion={
                      hayAreasActivas
                        ? 'Crea el primer puesto dentro de un área.'
                        : 'Primero crea un área; luego registra sus puestos.'
                    }
                    accion={
                      hayAreasActivas ? (
                        <Button onClick={() => nuevoPuesto()}>
                          <Plus aria-hidden />
                          Nuevo puesto
                        </Button>
                      ) : (
                        <Button onClick={() => setEditandoArea('nueva')}>
                          <Plus aria-hidden />
                          Nueva área
                        </Button>
                      )
                    }
                  />
                ) : puestosVisibles.length === 0 ? (
                  <EmptyState
                    icono={<Search />}
                    titulo="Sin resultados"
                    descripcion="Ningún puesto cumple los filtros aplicados."
                    accion={
                      <Button variante="outline" onClick={limpiarFiltros}>
                        Limpiar filtros
                      </Button>
                    }
                  />
                ) : undefined
              }
            >
              {puestosVisibles.map((p) => {
                const e = estadoPuesto(p)
                return (
                  <tr key={p.id} className={claseFila}>
                    <td className={claseCelda}>
                      <div className="flex min-w-0 flex-col">
                        <span className="max-w-[320px] truncate font-medium" title={p.nombre}>
                          {p.nombre}
                        </span>
                        <span className="max-w-[320px] truncate text-[12px] text-ds-text-secondary">
                          {p.area?.nombre ?? 'Sin área'}
                        </span>
                      </div>
                    </td>
                    <td className={cn(claseCelda, 'text-right tabular-nums')}>
                      {p.usuarios.toLocaleString('es-PE')}
                    </td>
                    <td className={claseCelda}>
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge activo={p.disponible}>{e.etiqueta}</StatusBadge>
                        {e.detalle && (
                          <span className="text-[12px] text-ds-text-secondary">{e.detalle}</span>
                        )}
                      </div>
                    </td>
                    <td className={cn(claseCelda, 'text-right')}>
                      <ActionMenu
                        etiqueta={`Acciones para ${p.nombre}`}
                        acciones={[
                          {
                            etiqueta: 'Editar puesto',
                            icono: <Pencil />,
                            deshabilitada: !p.activo && 'Reactívalo primero',
                            onSeleccionar: () => setEditandoPuesto({ puesto: p }),
                          },
                          p.activo
                            ? {
                                etiqueta: 'Desactivar puesto',
                                icono: <CircleX />,
                                destructiva: true,
                                onSeleccionar: () =>
                                  abrir({ tipo: 'puesto', accion: 'desactivar', item: p }),
                              }
                            : {
                                etiqueta: 'Reactivar puesto',
                                icono: <CircleCheck />,
                                onSeleccionar: () =>
                                  abrir({ tipo: 'puesto', accion: 'reactivar', item: p }),
                              },
                          {
                            etiqueta: 'Eliminar puesto',
                            icono: <Trash2 />,
                            destructiva: true,
                            onSeleccionar: () =>
                              abrir({ tipo: 'puesto', accion: 'eliminar', item: p }),
                          },
                        ]}
                      />
                    </td>
                  </tr>
                )
              })}
            </DataTable>
          ) : (
            <DataTable
              etiqueta="Áreas de la empresa"
              columnas={[
                { titulo: 'Área' },
                { titulo: 'Puestos', className: 'text-right' },
                { titulo: 'Trabajadores', className: 'text-right' },
                { titulo: 'Estado' },
                { titulo: 'Acciones', className: 'w-[1%] text-right' },
              ]}
              estado={
                cargando ? (
                  error ? undefined : (
                    <EmptyState titulo="Cargando áreas…" />
                  )
                ) : areas.length === 0 ? (
                  <EmptyState
                    icono={<Layers />}
                    titulo="Aún no tienes áreas"
                    descripcion="Crea la primera área para registrar sus puestos."
                    accion={
                      <Button onClick={() => setEditandoArea('nueva')}>
                        <Plus aria-hidden />
                        Nueva área
                      </Button>
                    }
                  />
                ) : areasVisibles.length === 0 ? (
                  <EmptyState
                    icono={<Search />}
                    titulo="Sin resultados"
                    descripcion="Ninguna área cumple los filtros aplicados."
                    accion={
                      <Button variante="outline" onClick={limpiarFiltros}>
                        Limpiar filtros
                      </Button>
                    }
                  />
                ) : undefined
              }
            >
              {areasVisibles.map((a) => (
                <tr key={a.id} className={claseFila}>
                  <td className={claseCelda}>
                    <span className="block max-w-[320px] truncate font-medium" title={a.nombre}>
                      {a.nombre}
                    </span>
                  </td>
                  <td className={cn(claseCelda, 'text-right tabular-nums')}>
                    {a.puestos.toLocaleString('es-PE')}
                  </td>
                  <td className={cn(claseCelda, 'text-right tabular-nums')}>
                    {a.usuarios.toLocaleString('es-PE')}
                  </td>
                  <td className={claseCelda}>
                    <div className="flex flex-col items-start gap-1">
                      <StatusBadge activo={a.activa}>
                        {a.activa ? 'Activa' : 'Inactiva'}
                      </StatusBadge>
                      {!a.activa && (
                        <span className="text-[12px] text-ds-text-secondary">
                          Sus puestos no admiten trabajadores nuevos
                        </span>
                      )}
                    </div>
                  </td>
                  <td className={cn(claseCelda, 'text-right')}>
                    <ActionMenu
                      etiqueta={`Acciones para ${a.nombre}`}
                      acciones={[
                        {
                          etiqueta: 'Ver puestos',
                          icono: <ListTree />,
                          onSeleccionar: () => {
                            setPestana('puestos')
                            setTexto('')
                            setEstado('')
                            setFiltroArea(a.id)
                          },
                        },
                        {
                          etiqueta: 'Agregar puesto',
                          icono: <Plus />,
                          deshabilitada: !a.activa && 'Reactívala primero',
                          onSeleccionar: () => nuevoPuesto(a.id),
                        },
                        {
                          etiqueta: 'Editar área',
                          icono: <Pencil />,
                          deshabilitada: !a.activa && 'Reactívala primero',
                          onSeleccionar: () => setEditandoArea(a),
                        },
                        a.activa
                          ? {
                              etiqueta: 'Desactivar área',
                              icono: <CircleX />,
                              destructiva: true,
                              onSeleccionar: () =>
                                abrir({ tipo: 'area', accion: 'desactivar', item: a }),
                            }
                          : {
                              etiqueta: 'Reactivar área',
                              icono: <CircleCheck />,
                              onSeleccionar: () =>
                                abrir({ tipo: 'area', accion: 'reactivar', item: a }),
                            },
                        {
                          etiqueta: 'Eliminar área',
                          icono: <Trash2 />,
                          destructiva: true,
                          onSeleccionar: () => abrir({ tipo: 'area', accion: 'eliminar', item: a }),
                        },
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </DataTable>
          )}
        </DataPanel>
      </div>

      {editandoArea && (
        <AreaModal
          area={editandoArea === 'nueva' ? undefined : editandoArea}
          onCerrar={() => setEditandoArea(null)}
          onGuardada={(area) => {
            notify.success(
              editandoArea === 'nueva' ? 'Área creada' : 'Área actualizada',
              area.nombre,
            )
            setEditandoArea(null)
            recargarTodo()
          }}
        />
      )}

      {editandoPuesto && areas && (
        <PuestoModal
          puesto={editandoPuesto.puesto}
          areaInicial={editandoPuesto.areaId}
          areas={areas}
          onCerrar={() => setEditandoPuesto(null)}
          onGuardado={(puesto) => {
            notify.success(
              editandoPuesto.puesto ? 'Puesto actualizado' : 'Puesto creado',
              `${puesto.nombre} · ${puesto.area?.nombre ?? ''}`,
            )
            setEditandoPuesto(null)
            reemplazarPuesto(puesto)
            // Los conteos de puestos por área cambian.
            void listarAreas()
              .then(setAreas)
              .catch(() => {})
          }}
        />
      )}

      <DialogoPendiente
        pendiente={pendiente}
        cargando={guardandoAccion}
        error={errorAccion}
        onCerrar={() => setPendiente(null)}
        onConfirmar={() => void confirmar()}
        onDesactivarEnVez={(p) => abrir({ ...p, accion: 'desactivar' } as Pendiente)}
      />
    </AdminLayout>
  )
}

/**
 * Confirmación de desactivar, reactivar o eliminar. HU-15 CA2: si el puesto (o el
 * área) tiene trabajadores, no se ofrece eliminar sino desactivar.
 */
function DialogoPendiente({
  pendiente,
  cargando,
  error,
  onCerrar,
  onConfirmar,
  onDesactivarEnVez,
}: {
  pendiente: Pendiente | null
  cargando: boolean
  error: string | null
  onCerrar: () => void
  onConfirmar: () => void
  onDesactivarEnVez: (p: Pendiente) => void
}) {
  if (!pendiente)
    return (
      <ConfirmDialog
        abierto={false}
        titulo=""
        textoConfirmar=""
        onCerrar={onCerrar}
        onConfirmar={onConfirmar}
      >
        <p />
      </ConfirmDialog>
    )
  const { tipo, accion, item } = pendiente
  const esPuesto = tipo === 'puesto'
  const nombre = <strong className="font-medium text-ds-text">{item.nombre}</strong>
  const trabajadores = item.usuarios
  const puestosDelArea = esPuesto ? 0 : (item as AreaDto).puestos
  const activo = esPuesto ? (item as PuestoDto).activo : (item as AreaDto).activa

  if (accion === 'eliminar' && (trabajadores > 0 || puestosDelArea > 0)) {
    const motivo =
      trabajadores > 0
        ? `tiene ${cantidad(trabajadores, 'trabajador asignado', 'trabajadores asignados')}`
        : `tiene ${cantidad(puestosDelArea, 'puesto registrado', 'puestos registrados')}`
    return (
      <ConfirmDialog
        abierto
        titulo={`No se puede eliminar ${esPuesto ? 'el puesto' : 'el área'}`}
        textoConfirmar={activo ? `Desactivar ${esPuesto ? 'puesto' : 'área'}` : 'Entendido'}
        destructiva={activo}
        onCerrar={onCerrar}
        onConfirmar={() => (activo ? onDesactivarEnVez(pendiente) : onCerrar())}
      >
        <p>
          {nombre} {motivo}.{' '}
          {activo
            ? `Puedes desactivar${esPuesto ? 'lo' : 'la'}: deja de admitir trabajadores nuevos y conserva su historial.`
            : `Ya está ${esPuesto ? 'inactivo' : 'inactiva'} y conserva su historial.`}
        </p>
      </ConfirmDialog>
    )
  }

  const textos = {
    desactivar: {
      titulo: `Desactivar ${esPuesto ? 'puesto' : 'área'}`,
      cuerpo: esPuesto ? (
        <p>
          {nombre} dejará de admitir trabajadores nuevos.
          {trabajadores > 0 &&
            ` ${trabajadores === 1 ? 'Su trabajador actual sigue asignado' : `Sus ${trabajadores.toLocaleString('es-PE')} trabajadores actuales siguen asignados`}.`}{' '}
          Puedes reactivarlo cuando quieras.
        </p>
      ) : (
        <p>
          {nombre} y sus puestos dejarán de admitir trabajadores nuevos. Los trabajadores actuales
          siguen asignados y puedes reactivarla cuando quieras.
        </p>
      ),
    },
    reactivar: {
      titulo: `Reactivar ${esPuesto ? 'puesto' : 'área'}`,
      cuerpo: (
        <p>
          {nombre} volverá a admitir trabajadores nuevos
          {esPuesto && (item as PuestoDto).area && !(item as PuestoDto).area!.activa
            ? ' cuando su área se reactive'
            : ''}
          .
        </p>
      ),
    },
    eliminar: {
      titulo: `Eliminar ${esPuesto ? 'puesto' : 'área'}`,
      cuerpo: <p>{nombre} se eliminará definitivamente. Esta acción no se puede deshacer.</p>,
    },
  }[accion]

  return (
    <ConfirmDialog
      abierto
      titulo={textos.titulo}
      textoConfirmar={textos.titulo.split(' ')[0]}
      destructiva={accion !== 'reactivar'}
      cargando={cargando}
      error={error}
      onCerrar={onCerrar}
      onConfirmar={onConfirmar}
    >
      {textos.cuerpo}
    </ConfirmDialog>
  )
}
