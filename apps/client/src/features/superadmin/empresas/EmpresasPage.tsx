import { LimiteMaterialModal } from './LimiteMaterialModal'
import { PlanLimitesModal } from './PlanLimitesModal'
import { usoEmpresas } from './limitesApi'
import { useCallback, useEffect, useState } from 'react'
import {
  Building2,
  Gauge,
  CircleCheck,
  CircleX,
  KeyRound,
  Palette,
  Plus,
  Search,
  SearchX,
  UserPlus,
  Users,
} from 'lucide-react'
import type { EmpresaListadoDto } from '@apollo/shared/src/dtos/empresa.dto'
import type { UsoEmpresaDto } from '@apollo/shared/src/dtos/limites.dto'
import { BarraUsoCompacta } from '../../../shared/components/ui/UsoLimite'
import { porcentajeUso } from '../../../shared/lib/usoLimite'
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
import {
  ConfirmDialog,
  CredentialDialog,
  type DatosCredencial,
} from '../../../shared/components/ui/Dialogs'
import { Alerta, Select } from '../../../shared/components/ui/Field'
import {
  claseCelda,
  claseControl,
  claseFila,
  claseLabel,
} from '../../../shared/components/ui/estilos'
import { AdministradorModal, NuevaEmpresaModal } from './EmpresaModales'
import { TemaEmpresaModal } from './TemaEmpresaModal'
import { PanelEmpresa } from './PanelEmpresa'
import {
  cambiarEstadoEmpresa,
  listarEmpresas,
  restablecerPasswordAdministrador,
} from './empresasApi'

const COLUMNAS = [
  { titulo: 'Empresa' },
  { titulo: 'RUC' },
  { titulo: 'Subdominio' },
  { titulo: 'Administrador' },
  { titulo: 'Plan y uso' },
  { titulo: 'Estado' },
  { titulo: 'Acción', className: 'w-[1%] text-right' },
]

/** Cierra la frase con punto salvo que ya termine en uno (p. ej. «S.A.C.»). */
const frase = (texto: string) => (texto.endsWith('.') ? texto : `${texto}.`)

const NOTAS_CREDENCIAL = [
  'La contraseña solo se muestra una vez.',
  'Ingresa el subdominio y el nombre de usuario en la pantalla de acceso.',
  'Deberá cambiarla al iniciar sesión.',
]

/** Logo real de la empresa en contenedor cuadrado; fallback neutro si falta o falla. */
function LogoEmpresa({ url }: { url: string | null }) {
  const [fallo, setFallo] = useState(false)
  return (
    <span className="flex size-[38px] shrink-0 items-center justify-center overflow-hidden rounded-ds-control border border-ds-border bg-ds-surface">
      {url && !fallo ? (
        <img
          src={url}
          alt=""
          className="size-full object-contain p-1"
          onError={() => setFallo(true)}
        />
      ) : (
        <Building2 aria-hidden className="size-[18px] text-ds-text-secondary" />
      )}
    </span>
  )
}

/** Suspender / reactivar (HU-02). El motivo es opcional y queda en la auditoría. */
function DialogoEstado({
  empresa,
  onCerrar,
  onHecho,
}: {
  empresa: EmpresaListadoDto | null
  onCerrar: () => void
  onHecho: () => void
}) {
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const suspender = empresa?.estado === 'ACTIVA'

  useEffect(() => {
    setMotivo('')
    setError(null)
    setGuardando(false)
  }, [empresa?.id])

  // Accesibilidad: el foco entra al diálogo al abrirlo y vuelve al botón que lo abrió al cerrarlo.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    document.getElementById('motivo')?.focus()
    return () => anterior?.focus()
  }, [])

  async function confirmar() {
    if (!empresa || guardando) return
    setGuardando(true)
    setError(null)
    try {
      await cambiarEstadoEmpresa(empresa.id, suspender ? 'suspender' : 'reactivar', motivo)
      notify.success(suspender ? 'Empresa suspendida' : 'Empresa reactivada', empresa.razonSocial)
      onHecho()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ConfirmDialog
      abierto={!!empresa}
      titulo={suspender ? 'Suspender empresa' : 'Reactivar empresa'}
      textoConfirmar={suspender ? 'Suspender' : 'Reactivar'}
      destructiva={suspender}
      cargando={guardando}
      error={error}
      onCerrar={onCerrar}
      onConfirmar={() => void confirmar()}
    >
      {empresa && (
        <>
          <p>
            {suspender ? (
              <>
                Los usuarios de{' '}
                <strong className="font-medium text-ds-text">{empresa.razonSocial}</strong> no
                podrán iniciar sesión y se cerrarán las sesiones abiertas. No se elimina ningún
                dato.
              </>
            ) : (
              <>
                Los usuarios de{' '}
                <strong className="font-medium text-ds-text">{empresa.razonSocial}</strong>{' '}
                recuperarán el acceso con toda su información.
              </>
            )}
          </p>
          <div>
            <label htmlFor="motivo" className={claseLabel}>
              Motivo (opcional)
            </label>
            <textarea
              id="motivo"
              aria-describedby="motivo-ayuda"
              data-autofocus
              rows={3}
              maxLength={500}
              value={motivo}
              onChange={(e) => setMotivo(e.target.value)}
              className={cn(claseControl, 'h-auto resize-y py-2.5')}
            />
            <p id="motivo-ayuda" className="mt-1.5 text-[12px] text-ds-text-secondary">
              Este motivo queda en la bitácora. No escribas contraseñas ni credenciales.
            </p>
          </div>
        </>
      )}
    </ConfirmDialog>
  )
}

