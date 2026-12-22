import { useCallback, useEffect, useId, useRef, useState } from 'react'
import {
  CircleCheck,
  CircleX,
  ArrowRightLeft,
  FileUp,
  History,
  BookOpen,
  KeyRound,
  ListFilter,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  UserX,
  Users,
} from 'lucide-react'
import type {
  BuscarUsuariosFiltros,
  BuscarUsuariosResponseDto,
  CatalogoItemDto,
  TipoCatalogo,
  UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'
import { cn } from '../../../shared/lib/cn'
import { esAccesoDenegado } from '../../../shared/lib/respuestaApi'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { ActionMenu } from '../../../shared/components/ui/ActionMenu'
import { Button } from '../../../shared/components/ui/Button'
import {
  Avatar,
  DataPanel,
  DataTable,
  EmptyState,
  PageHeader,
  Pagination,
  StatCard,
  StatusBadge,
} from '../../../shared/components/ui/DataDisplay'
import {
  ConfirmDialog,
  CredentialDialog,
  type DatosCredencial,
} from '../../../shared/components/ui/Dialogs'
import { Alerta } from '../../../shared/components/ui/Field'
import { Combobox, type OpcionCombobox } from '../../../shared/components/ui/Combobox'
import {
  claseCelda,
  claseControl,
  claseFila,
  claseLabel,
  iniciales,
} from '../../../shared/components/ui/estilos'
import { NuevoUsuarioModal } from './NuevoUsuarioModal'
import { CargaUsuariosModal } from './CargaUsuariosModal'
import { CambiarPuestoModal } from './CambiarPuestoModal'
import { HistorialPuestoModal } from './HistorialPuestoModal'
import { HistorialCapacitacionesModal } from './HistorialCapacitacionesModal'
import { EditarUsuarioModal } from './EditarUsuarioModal'
import { MAX_USUARIOS_CAMBIO } from '@apollo/shared/src/dtos/cambio-puesto.dto'
import {
  buscarUsuarios,
  cambiarActivoUsuario,
  editarUsuario,
  listarCatalogo,
  restablecerPassword,
} from './usuariosApi'

const ROLES: Record<UsuarioListadoDto['rol'], string> = {
  ADMINISTRADOR_EMPRESA: 'Administrador',
  SUPERVISOR: 'Supervisor',
  TRABAJADOR: 'Trabajador',
}

const COLUMNAS = [
  { titulo: 'Seleccionar', oculto: true, className: 'w-[1%] pr-0' },
  { titulo: 'Nombre / Usuario' },
  { titulo: 'Documento' },
  { titulo: 'Rol' },
  { titulo: 'Sede / Área' },
  { titulo: 'Puesto' },
  { titulo: 'Estado' },
  { titulo: 'Acciones', className: 'w-[1%] text-right' },
]

/** Valores de la barra de búsqueda: '' significa «sin filtrar». */
interface Filtros {
  /** Búsqueda principal: nombre o usuario; si son solo dígitos, se busca como DNI. */
  texto: string
  estado: '' | 'activo' | 'inactivo'
  sedeId: string
  puestoId: string
  /** Documento explícito (DNI o CE alfanumérico) desde el panel de filtros. */
  documento: string
}
const FILTROS_VACIOS: Filtros = { texto: '', estado: '', sedeId: '', puestoId: '', documento: '' }
const OPCIONES_ESTADO: OpcionCombobox[] = [
  { valor: 'activo', etiqueta: 'Activos' },
  { valor: 'inactivo', etiqueta: 'Inactivos' },
]

/**
 * Traduce la barra a los filtros del API (HU-10). El API exige al menos un
 * filtro y un nombre de 2+ letras: se valida aquí para no hacer peticiones inválidas.
 */
function aFiltrosApi(f: Filtros): { filtros: BuscarUsuariosFiltros | null; aviso?: string } {
  const r: BuscarUsuariosFiltros = {}
  const texto = f.texto.trim()
  const documento = f.documento.trim().toUpperCase()
  let aviso: string | undefined
  if (documento) {
    if (/^[A-Z0-9]{1,12}$/.test(documento)) r.documento = documento
    else aviso = 'El documento solo admite letras y números.'
  }
  if (texto) {
    if (/^\d{1,12}$/.test(texto) && !r.documento) r.documento = texto
    else if (texto.length >= 2) r.nombre = texto
    else aviso = 'Escribe al menos 2 letras del nombre o usuario.'
  }
  if (f.sedeId) r.sedeId = f.sedeId
  if (f.puestoId) r.puestoId = f.puestoId
  if (f.estado) r.estado = f.estado
  return { filtros: Object.keys(r).length ? r : null, aviso }
}

type Accion = 'desactivar' | 'reactivar' | 'restablecer'

const TEXTO_ACCION: Record<Accion, { titulo: string; boton: string; detalle: string }> = {
  desactivar: {
    titulo: 'Desactivar usuario',
    boton: 'Desactivar',
    detalle:
      'no podrá iniciar sesión y se cerrarán sus sesiones abiertas. Su historial se conserva y puedes reactivarlo cuando quieras.',
  },
  reactivar: {
    titulo: 'Reactivar usuario',
    boton: 'Reactivar',
    detalle: 'podrá volver a iniciar sesión con su contraseña actual.',
  },
  restablecer: {
    titulo: 'Restablecer contraseña',
    boton: 'Restablecer',
    detalle:
      'recibirá una nueva contraseña temporal y deberá cambiarla en su próximo ingreso. La contraseña anterior deja de funcionar.',
  },
}

const NOTAS_CREDENCIAL = [
  'La contraseña solo se muestra una vez.',
  'Deberá cambiarla al iniciar sesión.',
]

function credencialDe(
  titulo: string,
  descripcion: string,
  u: Pick<UsuarioListadoDto, 'nombres' | 'apellidos' | 'usuario'>,
  password: string,
): DatosCredencial {
  return {
    titulo,
    descripcion,
    filas: [
      { etiqueta: 'Nombre completo', valor: `${u.nombres} ${u.apellidos}` },
      { etiqueta: 'Nombre de usuario', valor: u.usuario },
    ],
    password,
    notas: NOTAS_CREDENCIAL,
  }
}

/** Indicadores reales de la empresa: el API devuelve el total de cada estado (tamaño de página 1). */
function useIndicadores() {
  const [valores, setValores] = useState<{ activos: number; inactivos: number } | null>(null)
  const [error, setError] = useState<unknown>(null)
  const cargar = useCallback(async () => {
    try {
      const [activos, inactivos] = await Promise.all([
        buscarUsuarios({ estado: 'activo' }, 1, 1),
        buscarUsuarios({ estado: 'inactivo' }, 1, 1),
      ])
      setValores({ activos: activos.total, inactivos: inactivos.total })
      setError(null)
    } catch (fallo) {
      setValores(null)
      setError(fallo)
    }
  }, [])
  useEffect(() => {
    void cargar()
  }, [cargar])
  return { valores, error, recargar: cargar }
}

export function UsuariosPage() {
  const [catalogos, setCatalogos] = useState<Record<TipoCatalogo, CatalogoItemDto[]>>({
    sedes: [],
    areas: [],
    puestos: [],
  })
  const [errorCatalogos, setErrorCatalogos] = useState<string | null>(null)
  // CP-076 (HU-10 CA-01): `filtros` es lo que el usuario está escribiendo; la
  // búsqueda usa `aplicados`, que solo cambia al pulsar «Buscar» (o Enter).
  const [filtros, setFiltros] = useState(FILTROS_VACIOS)
  const [aplicados, setAplicados] = useState(FILTROS_VACIOS)
  const [pagina, setPagina] = useState(1)
  const [version, setVersion] = useState(0)
  const [resultado, setResultado] = useState<BuscarUsuariosResponseDto | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [accesoDenegado, setAccesoDenegado] = useState(false)
  const [panelFiltros, setPanelFiltros] = useState(false)
  const [nuevo, setNuevo] = useState(false)
  const [carga, setCarga] = useState(false)
  const [credencial, setCredencial] = useState<DatosCredencial | null>(null)
  const [pendiente, setPendiente] = useState<{ usuario: UsuarioListadoDto; accion: Accion } | null>(
    null,
  )
  const [guardandoAccion, setGuardandoAccion] = useState(false)
  const [errorAccion, setErrorAccion] = useState<string | null>(null)
  // HU-16: selección para el cambio masivo (se conserva al cambiar de página).
  const [seleccion, setSeleccion] = useState<Map<string, UsuarioListadoDto>>(new Map())
  const [paraCambio, setParaCambio] = useState<UsuarioListadoDto[] | null>(null)
  const [paraHistorial, setParaHistorial] = useState<UsuarioListadoDto | null>(null)
  const [paraHistorialCapacitaciones, setParaHistorialCapacitaciones] =
    useState<UsuarioListadoDto | null>(null)
  const [paraEditar, setParaEditar] = useState<UsuarioListadoDto | null>(null)
  const indicadores = useIndicadores()
  const bloqueado = accesoDenegado || esAccesoDenegado(indicadores.error)
  const idPanel = useId()
  const peticion = useRef(0)
  const yo = obtenerUsuarioSesion()?.id

  const { aviso } = aFiltrosApi(filtros)
  const { filtros: filtrosApi } = aFiltrosApi(aplicados)
  const clave = filtrosApi ? JSON.stringify(filtrosApi) : ''
  /** Hay cambios escritos que todavía no se buscaron. */
  const pendientes = JSON.stringify(filtros) !== JSON.stringify(aplicados)

  const cargarCatalogos = useCallback(() => {
    setErrorCatalogos(null)
    void Promise.all([listarCatalogo('sedes'), listarCatalogo('areas'), listarCatalogo('puestos')])
      .then(([sedes, areas, puestos]) => setCatalogos({ sedes, areas, puestos }))
      .catch((e: unknown) => {
        if (esAccesoDenegado(e)) setAccesoDenegado(true)
        else
          setErrorCatalogos(e instanceof Error ? e.message : 'No se pudieron cargar los catálogos')
      })
  }, [])
  useEffect(() => {
    cargarCatalogos()
  }, [cargarCatalogos])

  // Busca con los filtros aplicados (al pulsar «Buscar», al paginar o al recargar);
  // ignora respuestas obsoletas.
  useEffect(() => {
    if (bloqueado) return
    if (!clave) {
      peticion.current++
      setResultado(null)
      setCargando(false)
      setError(null)
      return
    }
    const id = ++peticion.current
    void (async () => {
      setCargando(true)
      try {
        const r = await buscarUsuarios(JSON.parse(clave) as BuscarUsuariosFiltros, pagina)
        if (id !== peticion.current) return
        setResultado(r)
        setError(null)
      } catch (e) {
        if (id !== peticion.current) return
        setResultado(null)
        if (esAccesoDenegado(e)) setAccesoDenegado(true)
        else setError(e instanceof Error ? e.message : 'No se pudo completar la búsqueda')
      } finally {
        if (id === peticion.current) setCargando(false)
      }
    })()
  }, [bloqueado, clave, pagina, version])

  /** Cambia los filtros en edición; no busca hasta pulsar «Buscar». */
  const actualizar = (cambios: Partial<Filtros>) => setFiltros((f) => ({ ...f, ...cambios }))
  /** Aplica unos filtros y busca desde la primera página. */
  const buscarCon = (f: Filtros) => {
    setFiltros(f)
    setAplicados(f)
    setPagina(1)
    setVersion((v) => v + 1)
  }
  const limpiar = () => buscarCon(FILTROS_VACIOS)
  const recargar = () => setVersion((v) => v + 1)

  // HU-16: selección para el cambio masivo de puesto.
  const seleccionables = (resultado?.items ?? []).filter((u) => u.id !== yo)
  const todosEnPagina =
    seleccionables.length > 0 && seleccionables.every((u) => seleccion.has(u.id))
  const algunoEnPagina = seleccionables.some((u) => seleccion.has(u.id))
  const alternar = (u: UsuarioListadoDto) =>
    setSeleccion((m) => {
      const nueva = new Map(m)
      if (nueva.has(u.id)) nueva.delete(u.id)
      else nueva.set(u.id, u)
      return nueva
    })
  const alternarPagina = () =>
    setSeleccion((m) => {
      const nueva = new Map(m)
      for (const u of seleccionables) {
        if (todosEnPagina) nueva.delete(u.id)
        else nueva.set(u.id, u)
      }
      return nueva
    })

  const agregarCatalogo = (tipo: TipoCatalogo, item: CatalogoItemDto) =>
    setCatalogos((c) => ({
      ...c,
      [tipo]: [...c[tipo], item].sort((a, b) =>
        a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base', numeric: true }),
      ),
    }))

  async function confirmarAccion() {
    if (!pendiente) return
    const { usuario, accion } = pendiente
    setGuardandoAccion(true)
    setErrorAccion(null)
    try {
      if (accion === 'restablecer') {
        const { passwordTemporal } = await restablecerPassword(usuario.id)
        setPendiente(null)
        setCredencial(
          credencialDe(
            'Contraseña restablecida',
            'Se generó una nueva contraseña temporal.',
            usuario,
            passwordTemporal,
          ),
        )
      } else {
        await cambiarActivoUsuario(usuario.id, accion === 'reactivar')
        notify.success(
          accion === 'reactivar' ? 'Usuario reactivado' : 'Usuario desactivado',
          usuario.usuario,
        )
        setPendiente(null)
        void indicadores.recargar()
      }
      recargar()
    } catch (e) {
      setErrorAccion(e instanceof Error ? e.message : 'No se pudo completar la operación')
    } finally {
      setGuardandoAccion(false)
    }
  }

  const secundarios = [filtros.sedeId, filtros.puestoId, filtros.documento].filter(Boolean).length
  const hayFiltros = Object.values(filtros).some(Boolean)
  const usuarios = resultado?.items ?? []
  const total = indicadores.valores
    ? indicadores.valores.activos + indicadores.valores.inactivos
    : null
  const desde = resultado && resultado.total > 0 ? (resultado.pagina - 1) * resultado.tamano + 1 : 0
  const hasta = resultado ? Math.min(resultado.pagina * resultado.tamano, resultado.total) : 0

  if (bloqueado)
    return (
      <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Usuarios">
        <PageHeader titulo="Usuarios" descripcion="Gestiona las cuentas de tu empresa." />
        <Alerta>
          Acceso denegado a Usuarios. Confirma con el responsable de la plataforma que tu cuenta
          esté vinculada a la empresa como administradora.
        </Alerta>
        <Button asChild variante="outline" className="self-start">
          <a href="/admin">Volver al inicio</a>
        </Button>
      </AdminLayout>
    )

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Usuarios">
      <PageHeader
        titulo="Usuarios"
        descripcion="Gestiona los usuarios y sus accesos dentro de tu empresa."
        accion={
          <div className="flex flex-wrap gap-2">
            <Button variante="outline" onClick={() => setCarga(true)}>
              <FileUp aria-hidden />
              Cargar Excel
            </Button>
            <Button onClick={() => setNuevo(true)}>
              <Plus aria-hidden />
              Nuevo usuario
            </Button>
          </div>
        }
      />

      {indicadores.error ? (
        <Alerta>
          No se pudieron cargar los indicadores.{' '}
          <button
            type="button"
            className="font-medium underline"
            onClick={() => void indicadores.recargar()}
          >
            Reintentar
          </button>
        </Alerta>
      ) : (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <StatCard destacada etiqueta="Total usuarios" valor={total} icono={<Users />} />
          <StatCard
            etiqueta="Activos"
            valor={indicadores.valores?.activos ?? null}
            icono={<CircleCheck />}
            tono="exito"
          />
          <StatCard
            etiqueta="Inactivos"
            valor={indicadores.valores?.inactivos ?? null}
            icono={<CircleX />}
          />
        </div>
      )}

      <DataPanel
        titulo="Listado de usuarios"
        contador={
          resultado
            ? `${resultado.total.toLocaleString('es-PE')} ${resultado.total === 1 ? 'registro' : 'registros'}`
            : undefined
        }
        toolbar={
          <form
            role="search"
            aria-label="Buscar usuarios"
            onSubmit={(e) => {
              e.preventDefault()
              buscarCon(filtros)
            }}
          >
            <div className="flex flex-col gap-3 xl:flex-row">
              <div className="relative min-w-0 flex-1">
                <label htmlFor="buscar-usuarios" className="sr-only">
                  Buscar por nombre, usuario o DNI
                </label>
                <Search
                  aria-hidden
                  className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
                />
                <input
                  id="buscar-usuarios"
                  type="search"
                  value={filtros.texto}
                  maxLength={100}
                  autoComplete="off"
                  placeholder="Buscar nombre, usuario o DNI"
                  className={cn(claseControl, 'pl-10')}
                  aria-describedby={aviso ? 'aviso-busqueda' : undefined}
                  onChange={(e) => actualizar({ texto: e.target.value })}
                />
              </div>
              <div className="flex flex-wrap gap-3">
                <div className="min-w-0 flex-1 xl:w-48 xl:flex-none">
                  <label htmlFor="filtro-estado" className="sr-only">
                    Estado
                  </label>
                  <Combobox
                    id="filtro-estado"
                    valor={filtros.estado}
                    textoTodos="Todos los estados"
                    opciones={OPCIONES_ESTADO}
                    onCambio={(estado) => actualizar({ estado: estado as Filtros['estado'] })}
                  />
                </div>
                <Button
                  variante="outline"
                  aria-expanded={panelFiltros}
                  aria-controls={idPanel}
                  onClick={() => setPanelFiltros((v) => !v)}
                >
                  <ListFilter aria-hidden />
                  Filtros
                  {secundarios > 0 && (
                    <span className="ml-0.5 inline-flex size-5 items-center justify-center rounded-full bg-ds-primary text-[11px] text-primary-foreground">
                      {secundarios}
                      <span className="sr-only"> activos</span>
                    </span>
                  )}
                </Button>
                <Button type="submit" variante={pendientes ? 'primary' : 'outline'}>
                  <Search aria-hidden />
                  Buscar
                </Button>
                {hayFiltros && (
                  <Button variante="ghost" onClick={limpiar} className="px-3">
                    <RotateCcw aria-hidden />
                    Limpiar
                  </Button>
                )}
              </div>
            </div>
            {aviso && (
              <p id="aviso-busqueda" className="mt-2 text-[12px] text-ds-text-secondary">
                {aviso}
              </p>
            )}
            <div
              id={idPanel}
              hidden={!panelFiltros}
              className="mt-3 grid grid-cols-1 gap-3 rounded-ds-control bg-ds-secondary p-3 sm:grid-cols-3"
            >
              <div>
                <label htmlFor="filtro-sede" className={claseLabel}>
                  Sede
                </label>
                <Combobox
                  id="filtro-sede"
                  valor={filtros.sedeId}
                  textoTodos="Todas las sedes"
                  opciones={catalogos.sedes.map((s) => ({ valor: s.id, etiqueta: s.nombre }))}
                  onCambio={(sedeId) => actualizar({ sedeId })}
                />
              </div>
              <div>
                <label htmlFor="filtro-puesto" className={claseLabel}>
                  Puesto
                </label>
                <Combobox
                  id="filtro-puesto"
                  valor={filtros.puestoId}
                  textoTodos="Todos los puestos"
                  opciones={catalogos.puestos.map((p) => ({ valor: p.id, etiqueta: p.nombre }))}
                  onCambio={(puestoId) => actualizar({ puestoId })}
                />
              </div>
              <div>
                <label htmlFor="filtro-documento" className={claseLabel}>
                  Documento (DNI / CE)
                </label>
                <input
                  id="filtro-documento"
                  className={claseControl}
                  value={filtros.documento}
                  maxLength={12}
                  autoComplete="off"
                  placeholder="Ej. 4567"
                  onChange={(e) =>
                    actualizar({
                      documento: e.target.value.toUpperCase().replace(/[^A-Za-z0-9]/g, ''),
                    })
                  }
                />
              </div>
            </div>
            {errorCatalogos && (
              <div className="mt-3">
                <Alerta>
                  {errorCatalogos}{' '}
                  <button type="button" className="font-medium underline" onClick={cargarCatalogos}>
                    Reintentar
                  </button>
                </Alerta>
              </div>
            )}
          </form>
        }
        pie={
          resultado && resultado.total > 0 ? (
            <>
              <p className="text-[13px] text-ds-text-secondary">
                Mostrando {desde.toLocaleString('es-PE')}–{hasta.toLocaleString('es-PE')} de{' '}
                {resultado.total.toLocaleString('es-PE')} registros
              </p>
              <Pagination
                pagina={resultado.pagina}
                paginas={resultado.paginas}
                deshabilitada={cargando}
                onPagina={setPagina}
              />
            </>
          ) : undefined
        }
      >
        {error && (
          <div className="px-4 pb-4">
            <Alerta>
              {error}{' '}
              <button type="button" className="font-medium underline" onClick={recargar}>
                Reintentar
              </button>
            </Alerta>
          </div>
        )}
        {seleccionables.length > 0 && (
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-ds-border px-4 py-2.5 text-[13px]">
            <label className="flex cursor-pointer items-center gap-2 text-ds-text">
              <input
                type="checkbox"
                className="size-4 accent-[var(--color-ds-accent)]"
                checked={todosEnPagina}
                ref={(el) => {
                  if (el) el.indeterminate = !todosEnPagina && algunoEnPagina
                }}
                onChange={() => alternarPagina()}
              />
              Seleccionar esta página
            </label>
            {seleccion.size > 0 && (
              <>
                <span className="text-ds-text-secondary">
                  {seleccion.size.toLocaleString('es-PE')} seleccionado
                  {seleccion.size === 1 ? '' : 's'}
                  {seleccion.size > MAX_USUARIOS_CAMBIO && ` (máximo ${MAX_USUARIOS_CAMBIO})`}
                </span>
                <button
                  type="button"
                  className="text-ds-text-secondary underline-offset-2 hover:text-ds-text hover:underline"
                  onClick={() => setSeleccion(new Map())}
                >
                  Limpiar
                </button>
                <Button
                  variante="outline"
                  className="ml-auto h-9"
                  disabled={seleccion.size > MAX_USUARIOS_CAMBIO}
                  onClick={() => setParaCambio([...seleccion.values()])}
                >
                  <ArrowRightLeft aria-hidden />
                  Cambiar puesto ({seleccion.size.toLocaleString('es-PE')})
                </Button>
              </>
            )}
          </div>
        )}
        <DataTable
          etiqueta="Usuarios de la empresa"
          columnas={COLUMNAS}
          ocupada={cargando && !!resultado}
          estado={
            !resultado && cargando ? (
              <EmptyState titulo="Buscando usuarios…" />
            ) : !resultado ? (
              <EmptyState
                icono={<Search />}
                titulo="Busca usuarios de tu empresa"
                descripcion="Escribe al menos 2 letras del nombre o usuario, un DNI, o elige un filtro de estado, sede o puesto, y pulsa «Buscar»."
                accion={
                  <Button
                    variante="outline"
                    onClick={() => buscarCon({ ...FILTROS_VACIOS, estado: 'activo' })}
                  >
                    Ver usuarios activos
                  </Button>
                }
              />
            ) : usuarios.length === 0 ? (
              <EmptyState
                icono={<UserX />}
                titulo="Sin resultados"
                descripcion="Ningún usuario cumple los filtros aplicados."
                accion={
                  <Button variante="outline" onClick={limpiar}>
                    Limpiar filtros
                  </Button>
                }
              />
            ) : undefined
          }
        >
          {usuarios.map((u) => (
            <tr
              key={u.id}
              className={cn(claseFila, seleccion.has(u.id) && 'bg-ds-accent-subtle/40')}
            >
              <td className={cn(claseCelda, 'pr-0')}>
                {u.id !== yo && (
                  <input
                    type="checkbox"
                    className="size-4 accent-[var(--color-ds-accent)]"
                    aria-label={`Seleccionar a ${u.nombres} ${u.apellidos}`}
                    checked={seleccion.has(u.id)}
                    onChange={() => alternar(u)}
                  />
                )}
              </td>
              <td className={claseCelda}>
                <div className="flex items-center gap-3">
                  <Avatar texto={iniciales(u.nombres, u.apellidos)} semilla={u.id} />
                  <div className="flex min-w-0 flex-col">
                    <span
                      className="max-w-[240px] truncate font-medium"
                      title={`${u.nombres} ${u.apellidos}`}
                    >
                      {u.nombres} {u.apellidos}
                    </span>
                    <span className="text-[12px] text-ds-text-secondary">@{u.usuario}</span>
                  </div>
                </div>
              </td>
              <td className={cn(claseCelda, 'whitespace-nowrap')}>
                {u.numeroDocumento ? (
                  <>
                    <span className="mr-1.5 text-[12px] text-ds-text-secondary">
                      {u.tipoDocumento}
                    </span>
                    {u.numeroDocumento}
                  </>
                ) : (
                  <span className="text-ds-text-secondary">—</span>
                )}
              </td>
              <td className={claseCelda}>{ROLES[u.rol]}</td>
              <td className={claseCelda}>
                <div className="flex flex-col">
                  <span>{u.sede?.nombre ?? '—'}</span>
                  <span className="text-[12px] text-ds-text-secondary">
                    {u.area?.nombre ?? '—'}
                  </span>
                </div>
              </td>
              <td className={claseCelda}>{u.puesto?.nombre ?? '—'}</td>
              <td className={claseCelda}>
                <StatusBadge activo={u.activo}>{u.activo ? 'Activo' : 'Inactivo'}</StatusBadge>
              </td>
              <td className={cn(claseCelda, 'text-right')}>
                {u.id === yo ? (
                  <span className="whitespace-nowrap text-[12px] text-ds-text-secondary">
                    Tu usuario
                  </span>
                ) : (
                  <ActionMenu
                    etiqueta={`Acciones para ${u.nombres} ${u.apellidos}`}
                    acciones={[
                      {
                        etiqueta: 'Editar datos',
                        icono: <Pencil />,
                        onSeleccionar: () => setParaEditar(u),
                      },
                      {
                        etiqueta: 'Cambiar puesto',
                        icono: <ArrowRightLeft />,
                        onSeleccionar: () => setParaCambio([u]),
                      },
                      {
                        etiqueta: 'Historial de puestos',
                        icono: <History />,
                        onSeleccionar: () => setParaHistorial(u),
                      },
                      ...(u.rol === 'TRABAJADOR'
                        ? [
                            {
                              etiqueta: 'Historial de capacitaciones',
                              icono: <BookOpen />,
                              onSeleccionar: () => setParaHistorialCapacitaciones(u),
                            },
                          ]
                        : []),
                      {
                        etiqueta: 'Restablecer clave',
                        icono: <KeyRound />,
                        deshabilitada: !u.activo && 'Reactívalo primero',
                        onSeleccionar: () => {
                          setErrorAccion(null)
                          setPendiente({ usuario: u, accion: 'restablecer' })
                        },
                      },
                      u.activo
                        ? {
                            etiqueta: 'Desactivar usuario',
                            icono: <CircleX />,
                            destructiva: true,
                            onSeleccionar: () => {
                              setErrorAccion(null)
                              setPendiente({ usuario: u, accion: 'desactivar' })
                            },
                          }
                        : {
                            etiqueta: 'Reactivar usuario',
                            icono: <CircleCheck />,
                            onSeleccionar: () => {
                              setErrorAccion(null)
                              setPendiente({ usuario: u, accion: 'reactivar' })
                            },
                          },
                    ]}
                  />
                )}
              </td>
            </tr>
          ))}
        </DataTable>
      </DataPanel>

      {nuevo && (
        <NuevoUsuarioModal
          catalogos={catalogos}
          onCatalogo={agregarCatalogo}
          onCerrar={() => setNuevo(false)}
          onCreado={(r) => {
            setNuevo(false)
            setCredencial(
              credencialDe(
                '¡Usuario creado!',
                'El usuario se registró correctamente.',
                r.usuario,
                r.passwordTemporal,
              ),
            )
            notify.success('Usuario creado', r.usuario.usuario)
            void indicadores.recargar()
            // Muestra al recién creado en el listado (HU-08 CA1) buscándolo por su documento.
            buscarCon({
              ...FILTROS_VACIOS,
              documento: r.usuario.numeroDocumento ?? '',
              texto: r.usuario.numeroDocumento ? '' : r.usuario.usuario,
            })
          }}
        />
      )}

      {carga && (
        <CargaUsuariosModal
          onCerrar={() => setCarga(false)}
          onTerminar={() => {
            void indicadores.recargar()
            recargar()
          }}
        />
      )}

      <ConfirmDialog
        abierto={!!pendiente}
        titulo={pendiente ? TEXTO_ACCION[pendiente.accion].titulo : ''}
        textoConfirmar={pendiente ? TEXTO_ACCION[pendiente.accion].boton : ''}
        destructiva={pendiente?.accion === 'desactivar'}
        cargando={guardandoAccion}
        error={errorAccion}
        onCerrar={() => setPendiente(null)}
        onConfirmar={() => void confirmarAccion()}
      >
        {pendiente && (
          <p>
            <strong className="font-medium text-ds-text">
              {pendiente.usuario.nombres} {pendiente.usuario.apellidos}
            </strong>{' '}
            (@{pendiente.usuario.usuario}) {TEXTO_ACCION[pendiente.accion].detalle}
          </p>
        )}
      </ConfirmDialog>

      {paraCambio && (
        <CambiarPuestoModal
          usuarios={paraCambio}
          catalogos={catalogos}
          onCerrar={() => setParaCambio(null)}
          onHecho={(r) => {
            const quien =
              paraCambio.length === 1
                ? `${paraCambio[0].nombres} ${paraCambio[0].apellidos}`
                : `${r.cambiados.toLocaleString('es-PE')} usuarios`
            notify.success(
              'Puesto actualizado',
              `${quien} ahora ${paraCambio.length === 1 ? 'es' : 'son'} ${r.destino.puesto} (${r.destino.sede})`,
            )
            setParaCambio(null)
            setSeleccion(new Map())
            recargar()
          }}
        />
      )}
      {paraHistorial && (
        <HistorialPuestoModal usuario={paraHistorial} onCerrar={() => setParaHistorial(null)} />
      )}
      {paraHistorialCapacitaciones && (
        <HistorialCapacitacionesModal
          usuario={paraHistorialCapacitaciones}
          onCerrar={() => setParaHistorialCapacitaciones(null)}
        />
      )}
      {paraEditar && (
        <EditarUsuarioModal
          usuario={paraEditar}
          guardar={(datos) => editarUsuario(paraEditar.id, datos)}
          onCerrar={() => setParaEditar(null)}
          onGuardado={(usuario) => {
            setParaEditar(null)
            setSeleccion(new Map())
            setResultado(
              (actual) =>
                actual && {
                  ...actual,
                  items: actual.items.map((item) => (item.id === usuario.id ? usuario : item)),
                },
            )
            notify.success('Datos del usuario actualizados')
          }}
        />
      )}

      <CredentialDialog datos={credencial} onCerrar={() => setCredencial(null)} />
    </AdminLayout>
  )
}
