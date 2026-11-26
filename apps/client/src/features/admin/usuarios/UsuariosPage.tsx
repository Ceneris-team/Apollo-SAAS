import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import {
  CE_REGEX,
  DNI_REGEX,
  USUARIO_REGEX,
  type CatalogoItemDto,
  type CrearUsuarioResponseDto,
  type RolAsignable,
  type TipoCatalogo,
  type TipoDocumento,
  type BuscarUsuariosFiltros,
  type BuscarUsuariosResponseDto,
  type UsuarioListadoDto,
} from '@apollo/shared/src/dtos/usuario.dto'
import { cerrarSesion, obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { LogoMarca } from '../../../shared/components/Logo'
import { notify } from '../../../shared/lib/toast'
import {
  buscarUsuarios, cambiarActivoUsuario, crearCatalogo, crearUsuario, listarCatalogo, restablecerPassword, sugerirUsuario,
} from './usuariosApi'

const inputClase =
  'w-full rounded border border-surface-container-high bg-surface-container-lowest p-2 text-on-surface focus:ring-1 focus:ring-primary'
const labelClase =
  'mb-1 block font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant'

const ROLES: Record<UsuarioListadoDto['rol'], string> = {
  ADMINISTRADOR_EMPRESA: 'Administrador',
  SUPERVISOR: 'Supervisor',
  TRABAJADOR: 'Trabajador',
}

const CATALOGOS: { tipo: TipoCatalogo; campo: 'sedeId' | 'areaId' | 'puestoId'; label: string }[] = [
  { tipo: 'sedes', campo: 'sedeId', label: 'Sede' },
  { tipo: 'areas', campo: 'areaId', label: 'Área' },
  { tipo: 'puestos', campo: 'puestoId', label: 'Puesto' },
]

function Campo({ id, label, error, ayuda, children }: {
  id: string; label: string; error?: string; ayuda?: ReactNode; children: ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClase}>{label}</label>
      {children}
      {error
        ? <p className='mt-1 text-body-sm text-error'>{error}</p>
        : ayuda && <p className='mt-1 text-body-sm text-outline'>{ayuda}</p>}
    </div>
  )
}

/** Select de un catálogo con opción de agregar un valor nuevo sin salir del formulario. */
function SelectCatalogo({ tipo, label, valor, error, opciones, onCambio, onAgregado }: {
  tipo: TipoCatalogo; label: string; valor: string; error?: string
  opciones: CatalogoItemDto[]; onCambio: (id: string) => void; onAgregado: (item: CatalogoItemDto) => void
}) {
  const [agregando, setAgregando] = useState(false)
  const [nombre, setNombre] = useState('')
  const [errorNuevo, setErrorNuevo] = useState<string | null>(null)

  async function agregar() {
    if (!nombre.trim()) return
    try {
      const item = await crearCatalogo(tipo, nombre)
      onAgregado(item)
      setAgregando(false); setNombre(''); setErrorNuevo(null)
    } catch (e) {
      setErrorNuevo(e instanceof Error ? e.message : 'No se pudo agregar')
    }
  }

  return (
    <Campo id={tipo} label={label} error={errorNuevo ?? error}>
      {agregando ? (
        <div className='flex gap-2'>
          <input id={tipo} autoFocus className={inputClase} value={nombre} maxLength={120} placeholder={`Nueva ${label.toLowerCase()}`}
            onChange={(e) => setNombre(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void agregar() } }} />
          <button type='button' onClick={agregar} className='rounded bg-primary px-3 text-on-primary'>Agregar</button>
          <button type='button' onClick={() => { setAgregando(false); setErrorNuevo(null) }}
            className='rounded bg-surface-container-highest px-3 text-on-surface'>✕</button>
        </div>
      ) : (
        <div className='flex gap-2'>
          <select id={tipo} className={inputClase} value={valor} onChange={(e) => onCambio(e.target.value)} aria-invalid={!!error}>
            <option value=''>Selecciona…</option>
            {opciones.map((o) => <option key={o.id} value={o.id}>{o.nombre}</option>)}
          </select>
          <button type='button' onClick={() => setAgregando(true)} title={`Agregar ${label.toLowerCase()}`}
            className='rounded bg-surface-container-highest px-3 text-on-surface'>+</button>
        </div>
      )}
    </Campo>
  )
}

