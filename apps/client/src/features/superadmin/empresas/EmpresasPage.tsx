import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  LOGO_MAX_BYTES,
  LOGO_TIPOS,
  RUC_REGEX,
  SUBDOMINIO_REGEX,
  type CrearAdministradorResponseDto,
  type EmpresaListadoDto,
} from '@apollo/shared/src/dtos/empresa.dto'
import { notify } from '../../../shared/lib/toast'
import { crearAdministrador, crearEmpresa, listarEmpresas } from './empresasApi'

const inputClase =
  'w-full rounded border border-surface-container-high bg-surface-container-lowest p-2 text-on-surface focus:ring-1 focus:ring-primary'
const labelClase =
  'mb-1 block font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant'

function Campo({ id, label, error, ayuda, children }: {
  id: string
  label: string
  error?: string
  ayuda?: string
  children: React.ReactNode
}) {
  return (
    <div>
      <label htmlFor={id} className={labelClase}>{label}</label>
      {children}
      {error
        ? <p id={`${id}-error`} className='mt-1 text-body-sm text-error'>{error}</p>
        : ayuda && <p className='mt-1 text-body-sm text-outline'>{ayuda}</p>}
    </div>
  )
}

function validarEmpresa(razonSocial: string, ruc: string, subdominio: string, logo: File | null) {
  const errores: Record<string, string> = {}
  if (!razonSocial.trim()) errores.razonSocial = 'La razón social es obligatoria'
  if (!RUC_REGEX.test(ruc)) errores.ruc = 'El RUC debe tener 11 dígitos'
  if (!SUBDOMINIO_REGEX.test(subdominio))
    errores.subdominio = 'Solo letras minúsculas, números y guiones (sin guion al inicio ni al final)'
  if (!logo) errores.logo = 'El logo es obligatorio'
  else if (!(LOGO_TIPOS as readonly string[]).includes(logo.type)) errores.logo = 'El logo debe ser PNG o SVG'
  else if (logo.size > LOGO_MAX_BYTES) errores.logo = 'El logo no puede superar los 2 MB'
  return errores
}

function FormularioEmpresa({ onCreada }: { onCreada: (empresa: { id: string; razonSocial: string }) => void }) {
  const [razonSocial, setRazonSocial] = useState('')
  const [ruc, setRuc] = useState('')
  const [subdominio, setSubdominio] = useState('')
  const [logo, setLogo] = useState<File | null>(null)
  const [errores, setErrores] = useState<Record<string, string>>({})
  const [errorGeneral, setErrorGeneral] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [formKey, setFormKey] = useState(0)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setErrorGeneral(null)
    const encontrados = validarEmpresa(razonSocial, ruc, subdominio, logo)
    setErrores(encontrados)
    if (Object.keys(encontrados).length > 0) return

    setGuardando(true)
    try {
      const empresa = await crearEmpresa({ razonSocial: razonSocial.trim(), ruc, subdominio, logo: logo! })
      notify.success('Empresa creada', `${empresa.razonSocial} quedó Activa`)
      setRazonSocial(''); setRuc(''); setSubdominio(''); setLogo(null); setErrores({})
      setFormKey((k) => k + 1) // limpia el input de archivo
      onCreada(empresa)
    } catch (error) {
      setErrorGeneral(error instanceof Error ? error.message : 'No se pudo crear la empresa')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form key={formKey} onSubmit={enviar} noValidate className='flex flex-col gap-4 rounded bg-surface-container-low p-6'>
      <h2 className='font-headline-sm text-headline-sm font-semibold text-on-surface'>Nueva empresa</h2>
      {errorGeneral && (
        <p role='alert' className='rounded border border-error-container bg-error-container/20 p-3 text-error'>{errorGeneral}</p>
      )}
      <Campo id='razonSocial' label='Razón social' error={errores.razonSocial}>
        <input id='razonSocial' className={inputClase} value={razonSocial} maxLength={200}
          onChange={(e) => setRazonSocial(e.target.value)} aria-invalid={!!errores.razonSocial} />
      </Campo>
      <Campo id='ruc' label='RUC' error={errores.ruc} ayuda='11 dígitos'>
        <input id='ruc' className={inputClase} value={ruc} inputMode='numeric' maxLength={11}
          onChange={(e) => setRuc(e.target.value.replace(/\D/g, ''))} aria-invalid={!!errores.ruc} />
      </Campo>
      <Campo id='subdominio' label='Subdominio' error={errores.subdominio}
        ayuda={subdominio ? `${subdominio}.apollo…` : 'Letras minúsculas, números y guiones'}>
        <input id='subdominio' className={inputClase} value={subdominio} maxLength={63}
          onChange={(e) => setSubdominio(e.target.value.toLowerCase())} aria-invalid={!!errores.subdominio} />
      </Campo>
      <Campo id='logo' label='Logo' error={errores.logo} ayuda='PNG o SVG, hasta 2 MB'>
        <input id='logo' type='file' accept='.png,.svg,image/png,image/svg+xml'
          className='w-full text-body-sm text-on-surface-variant file:mr-3 file:rounded file:border-0 file:bg-surface-container-highest file:px-3 file:py-1.5 file:text-on-surface'
          onChange={(e) => setLogo(e.target.files?.[0] ?? null)} aria-invalid={!!errores.logo} />
      </Campo>
      <button type='submit' disabled={guardando}
        className='rounded bg-primary py-2 font-medium text-on-primary disabled:opacity-60'>
        {guardando ? 'Creando…' : 'Crear empresa'}
      </button>
    </form>
  )
}