/** Restablece la contraseña del administrador: confirma y luego muestra la credencial una vez. */
function DialogoRestablecerAdmin({
  empresa,
  onCerrar,
  onHecho,
}: {
  empresa: EmpresaListadoDto | null
  onCerrar: () => void
  onHecho: (credencial: DatosCredencial) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const admin = empresa?.administrador

  useEffect(() => {
    setError(null)
    setGuardando(false)
  }, [empresa?.id])

  async function confirmar() {
    if (!empresa || guardando) return
    setGuardando(true)
    setError(null)
    try {
      const r = await restablecerPasswordAdministrador(empresa.id)
      notify.success('Contraseña restablecida', r.usuario.usuario)
      onHecho({
        titulo: 'Contraseña restablecida',
        descripcion: frase(`Nueva contraseña temporal del administrador de ${empresa.razonSocial}`),
        filas: [
          { etiqueta: 'Nombre completo', valor: `${r.usuario.nombres} ${r.usuario.apellidos}` },
          { etiqueta: 'Nombre de usuario', valor: r.usuario.usuario },
          { etiqueta: 'Subdominio de la empresa', valor: empresa.subdominio },
        ],
        password: r.passwordTemporal,
        notas: NOTAS_CREDENCIAL,
      })
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo restablecer la contraseña')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <ConfirmDialog
      abierto={!!empresa && !!admin}
      titulo="Restablecer contraseña del administrador"
      textoConfirmar="Restablecer"
      cargando={guardando}
      error={error}
      onCerrar={onCerrar}
      onConfirmar={() => void confirmar()}
    >
      {empresa && admin && (
        <p>
          <strong className="font-medium text-ds-text">
            {admin.nombres} {admin.apellidos}
          </strong>{' '}
          (@{admin.usuario}) de {empresa.razonSocial} recibirá una nueva contraseña temporal y
          deberá cambiarla en su próximo ingreso. La anterior dejará de funcionar y se cerrarán sus
          sesiones abiertas.
        </p>
      )}
    </ConfirmDialog>
  )
}

/** HU-03: alguna barra de la empresa en 80 % o más. */
const cercaDelLimite = (uso: UsoEmpresaDto | undefined) =>
  !!uso?.recursos.some((r) => porcentajeUso(r.uso, r.limite) >= 80)

const normalizar = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()

export function EmpresasPage() {
  const [empresas, setEmpresas] = useState<EmpresaListadoDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorListado, setErrorListado] = useState<string | null>(null)
  const [busqueda, setBusqueda] = useState('')
  const [estado, setEstado] = useState<'' | 'ACTIVA' | 'SUSPENDIDA'>('')
  const [nueva, setNueva] = useState(false)
  const [paraAdmin, setParaAdmin] = useState<Pick<
    EmpresaListadoDto,
    'id' | 'razonSocial' | 'subdominio'
  > | null>(null)
  const [confirmar, setConfirmar] = useState<EmpresaListadoDto | null>(null)
  const [restablecer, setRestablecer] = useState<EmpresaListadoDto | null>(null)
  const [paraLimite, setParaLimite] = useState<EmpresaListadoDto | null>(null)
  const [paraTema, setParaTema] = useState<EmpresaListadoDto | null>(null)
  const [credencial, setCredencial] = useState<DatosCredencial | null>(null)
  const [paraPlan, setParaPlan] = useState<EmpresaListadoDto | null>(null)
  const [usos, setUsos] = useState<Map<string, UsoEmpresaDto> | null>(null)
  const [soloCerca, setSoloCerca] = useState(false)
  const [empresaSeleccionada, setEmpresaSeleccionada] = useState<EmpresaListadoDto | null>(null)

  // El uso es secundario: si falla, el listado se muestra igual sin la columna llena.
  const cargarUso = useCallback(async () => {
    try {
      setUsos(new Map((await usoEmpresas()).map((u) => [u.empresaId, u])))
    } catch {
      setUsos(new Map())
    }
  }, [])

  const cargar = useCallback(async () => {
    void cargarUso()
    try {
      setEmpresas(await listarEmpresas())
      setErrorListado(null)
    } catch (e) {
      setErrorListado(e instanceof Error ? e.message : 'No se pudo cargar el listado')
    } finally {
      setCargando(false)
    }
  }, [cargarUso])

  useEffect(() => {
    void cargar()
  }, [cargar])

  // El API devuelve todas las empresas: indicadores y filtros se calculan sobre el total real.
  const activas = empresas.filter((e) => e.estado === 'ACTIVA').length
  const termino = normalizar(busqueda.trim())
  const visibles = empresas.filter(
    (e) =>
      (!estado || e.estado === estado) &&
      (!soloCerca || cercaDelLimite(usos?.get(e.id))) &&
      (!termino || normalizar(e.razonSocial).includes(termino) || e.ruc.includes(termino)),
  )
  const valor = (n: number) => (cargando || errorListado ? null : n)
  const filtrando = !!(termino || estado || soloCerca)

  if (empresaSeleccionada)
    return (
      <AdminLayout rol="SUPERADMIN" modulo="Empresas">
        <PanelEmpresa
          empresa={empresaSeleccionada}
          volver={() => {
            setEmpresaSeleccionada(null)
            void cargar()
          }}
        />
      </AdminLayout>
    )

  return (
    <AdminLayout rol="SUPERADMIN" modulo="Empresas">
      <PageHeader
        titulo="Empresas"
        descripcion="Administra las empresas de la plataforma."
        accion={
          <Button onClick={() => setNueva(true)}>
            <Plus aria-hidden />
            Nueva empresa
          </Button>
        }
      />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <StatCard
          destacada
          etiqueta="Total empresas"
          valor={valor(empresas.length)}
          icono={<Building2 />}
        />
        <StatCard etiqueta="Activas" valor={valor(activas)} icono={<CircleCheck />} tono="exito" />
        <StatCard
          etiqueta="Suspendidas"
          valor={valor(empresas.length - activas)}
          icono={<CircleX />}
        />
      </div>

      <DataPanel
        titulo="Listado de empresas"
        contador={
          !cargando && !errorListado
            ? `${empresas.length.toLocaleString('es-PE')} ${empresas.length === 1 ? 'registro' : 'registros'}`
            : undefined
        }
        toolbar={
          <div
            role="search"
            aria-label="Buscar empresas"
            className="flex flex-col gap-3 md:flex-row"
          >
            <div className="relative min-w-0 flex-1">
              <label htmlFor="buscar-empresas" className="sr-only">
                Buscar por razón social o RUC
              </label>
              <Search
                aria-hidden
                className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
              />
              <input
                id="buscar-empresas"
                type="search"
                value={busqueda}
                maxLength={200}
                autoComplete="off"
                placeholder="Buscar empresa o RUC"
                className={cn(claseControl, 'pl-10')}
                onChange={(e) => setBusqueda(e.target.value)}
              />
            </div>
            <div className="md:w-48">
              <label htmlFor="filtro-estado-empresa" className="sr-only">
                Estado
              </label>
              <Select
                id="filtro-estado-empresa"
                value={estado}
                onChange={(e) => setEstado(e.target.value as typeof estado)}
              >
                <option value="">Todos los estados</option>
                <option value="ACTIVA">Activas</option>
                <option value="SUSPENDIDA">Suspendidas</option>
              </Select>
            </div>
            <div className="md:w-56">
              <label htmlFor="filtro-uso-empresa" className="sr-only">
                Uso del plan
              </label>
              <Select
                id="filtro-uso-empresa"
                value={soloCerca ? 'cerca' : ''}
                onChange={(e) => setSoloCerca(e.target.value === 'cerca')}
              >
                <option value="">Todo uso del plan</option>
                <option value="cerca">Cerca del límite (≥ 80 %)</option>
              </Select>
            </div>
          </div>
        }
        pie={
          !cargando && !errorListado && empresas.length > 0 ? (
            <p className="text-[13px] text-ds-text-secondary">
              Mostrando {visibles.length.toLocaleString('es-PE')} de{' '}
              {empresas.length.toLocaleString('es-PE')} registros
            </p>
          ) : undefined
        }
      >
        {errorListado && (
          <div className="px-4 pb-4">
            <Alerta>
              {errorListado}{' '}
              <button
                type="button"
                className="font-medium underline"
                onClick={() => {
                  setCargando(true)
                  void cargar()
                }}
              >
                Reintentar
              </button>
            </Alerta>
          </div>
        )}
        <DataTable
          etiqueta="Empresas de la plataforma"
          columnas={COLUMNAS}
          estado={
            cargando ? (
              <EmptyState titulo="Cargando empresas…" />
            ) : !errorListado && empresas.length === 0 ? (
              <EmptyState
                icono={<Building2 />}
                titulo="Aún no hay empresas registradas"
                descripcion="Registra la primera empresa para empezar."
                accion={
                  <Button variante="outline" onClick={() => setNueva(true)}>
                    <Plus aria-hidden />
                    Nueva empresa
                  </Button>
                }
              />
            ) : empresas.length > 0 && visibles.length === 0 && filtrando ? (
              <EmptyState
                icono={<SearchX />}
                titulo="Sin resultados"
                descripcion="Ninguna empresa coincide con la búsqueda."
                accion={
                  <Button
                    variante="outline"
                    onClick={() => {
                      setBusqueda('')
                      setEstado('')
                      setSoloCerca(false)
                    }}
                  >
                    Limpiar filtros
                  </Button>
                }
              />
            ) : undefined
          }
        >
          {!cargando &&
            visibles.map((empresa) => {
              const activa = empresa.estado === 'ACTIVA'
              const admin = empresa.administrador
              const uso = usos?.get(empresa.id)
              return (
                <tr key={empresa.id} className={claseFila}>
                  <td className={claseCelda}>
                    <div className="flex items-center gap-3">
                      <LogoEmpresa url={empresa.logoUrl} />
                      <button
                        type="button"
                        className="max-w-[260px] truncate text-left font-medium hover:underline"
                        title={empresa.razonSocial}
                        onClick={() => setEmpresaSeleccionada(empresa)}
                      >
                        {empresa.razonSocial}
                      </button>
                    </div>
                  </td>
                  <td className={cn(claseCelda, 'whitespace-nowrap tabular-nums')}>
                    {empresa.ruc}
                  </td>
                  <td className={claseCelda}>{empresa.subdominio}</td>
                  <td className={claseCelda}>
                    {admin ? (
                      <div className="flex flex-col">
                        <span>
                          {admin.nombres} {admin.apellidos}
                        </span>
                        <span className="text-[12px] text-ds-text-secondary">@{admin.usuario}</span>
                      </div>
                    ) : (
                      <span className="text-ds-text-secondary">Sin administrador</span>
                    )}
                  </td>
                  <td className={claseCelda}>
                    {uso ? (
                      <button
                        type="button"
                        className="-m-1 flex flex-col gap-1 rounded-ds-control p-1 text-left hover:bg-ds-input"
                        onClick={() => setParaPlan(empresa)}
                        aria-label={`Plan ${uso.plan}${uso.personalizado ? ' personalizado' : ''} de ${empresa.razonSocial}: ver o editar límites`}
                      >
                        <span className="text-[12px] font-medium">
                          {uso.plan}
                          {uso.personalizado && (
                            <span className="ml-1.5 font-normal text-ds-text-secondary">
                              · personalizado
                            </span>
                          )}
                        </span>
                        {uso.recursos.map((r) => (
                          <BarraUsoCompacta key={r.recurso} {...r} />
                        ))}
                      </button>
                    ) : (
                      <span className="text-ds-text-secondary">{usos ? '—' : 'Cargando…'}</span>
                    )}
                  </td>
                  <td className={claseCelda}>
                    <StatusBadge activo={activa}>{activa ? 'Activa' : 'Suspendida'}</StatusBadge>
                  </td>
                  <td className={cn(claseCelda, 'text-right')}>
                    <ActionMenu
                      etiqueta={`Acciones para ${empresa.razonSocial}`}
                      acciones={[
                        {
                          etiqueta: 'Ver usuarios y capacitaciones',
                          icono: <Users />,
                          onSeleccionar: () => setEmpresaSeleccionada(empresa),
                        },
                        admin
                          ? {
                              etiqueta: 'Restablecer clave del administrador',
                              icono: <KeyRound />,
                              onSeleccionar: () => setRestablecer(empresa),
                            }
                          : {
                              etiqueta: 'Registrar administrador',
                              icono: <UserPlus />,
                              onSeleccionar: () => setParaAdmin(empresa),
                            },
                        {
                          etiqueta: 'Colores de la empresa',
                          icono: <Palette />,
                          onSeleccionar: () => setParaTema(empresa),
                        },
                        {
                          etiqueta: 'Plan y límites',
                          icono: <Gauge />,
                          onSeleccionar: () => setParaPlan(empresa),
                        },
                        {
                          etiqueta: 'Límite por archivo',
                          icono: <Building2 />,
                          onSeleccionar: () => setParaLimite(empresa),
                        },
                        activa
                          ? {
                              etiqueta: 'Suspender empresa',
                              icono: <CircleX />,
                              destructiva: true,
                              onSeleccionar: () => setConfirmar(empresa),
                            }
                          : {
                              etiqueta: 'Reactivar empresa',
                              icono: <CircleCheck />,
                              onSeleccionar: () => setConfirmar(empresa),
                            },
                      ]}
                    />
                  </td>
                </tr>
              )
            })}
        </DataTable>
      </DataPanel>

      {nueva && (
        <NuevaEmpresaModal
          onCerrar={() => setNueva(false)}
          onCreada={(empresa) => {
            setNueva(false)
            notify.success('Empresa creada', `${empresa.razonSocial} quedó Activa`)
            void cargar()
            // Flujo original: tras crear la empresa se ofrece registrar su primer administrador.
            setParaAdmin(empresa)
          }}
        />
      )}

      {paraAdmin && (
        <AdministradorModal
          key={paraAdmin.id}
          empresa={paraAdmin}
          onCerrar={() => setParaAdmin(null)}
          onCreado={(r) => {
            setParaAdmin(null)
            void cargar()
            setCredencial({
              titulo: '¡Administrador creado!',
              descripcion: frase(`Es el administrador de ${paraAdmin.razonSocial}`),
              filas: [
                {
                  etiqueta: 'Nombre completo',
                  valor: `${r.usuario.nombres} ${r.usuario.apellidos}`,
                },
                { etiqueta: 'Correo electrónico', valor: r.usuario.email },
                { etiqueta: 'Nombre de usuario', valor: r.usuario.usuario },
                { etiqueta: 'Subdominio de la empresa', valor: paraAdmin.subdominio },
              ],
              password: r.passwordTemporal,
              notas: NOTAS_CREDENCIAL,
            })
          }}
        />
      )}

      <DialogoEstado
        empresa={confirmar}
        onCerrar={() => setConfirmar(null)}
        onHecho={() => {
          setConfirmar(null)
          void cargar()
        }}
      />
      <DialogoRestablecerAdmin
        empresa={restablecer}
        onCerrar={() => setRestablecer(null)}
        onHecho={(c) => {
          setRestablecer(null)
          setCredencial(c)
        }}
      />
      {paraLimite && (
        <LimiteMaterialModal
          key={paraLimite.id}
          empresaId={paraLimite.id}
          nombre={paraLimite.razonSocial}
          onCerrar={() => setParaLimite(null)}
        />
      )}
      {paraPlan && (
        <PlanLimitesModal
          key={paraPlan.id}
          empresaId={paraPlan.id}
          nombre={paraPlan.razonSocial}
          onCerrar={() => setParaPlan(null)}
          onGuardado={() => {
            notify.success('Límites guardados', 'Se aplican de inmediato')
            setParaPlan(null)
            void cargarUso()
          }}
        />
      )}
      {paraTema && (
        <TemaEmpresaModal
          key={paraTema.id}
          empresa={paraTema}
          onCerrar={() => setParaTema(null)}
          onGuardado={() => {
            notify.success(
              'Colores guardados',
              'Sus usuarios verán el nuevo tema al volver a la aplicación',
            )
            setParaTema(null)
            void cargar()
          }}
        />
      )}
      <CredentialDialog datos={credencial} onCerrar={() => setCredencial(null)} />
    </AdminLayout>
  )
}