const VACIO = {
  nombres: '', apellidos: '', tipoDocumento: 'DNI' as TipoDocumento, numeroDocumento: '',
  usuario: '', rol: 'TRABAJADOR' as RolAsignable, sedeId: '', areaId: '', puestoId: '', email: '',
}

function validar(f: typeof VACIO) {
  const e: Record<string, string> = {}
  if (!f.nombres.trim()) e.nombres = 'Los nombres son obligatorios'
  if (!f.apellidos.trim()) e.apellidos = 'Los apellidos son obligatorios'
  if (f.tipoDocumento === 'DNI' && !DNI_REGEX.test(f.numeroDocumento)) e.numeroDocumento = 'El DNI debe tener 8 dígitos'
  if (f.tipoDocumento === 'CE' && !CE_REGEX.test(f.numeroDocumento))
    e.numeroDocumento = 'El carné de extranjería debe tener de 9 a 12 caracteres alfanuméricos'
  if (!USUARIO_REGEX.test(f.usuario)) e.usuario = 'De 3 a 50 caracteres: minúsculas, números, punto, guion o guion bajo'
  if (!f.sedeId) e.sedeId = 'Selecciona una sede'
  if (!f.areaId) e.areaId = 'Selecciona un área'
  if (!f.puestoId) e.puestoId = 'Selecciona un puesto'
  return e
}

function FormularioUsuario({ catalogos, onCatalogo, onCreado }: {
  catalogos: Record<TipoCatalogo, CatalogoItemDto[]>
  onCatalogo: (tipo: TipoCatalogo, item: CatalogoItemDto) => void
  onCreado: (resultado: CrearUsuarioResponseDto) => void
}) {
  const [f, setF] = useState(VACIO)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  // Última sugerencia: si el usuario no la editó, se puede reemplazar por una nueva.
  const sugerida = useRef('')
  const cambiar = <K extends keyof typeof VACIO>(campo: K, valor: (typeof VACIO)[K]) =>
    setF((actual) => ({ ...actual, [campo]: valor }))

  // CA3: al pasar al campo usuario se sugiere uno único (editable).
  async function sugerir() {
    if (!f.nombres.trim() || !f.apellidos.trim()) return
    if (f.usuario && f.usuario !== sugerida.current) return // ya lo escribió a mano
    try {
      const usuario = await sugerirUsuario(f.nombres, f.apellidos)
      sugerida.current = usuario
      setF((actual) => (actual.usuario && actual.usuario !== f.usuario ? actual : { ...actual, usuario }))
    } catch { /* la sugerencia es opcional */ }
  }

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErrorGeneral(null)
    const encontrados = validar(f)
    setErrores(encontrados)
    if (Object.keys(encontrados).length) return
    setGuardando(true)
    try {
      const resultado = await crearUsuario({ ...f, email: f.email.trim() || undefined })
      setF(VACIO); sugerida.current = ''
      onCreado(resultado)
    } catch (e) {
      setErrorGeneral(e instanceof Error ? e.message : 'No se pudo crear el usuario')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form onSubmit={enviar} noValidate className='flex flex-col gap-4 rounded bg-surface-container-low p-6'>
      <h2 className='font-headline-sm text-headline-sm font-semibold text-on-surface'>Nuevo usuario</h2>
      {errorGeneral && <p role='alert' className='rounded border border-error-container bg-error-container/20 p-3 text-error'>{errorGeneral}</p>}
      <div className='grid grid-cols-1 gap-4 sm:grid-cols-2'>
        <Campo id='nombres' label='Nombres' error={errores.nombres}>
          <input id='nombres' className={inputClase} value={f.nombres} maxLength={120} onChange={(e) => cambiar('nombres', e.target.value)} />
        </Campo>
        <Campo id='apellidos' label='Apellidos' error={errores.apellidos}>
          <input id='apellidos' className={inputClase} value={f.apellidos} maxLength={120} onChange={(e) => cambiar('apellidos', e.target.value)} />
        </Campo>
      </div>
      <Campo id='usuario' label='Usuario' error={errores.usuario} ayuda='Se sugiere uno a partir del nombre; puedes cambiarlo'>
        <input id='usuario' className={inputClase} value={f.usuario} maxLength={50} autoComplete='off'
          onFocus={() => void sugerir()} onChange={(e) => cambiar('usuario', e.target.value.toLowerCase().replace(/\s/g, ''))} />
      </Campo>
      <div className='grid grid-cols-[8rem_1fr] gap-4'>
        <Campo id='tipoDocumento' label='Documento'>
          <select id='tipoDocumento' className={inputClase} value={f.tipoDocumento}
            onChange={(e) => cambiar('tipoDocumento', e.target.value as TipoDocumento)}>
            <option value='DNI'>DNI</option>
            <option value='CE'>Carné ext.</option>
          </select>
        </Campo>
        <Campo id='numeroDocumento' label='Número' error={errores.numeroDocumento}
          ayuda={f.tipoDocumento === 'DNI' ? '8 dígitos' : '9 a 12 caracteres'}>
          <input id='numeroDocumento' className={inputClase} value={f.numeroDocumento}
            inputMode={f.tipoDocumento === 'DNI' ? 'numeric' : 'text'} maxLength={f.tipoDocumento === 'DNI' ? 8 : 12}
            onChange={(e) => cambiar('numeroDocumento', f.tipoDocumento === 'DNI'
              ? e.target.value.replace(/\D/g, '')
              : e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))} />
        </Campo>
      </div>
      <Campo id='rol' label='Rol'>
        <select id='rol' className={inputClase} value={f.rol} onChange={(e) => cambiar('rol', e.target.value as RolAsignable)}>
          <option value='TRABAJADOR'>Trabajador</option>
          <option value='SUPERVISOR'>Supervisor</option>
        </select>
      </Campo>
      {CATALOGOS.map(({ tipo, campo, label }) => (
        <SelectCatalogo key={tipo} tipo={tipo} label={label} valor={f[campo]} error={errores[campo]}
          opciones={catalogos[tipo]} onCambio={(id) => cambiar(campo, id)}
          onAgregado={(item) => { onCatalogo(tipo, item); cambiar(campo, item.id) }} />
      ))}
      <Campo id='email' label='Correo (opcional)'>
        <input id='email' type='email' className={inputClase} value={f.email} maxLength={254} onChange={(e) => cambiar('email', e.target.value)} />
      </Campo>
      <button type='submit' disabled={guardando} className='rounded bg-primary py-2 font-medium text-on-primary disabled:opacity-60'>
        {guardando ? 'Creando…' : 'Crear usuario'}
      </button>
    </form>
  )
}