function FormularioAdministrador({ empresa, onListo }: {
  empresa: { id: string; razonSocial: string }
  onListo: () => void
}) {
  const [nombres, setNombres] = useState('')
  const [apellidos, setApellidos] = useState('')
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [resultado, setResultado] = useState<CrearAdministradorResponseDto | null>(null)

  async function enviar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    setGuardando(true)
    try {
      setResultado(await crearAdministrador(empresa.id, { nombres, apellidos, email }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo crear el administrador')
    } finally {
      setGuardando(false)
    }
  }

  if (resultado) {
    return (
      <div className='flex flex-col gap-3 rounded bg-surface-container-low p-6'>
        <h2 className='font-headline-sm text-headline-sm font-semibold text-on-surface'>Administrador creado</h2>
        <p className='text-body-sm text-on-surface-variant'>
          {resultado.usuario.nombres} {resultado.usuario.apellidos} ({resultado.usuario.email}) es administrador de {empresa.razonSocial}.
        </p>
        <div className='rounded bg-surface-container-highest p-3'>
          <p className={labelClase}>Contraseña temporal</p>
          <code className='font-code-sm text-headline-sm text-tertiary select-all'>{resultado.passwordTemporal}</code>
        </div>
        <p className='text-body-sm text-outline'>
          Cópiala y entrégala al administrador: no se volverá a mostrar. Deberá cambiarla en su primer ingreso.
        </p>
        <button type='button' onClick={onListo} className='rounded bg-primary py-2 font-medium text-on-primary'>Listo</button>
      </div>
    )
  }

  return (
    <form onSubmit={enviar} className='flex flex-col gap-4 rounded bg-surface-container-low p-6'>
      <div>
        <h2 className='font-headline-sm text-headline-sm font-semibold text-on-surface'>Primer administrador</h2>
        <p className='text-body-sm text-on-surface-variant'>{empresa.razonSocial}</p>
      </div>
      {error && <p role='alert' className='rounded border border-error-container bg-error-container/20 p-3 text-error'>{error}</p>}
      <Campo id='nombres' label='Nombres'>
        <input id='nombres' className={inputClase} value={nombres} required maxLength={120} onChange={(e) => setNombres(e.target.value)} />
      </Campo>
      <Campo id='apellidos' label='Apellidos'>
        <input id='apellidos' className={inputClase} value={apellidos} required maxLength={120} onChange={(e) => setApellidos(e.target.value)} />
      </Campo>
      <Campo id='email' label='Correo electrónico'>
        <input id='email' type='email' className={inputClase} value={email} required maxLength={254} onChange={(e) => setEmail(e.target.value)} />
      </Campo>
      <div className='flex gap-3'>
        <button type='button' onClick={onListo} className='flex-1 rounded bg-surface-container-highest py-2 text-on-surface'>Más tarde</button>
        <button type='submit' disabled={guardando} className='flex-1 rounded bg-primary py-2 font-medium text-on-primary disabled:opacity-60'>
          {guardando ? 'Creando…' : 'Crear administrador'}
        </button>
      </div>
    </form>
  )
}

export function EmpresasPage() {
  const [empresas, setEmpresas] = useState<EmpresaListadoDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorListado, setErrorListado] = useState<string | null>(null)
  const [paraAdmin, setParaAdmin] = useState<{ id: string; razonSocial: string } | null>(null)

  const cargar = useCallback(async () => {
    try {
      setEmpresas(await listarEmpresas())
      setErrorListado(null)
    } catch (e) {
      setErrorListado(e instanceof Error ? e.message : 'No se pudo cargar el listado')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { void cargar() }, [cargar])

  return (
    <div className='min-h-screen w-full bg-surface'>
      <header className='flex h-16 items-center gap-2 bg-surface-container-lowest px-4 sm:px-8 lg:px-12'>
        <span aria-hidden='true' className='material-symbols-outlined text-[22px] text-primary'>shield</span>
        <p className='font-headline-sm text-headline-sm font-semibold tracking-tight'>APOLLO</p>
        <span className='ml-3 rounded bg-surface-container-highest px-2 py-0.5 font-label-sm text-label-sm uppercase tracking-wider text-primary-fixed-dim'>
          Superadministrador
        </span>
      </header>
      <main className='grid grid-cols-1 gap-6 px-4 py-6 sm:px-8 lg:px-12 xl:grid-cols-12'>
        <section className='min-w-0 xl:col-span-8'>
          <h1 className='mb-4 font-headline-sm text-headline-sm font-semibold text-on-surface'>Empresas</h1>
          {errorListado && <p role='alert' className='mb-4 text-error'>{errorListado}</p>}
          <div className='w-full overflow-x-auto rounded bg-surface-container-low'>
            <table className='w-full border-collapse text-left'>
              <thead>
                <tr className='bg-surface-container-lowest font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant'>
                  <th className='px-4 py-2.5 font-semibold'>Empresa</th>
                  <th className='px-4 py-2.5 font-semibold'>RUC</th>
                  <th className='px-4 py-2.5 font-semibold'>Subdominio</th>
                  <th className='px-4 py-2.5 font-semibold'>Administrador</th>
                  <th className='px-4 py-2.5 text-center font-semibold'>Estado</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-surface-container-high/40 font-body-sm text-body-sm'>
                {cargando && (
                  <tr><td colSpan={5} className='px-4 py-6 text-center text-outline'>Cargando…</td></tr>
                )}
                {!cargando && empresas.length === 0 && (
                  <tr><td colSpan={5} className='px-4 py-6 text-center text-outline'>Aún no hay empresas registradas.</td></tr>
                )}
                {empresas.map((empresa) => (
                  <tr key={empresa.id}>
                    <td className='px-4 py-2.5'>
                      <div className='flex items-center gap-3'>
                        {empresa.logoUrl
                          ? <img src={empresa.logoUrl} alt='' className='h-8 w-8 rounded bg-white object-contain p-0.5' />
                          : <span className='h-8 w-8 rounded bg-surface-container-highest' />}
                        <span className='font-semibold text-on-surface'>{empresa.razonSocial}</span>
                      </div>
                    </td>
                    <td className='px-4 py-2.5 font-code-sm text-code-sm text-primary'>{empresa.ruc}</td>
                    <td className='px-4 py-2.5 font-code-sm text-code-sm text-on-surface-variant'>{empresa.subdominio}</td>
                    <td className='px-4 py-2.5'>
                      {empresa.administrador
                        ? <span className='text-on-surface'>{empresa.administrador.email}</span>
                        : (
                          <button type='button' onClick={() => setParaAdmin(empresa)}
                            className='rounded bg-primary px-2 py-1 font-label-sm text-[10px] font-semibold uppercase text-on-primary'>
                            Registrar administrador
                          </button>
                        )}
                    </td>
                    <td className='px-4 py-2.5 text-center'>
                      <span className={'rounded px-2 py-0.5 font-label-sm text-[10px] font-semibold uppercase tracking-wider ' +
                        (empresa.estado === 'ACTIVA'
                          ? 'bg-tertiary-container text-on-tertiary-container'
                          : 'bg-surface-container-highest text-outline')}>
                        {empresa.estado === 'ACTIVA' ? 'Activa' : 'Inactiva'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <aside className='xl:col-span-4'>
          {paraAdmin
            ? <FormularioAdministrador key={paraAdmin.id} empresa={paraAdmin}
                onListo={() => { setParaAdmin(null); void cargar() }} />
            : <FormularioEmpresa onCreada={(empresa) => { void cargar(); setParaAdmin(empresa) }} />}
        </aside>
      </main>
    </div>
  )
}