interface Credencial {
  titulo: string
  usuario: Pick<UsuarioListadoDto, 'id' | 'nombres' | 'apellidos' | 'usuario'>
  password: string
}

/** Contraseña temporal recién generada (alta o restablecimiento). Se muestra una sola vez. */
function PasswordTemporal({ credencial, onListo }: { credencial: Credencial; onListo: () => void }) {
  const { usuario } = credencial
  return (
    <div className='flex flex-col gap-3 rounded bg-surface-container-low p-6'>
      <h2 className='font-headline-sm text-headline-sm font-semibold text-on-surface'>{credencial.titulo}</h2>
      <p className='text-body-sm text-on-surface-variant'>
        {usuario.nombres} {usuario.apellidos} · usuario <strong className='text-on-surface'>{usuario.usuario}</strong>
      </p>
      <div className='rounded bg-surface-container-highest p-3'>
        <p className={labelClase}>Contraseña temporal</p>
        <code className='select-all font-code-sm text-headline-sm text-tertiary'>{credencial.password}</code>
      </div>
      <p className='text-body-sm text-outline'>
        Entrégala al trabajador: no se volverá a mostrar. Deberá cambiarla en su próximo ingreso.
      </p>
      <button type='button' onClick={onListo} className='rounded bg-primary py-2 font-medium text-on-primary'>Listo</button>
    </div>
  )
}

type Accion = 'desactivar' | 'reactivar' | 'restablecer'

const TEXTO_ACCION: Record<Accion, { titulo: string; boton: string; detalle: string }> = {
  desactivar: {
    titulo: 'Desactivar usuario',
    boton: 'Desactivar',
    detalle: 'no podrá iniciar sesión y se cerrarán sus sesiones abiertas. Su historial se conserva y puedes reactivarlo cuando quieras.',
  },
  reactivar: {
    titulo: 'Reactivar usuario',
    boton: 'Reactivar',
    detalle: 'podrá volver a iniciar sesión con su contraseña actual.',
  },
  restablecer: {
    titulo: 'Restablecer contraseña',
    boton: 'Restablecer',
    detalle: 'recibirá una nueva contraseña temporal y deberá cambiarla en su próximo ingreso. La contraseña anterior deja de funcionar.',
  },
}

/** Confirmación de las acciones de HU-11. */
function DialogoAccion({ usuario, accion, onCerrar, onHecho }: {
  usuario: UsuarioListadoDto
  accion: Accion
  onCerrar: () => void
  onHecho: (password?: string) => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const texto = TEXTO_ACCION[accion]
  const peligro = accion === 'desactivar'

  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar])

  async function confirmar() {
    setGuardando(true)
    setError(null)
    try {
      if (accion === 'restablecer') {
        onHecho((await restablecerPassword(usuario.id)).passwordTemporal)
      } else {
        await cambiarActivoUsuario(usuario.id, accion === 'reactivar')
        notify.success(accion === 'reactivar' ? 'Usuario reactivado' : 'Usuario desactivado', usuario.usuario)
        onHecho()
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación')
      setGuardando(false)
    }
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4' onClick={onCerrar}>
      <div role='dialog' aria-modal='true' aria-labelledby='titulo-accion'
        className='w-full max-w-[28rem] rounded bg-surface-container-lowest p-6 shadow-lg' onClick={(e) => e.stopPropagation()}>
        <h2 id='titulo-accion' className='font-headline-sm text-headline-sm font-semibold text-on-surface'>{texto.titulo}</h2>
        <p className='mt-2 text-body-sm text-on-surface-variant'>
          <strong className='text-on-surface'>{usuario.nombres} {usuario.apellidos}</strong> ({usuario.usuario}) {texto.detalle}
        </p>
        {error && <p role='alert' className='mt-3 rounded border border-error-container bg-error-container/40 p-3 text-error'>{error}</p>}
        <div className='mt-5 flex gap-3'>
          <button type='button' onClick={onCerrar} className='flex-1 rounded bg-surface-container-high py-2 text-on-surface'>Cancelar</button>
          <button type='button' onClick={confirmar} disabled={guardando}
            className={'flex-1 rounded py-2 font-medium disabled:opacity-60 ' + (peligro ? 'bg-error text-on-error' : 'bg-primary text-on-primary')}>
            {guardando ? 'Guardando…' : texto.boton}
          </button>
        </div>
      </div>
    </div>
  )
}

/** Valores del formulario de filtros: '' significa "sin filtrar". */
type FormularioFiltros = { [K in keyof BuscarUsuariosFiltros]-?: string }

const FILTROS_VACIOS: FormularioFiltros = { nombre: '', documento: '', sedeId: '', puestoId: '', estado: '' }

/** Valida en el cliente lo mismo que el API (HU-10): al menos un filtro y nombre de 2+ letras. */
function validarFiltros(f: FormularioFiltros) {
  const limpios = Object.fromEntries(Object.entries(f).filter(([, v]) => typeof v === 'string' && v.trim())) as BuscarUsuariosFiltros
  if (Object.keys(limpios).length === 0) return { error: 'Aplica al menos un filtro para buscar.' }
  if (limpios.nombre && limpios.nombre.trim().length < 2) return { error: 'Escribe al menos 2 letras del nombre.' }
  if (limpios.documento && !/^[A-Za-z0-9]{1,12}$/.test(limpios.documento.trim())) {
    return { error: 'El documento solo admite letras y números.' }
  }
  return { limpios }
}

/** HU-10 (APO-52): filtros por nombre, documento, sede, puesto y estado. */
function BarraFiltros({ catalogos, filtros, onCambio, onBuscar, onLimpiar, buscando }: {
  catalogos: Record<TipoCatalogo, CatalogoItemDto[]>
  filtros: FormularioFiltros
  onCambio: (f: FormularioFiltros) => void
  onBuscar: () => void
  onLimpiar: () => void
  buscando: boolean
}) {
  const campo = (clave: keyof BuscarUsuariosFiltros) => ({
    id: `filtro-${clave}`,
    value: filtros[clave],
    onChange: (e: { target: { value: string } }) => onCambio({ ...filtros, [clave]: e.target.value }),
    className: inputClase,
  })
  return (
    <form role='search' aria-label='Buscar usuarios' className='mb-4 rounded bg-surface-container-low p-4'
      onSubmit={(e) => { e.preventDefault(); onBuscar() }}>
      <div className='grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5'>
        <div className='lg:col-span-2'>
          <label htmlFor='filtro-nombre' className={labelClase}>Nombre o usuario</label>
          <input {...campo('nombre')} maxLength={100} placeholder='Ej. Pérez' />
        </div>
        <div>
          <label htmlFor='filtro-documento' className={labelClase}>DNI / CE</label>
          <input {...campo('documento')} maxLength={12} inputMode='text' placeholder='Ej. 4567' />
        </div>
        <div>
          <label htmlFor='filtro-sedeId' className={labelClase}>Sede</label>
          <select {...campo('sedeId')}>
            <option value=''>Todas</option>
            {catalogos.sedes.map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor='filtro-puestoId' className={labelClase}>Puesto</label>
          <select {...campo('puestoId')}>
            <option value=''>Todos</option>
            {catalogos.puestos.map((p) => <option key={p.id} value={p.id}>{p.nombre}</option>)}
          </select>
        </div>
        <div>
          <label htmlFor='filtro-estado' className={labelClase}>Estado</label>
          <select {...campo('estado')}>
            <option value=''>Todos</option>
            <option value='activo'>Activos</option>
            <option value='inactivo'>Inactivos</option>
          </select>
        </div>
        <div className='flex items-end gap-2 sm:col-span-2 lg:col-span-4 lg:justify-end'>
          <button type='button' onClick={onLimpiar}
            className='rounded bg-surface-container-highest px-4 py-2 text-on-surface'>Limpiar</button>
          <button type='submit' disabled={buscando}
            className='rounded bg-primary px-5 py-2 font-medium text-on-primary disabled:opacity-60'>
            {buscando ? 'Buscando…' : 'Buscar'}
          </button>
        </div>
      </div>
    </form>
  )
}

function Paginacion({ resultado, onPagina, buscando }: {
  resultado: BuscarUsuariosResponseDto; onPagina: (p: number) => void; buscando: boolean
}) {
  const { pagina, paginas, total, tamano } = resultado
  const desde = total === 0 ? 0 : (pagina - 1) * tamano + 1
  const hasta = Math.min(pagina * tamano, total)
  const boton = 'rounded px-3 py-1 text-body-sm text-on-surface hover:bg-surface-container-high disabled:opacity-40 disabled:hover:bg-transparent'
  return (
    <nav aria-label='Paginación' className='flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-body-sm text-on-surface-variant'>
      <span>{total === 0 ? 'Sin resultados' : `${desde}–${hasta} de ${total.toLocaleString('es-PE')}`}</span>
      {paginas > 1 && (
        <div className='flex items-center gap-1'>
          <button type='button' className={boton} disabled={buscando || pagina <= 1} onClick={() => onPagina(pagina - 1)}>Anterior</button>
          <span className='px-2'>Página {pagina} de {paginas}</span>
          <button type='button' className={boton} disabled={buscando || pagina >= paginas} onClick={() => onPagina(pagina + 1)}>Siguiente</button>
        </div>
      )}
    </nav>
  )
}

export function UsuariosPage() {
  const [catalogos, setCatalogos] = useState<Record<TipoCatalogo, CatalogoItemDto[]>>({ sedes: [], areas: [], puestos: [] })
  const [filtros, setFiltros] = useState(FILTROS_VACIOS)
  const [aplicados, setAplicados] = useState<BuscarUsuariosFiltros | null>(null)
  const [resultado, setResultado] = useState<BuscarUsuariosResponseDto | null>(null)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [credencial, setCredencial] = useState<Credencial | null>(null)
  const [pendiente, setPendiente] = useState<{ usuario: UsuarioListadoDto; accion: Accion } | null>(null)
  const yo = obtenerUsuarioSesion()?.id
  const usuarios = resultado?.items ?? []

  useEffect(() => {
    void Promise.all([listarCatalogo('sedes'), listarCatalogo('areas'), listarCatalogo('puestos')])
      .then(([sedes, areas, puestos]) => setCatalogos({ sedes, areas, puestos }))
      .catch((e) => setError(e instanceof Error ? e.message : 'No se pudieron cargar los catálogos'))
  }, [])

  const ejecutar = useCallback(async (f: BuscarUsuariosFiltros, pagina: number) => {
    setCargando(true)
    try {
      setResultado(await buscarUsuarios(f, pagina))
      setAplicados(f)
      setError(null)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la búsqueda')
    } finally {
      setCargando(false)
    }
  }, [])

  function buscar() {
    const { limpios, error: invalido } = validarFiltros(filtros)
    if (!limpios) return setError(invalido)
    void ejecutar(limpios, 1)
  }

  function limpiar() {
    setFiltros(FILTROS_VACIOS)
    setAplicados(null)
    setResultado(null)
    setError(null)
  }

  /** Vuelve a pedir la página actual (tras desactivar, reactivar o restablecer). */
  const cargar = useCallback(() => {
    if (aplicados) void ejecutar(aplicados, resultado?.pagina ?? 1)
  }, [aplicados, resultado?.pagina, ejecutar])

  const agregarCatalogo = (tipo: TipoCatalogo, item: CatalogoItemDto) =>
    setCatalogos((c) => ({ ...c, [tipo]: [...c[tipo], item].sort((a, b) => a.nombre.localeCompare(b.nombre)) }))

  return (
    <div className='min-h-screen w-full bg-surface'>
      <header className='flex h-16 items-center gap-2 bg-surface-container-lowest px-4 sm:px-8 lg:px-12'>
        <LogoMarca />
        <span className='ml-3 rounded bg-surface-container-highest px-2 py-0.5 font-label-sm text-label-sm uppercase tracking-wider text-primary-fixed-dim'>
          Administrador de empresa
        </span>
        <button type='button' onClick={() => cerrarSesion()}
          className='ml-auto rounded px-3 py-1 text-body-sm text-on-surface-variant hover:bg-surface-container-high'>Cerrar sesión</button>
      </header>
      {pendiente && (
        <DialogoAccion usuario={pendiente.usuario} accion={pendiente.accion} onCerrar={() => { setPendiente(null); void cargar() }}
          onHecho={(password) => {
            if (password) {
              setCredencial({ titulo: 'Contraseña restablecida', usuario: pendiente.usuario, password })
            }
            setPendiente(null)
            void cargar()
          }} />
      )}
      <main className='grid grid-cols-1 gap-6 px-4 py-6 sm:px-8 lg:px-12 xl:grid-cols-12'>
        <section className='min-w-0 xl:col-span-8'>
          <h1 className='mb-4 font-headline-sm text-headline-sm font-semibold text-on-surface'>Usuarios</h1>
          <BarraFiltros catalogos={catalogos} filtros={filtros} onCambio={setFiltros} onBuscar={buscar}
            onLimpiar={limpiar} buscando={cargando} />
          {error && <p role='alert' className='mb-4 text-error'>{error}</p>}
          <div className='w-full overflow-x-auto rounded bg-surface-container-low'>
            <table className='w-full border-collapse text-left'>
              <thead>
                <tr className='bg-surface-container-lowest font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant'>
                  <th className='px-4 py-2.5 font-semibold'>Nombre / Usuario</th>
                  <th className='px-4 py-2.5 font-semibold'>Documento</th>
                  <th className='px-4 py-2.5 font-semibold'>Rol</th>
                  <th className='px-4 py-2.5 font-semibold'>Sede / Área</th>
                  <th className='px-4 py-2.5 font-semibold'>Puesto</th>
                  <th className='px-4 py-2.5 text-center font-semibold'>Estado</th>
                  <th className='px-4 py-2.5 text-center font-semibold'>Acciones</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-surface-container-high/40 font-body-sm text-body-sm'>
                {cargando && !resultado && <tr><td colSpan={7} className='px-4 py-6 text-center text-outline'>Buscando…</td></tr>}
                {!cargando && !resultado && (
                  <tr><td colSpan={7} className='px-4 py-6 text-center text-outline'>
                    Aplica al menos un filtro y pulsa <strong>Buscar</strong> para ver usuarios.
                  </td></tr>
                )}
                {resultado && usuarios.length === 0 && (
                  <tr><td colSpan={7} className='px-4 py-6 text-center text-outline'>Ningún usuario cumple los filtros.</td></tr>
                )}
                {usuarios.map((u) => (
                  <tr key={u.id} className={
                    (u.id === credencial?.usuario.id ? 'bg-surface-container-highest/60 ' : '') + (u.activo ? '' : 'opacity-60')}>
                    <td className='px-4 py-2.5'>
                      <div className='flex flex-col'>
                        <span className='font-semibold text-on-surface'>{u.nombres} {u.apellidos}</span>
                        <span className='font-code-sm text-code-sm text-primary'>{u.usuario}</span>
                      </div>
                    </td>
                    <td className='px-4 py-2.5 font-code-sm text-code-sm text-on-surface-variant'>
                      {u.numeroDocumento ? `${u.tipoDocumento} ${u.numeroDocumento}` : '—'}
                    </td>
                    <td className='px-4 py-2.5 text-on-surface'>{ROLES[u.rol]}</td>
                    <td className='px-4 py-2.5'>
                      <div className='flex flex-col'>
                        <span className='text-on-surface'>{u.sede?.nombre ?? '—'}</span>
                        <span className='text-[10px] text-outline'>{u.area?.nombre ?? ''}</span>
                      </div>
                    </td>
                    <td className='px-4 py-2.5 text-on-surface'>{u.puesto?.nombre ?? '—'}</td>
                    <td className='px-4 py-2.5 text-center'>
                      <span className={'rounded px-2 py-0.5 font-label-sm text-[10px] font-semibold uppercase tracking-wider ' +
                        (u.activo ? 'bg-tertiary-container text-on-tertiary-container' : 'bg-error-container text-on-error-container')}>
                        {u.activo ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td className='px-4 py-2.5'>
                      {u.id === yo ? (
                        <span className='block text-center text-[10px] text-outline'>Tu usuario</span>
                      ) : (
                        <div className='flex justify-center gap-1.5'>
                          <button type='button' onClick={() => setPendiente({ usuario: u, accion: 'restablecer' })}
                            disabled={!u.activo} title={u.activo ? undefined : 'Reactívalo primero'}
                            className='rounded border border-primary/40 px-2 py-1 font-label-sm text-[10px] font-semibold uppercase text-primary hover:bg-surface-container-high disabled:opacity-40'>
                            Restablecer clave
                          </button>
                          <button type='button' onClick={() => setPendiente({ usuario: u, accion: u.activo ? 'desactivar' : 'reactivar' })}
                            className={'rounded px-2 py-1 font-label-sm text-[10px] font-semibold uppercase ' +
                              (u.activo ? 'border border-error/60 text-error hover:bg-error-container/40' : 'bg-primary text-on-primary')}>
                            {u.activo ? 'Desactivar' : 'Reactivar'}
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {resultado && (
              <Paginacion resultado={resultado} buscando={cargando}
                onPagina={(p) => aplicados && void ejecutar(aplicados, p)} />
            )}
          </div>
        </section>
        <aside className='xl:col-span-4'>
          {credencial
            ? <PasswordTemporal credencial={credencial} onListo={() => setCredencial(null)} />
            : <FormularioUsuario catalogos={catalogos} onCatalogo={agregarCatalogo}
                onCreado={(r) => {
                  setCredencial({ titulo: 'Usuario creado', usuario: r.usuario, password: r.passwordTemporal })
                  notify.success('Usuario creado', r.usuario.usuario)
                  // Muestra al recién creado en el listado (HU-08 CA1) buscándolo por su documento.
                  const porDocumento = { ...FILTROS_VACIOS, documento: r.usuario.numeroDocumento ?? '' }
                  setFiltros(porDocumento)
                  void ejecutar({ documento: r.usuario.numeroDocumento ?? r.usuario.usuario }, 1)
                }} />}
        </aside>
      </main>
    </div>
  )
}
