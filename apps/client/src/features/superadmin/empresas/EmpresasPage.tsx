import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  LOGO_MAX_BYTES,
  LOGO_TIPOS,
  RUC_REGEX,
  SUBDOMINIO_REGEX,
  type CrearAdministradorResponseDto,
  type EmpresaListadoDto,
} from '@apollo/shared/src/dtos/empresa.dto'
import { cerrarSesion } from '../../../shared/lib/sesion'
import { LogoMarca } from '../../../shared/components/Logo'
import { notify } from '../../../shared/lib/toast'
import {
  cambiarEstadoEmpresa, crearAdministrador, crearEmpresa, listarEmpresas, restablecerPasswordAdministrador,
} from './empresasApi'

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

function FormularioAdministrador({ empresa, onCreado, onListo }: {
  empresa: { id: string; razonSocial: string }
  onCreado: () => void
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
      onCreado()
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

/** Confirmación de suspender/reactivar (HU-02). El motivo es opcional y queda en la auditoría. */
function DialogoEstado({ empresa, onCerrar, onHecho }: {
  empresa: EmpresaListadoDto
  onCerrar: () => void
  onHecho: () => void
}) {
  const suspender = empresa.estado === 'ACTIVA'
  const [motivo, setMotivo] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar])

  // Accesibilidad: el foco entra al diálogo al abrirlo y vuelve al botón que lo abrió al cerrarlo.
  useEffect(() => {
    const anterior = document.activeElement as HTMLElement | null
    document.getElementById('motivo')?.focus()
    return () => anterior?.focus()
  }, [])

  async function confirmar() {
    setGuardando(true)
    setError(null)
    try {
      await cambiarEstadoEmpresa(empresa.id, suspender ? 'suspender' : 'reactivar', motivo)
      notify.success(suspender ? 'Empresa suspendida' : 'Empresa reactivada', empresa.razonSocial)
      onHecho()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la operación')
      setGuardando(false)
    }
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4' onClick={onCerrar}>
      <div role='dialog' aria-modal='true' aria-labelledby='titulo-estado'
        className='w-full max-w-[28rem] rounded bg-surface-container-low p-6' onClick={(e) => e.stopPropagation()}>
        <h2 id='titulo-estado' className='font-headline-sm text-headline-sm font-semibold text-on-surface'>
          {suspender ? 'Suspender empresa' : 'Reactivar empresa'}
        </h2>
        <p className='mt-2 text-body-sm text-on-surface-variant'>
          {suspender
            ? <>Los usuarios de <strong className='text-on-surface'>{empresa.razonSocial}</strong> no podrán iniciar sesión y se cerrarán las sesiones abiertas. No se elimina ningún dato.</>
            : <>Los usuarios de <strong className='text-on-surface'>{empresa.razonSocial}</strong> recuperarán el acceso con toda su información.</>}
        </p>
        {error && <p role='alert' className='mt-3 rounded border border-error-container bg-error-container/20 p-3 text-error'>{error}</p>}
        <label htmlFor='motivo' className={labelClase + ' mt-4'}>Motivo (opcional)</label>
        <textarea id='motivo' rows={3} maxLength={500} value={motivo} onChange={(e) => setMotivo(e.target.value)}
          className={inputClase} />
        <div className='mt-4 flex gap-3'>
          <button type='button' onClick={onCerrar} className='flex-1 rounded bg-surface-container-highest py-2 text-on-surface'>Cancelar</button>
          <button type='button' onClick={confirmar} disabled={guardando}
            className={'flex-1 rounded py-2 font-medium disabled:opacity-60 ' +
              (suspender ? 'bg-error text-on-error' : 'bg-primary text-on-primary')}>
            {guardando ? 'Guardando…' : suspender ? 'Suspender' : 'Reactivar'}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * Restablece la contraseña del administrador de la empresa: primero confirma y
 * luego muestra la contraseña temporal una sola vez.
 */
function DialogoRestablecerAdmin({ empresa, onCerrar }: {
  empresa: EmpresaListadoDto
  onCerrar: () => void
}) {
  const [error, setError] = useState<string | null>(null)
  const [guardando, setGuardando] = useState(false)
  const [password, setPassword] = useState<string | null>(null)
  const admin = empresa.administrador!

  useEffect(() => {
    const alPresionar = (e: KeyboardEvent) => { if (e.key === 'Escape') onCerrar() }
    window.addEventListener('keydown', alPresionar)
    return () => window.removeEventListener('keydown', alPresionar)
  }, [onCerrar])

  async function confirmar() {
    setGuardando(true)
    setError(null)
    try {
      setPassword((await restablecerPasswordAdministrador(empresa.id)).passwordTemporal)
      notify.success('Contraseña restablecida', admin.usuario)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo restablecer la contraseña')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className='fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4' onClick={password ? undefined : onCerrar}>
      <div role='dialog' aria-modal='true' aria-labelledby='titulo-restablecer'
        className='w-full max-w-[28rem] rounded bg-surface-container-low p-6' onClick={(e) => e.stopPropagation()}>
        <h2 id='titulo-restablecer' className='font-headline-sm text-headline-sm font-semibold text-on-surface'>
          {password ? 'Contraseña restablecida' : 'Restablecer contraseña del administrador'}
        </h2>
        <p className='mt-2 text-body-sm text-on-surface-variant'>
          <strong className='text-on-surface'>{admin.nombres} {admin.apellidos}</strong> (usuario{' '}
          <span className='font-code-sm text-primary'>{admin.usuario}</span>) de {empresa.razonSocial}
          {password
            ? (empresa.razonSocial.endsWith('.') ? '' : '.')
            : ' recibirá una nueva contraseña temporal y deberá cambiarla en su próximo ingreso. La anterior dejará de funcionar y se cerrarán sus sesiones abiertas.'}
        </p>
        {error && <p role='alert' className='mt-3 rounded border border-error-container bg-error-container/20 p-3 text-error'>{error}</p>}
        {password ? (
          <>
            <div className='mt-4 rounded bg-surface-container-highest p-3'>
              <p className={labelClase}>Contraseña temporal</p>
              <code className='font-code-sm text-headline-sm text-tertiary select-all'>{password}</code>
            </div>
            <p className='mt-3 text-body-sm text-outline'>
              Cópiala y entrégala al administrador: no se volverá a mostrar.
            </p>
            <button type='button' onClick={onCerrar} className='mt-4 w-full rounded bg-primary py-2 font-medium text-on-primary'>Listo</button>
          </>
        ) : (
          <div className='mt-4 flex gap-3'>
            <button type='button' onClick={onCerrar} className='flex-1 rounded bg-surface-container-highest py-2 text-on-surface'>Cancelar</button>
            <button type='button' onClick={confirmar} disabled={guardando}
              className='flex-1 rounded bg-primary py-2 font-medium text-on-primary disabled:opacity-60'>
              {guardando ? 'Restableciendo…' : 'Restablecer'}
            </button>
          </div>
        )}
      </div>
    </div>
  )
}

export function EmpresasPage() {
  const [empresas, setEmpresas] = useState<EmpresaListadoDto[]>([])
  const [cargando, setCargando] = useState(true)
  const [errorListado, setErrorListado] = useState<string | null>(null)
  const [paraAdmin, setParaAdmin] = useState<{ id: string; razonSocial: string } | null>(null)
  const [confirmar, setConfirmar] = useState<EmpresaListadoDto | null>(null)
  const [restablecer, setRestablecer] = useState<EmpresaListadoDto | null>(null)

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

  useEffect(() => {
    void cargar()
  }, [cargar])

  return (
    <div className='min-h-screen w-full bg-surface'>
      <header className='flex h-16 items-center gap-2 bg-surface-container-lowest px-4 sm:px-8 lg:px-12'>
        <LogoMarca />
        <span className='ml-3 rounded bg-surface-container-highest px-2 py-0.5 font-label-sm text-label-sm uppercase tracking-wider text-primary-fixed-dim'>
          Superadministrador
        </span>
        <button type='button' onClick={() => cerrarSesion()}
          className='ml-auto rounded px-3 py-1 text-body-sm text-on-surface-variant hover:bg-surface-container-high'>
          Cerrar sesión
        </button>
      </header>
      {confirmar && (
        <DialogoEstado empresa={confirmar} onCerrar={() => setConfirmar(null)}
          onHecho={() => { setConfirmar(null); void cargar() }} />
      )}
      {restablecer && <DialogoRestablecerAdmin empresa={restablecer} onCerrar={() => setRestablecer(null)} />}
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
                  <th className='px-4 py-2.5 text-center font-semibold'>Acción</th>
                </tr>
              </thead>
              <tbody className='divide-y divide-surface-container-high/40 font-body-sm text-body-sm'>
                {cargando && (
                  <tr><td colSpan={6} className='px-4 py-6 text-center text-outline'>Cargando…</td></tr>
                )}
                {!cargando && empresas.length === 0 && (
                  <tr><td colSpan={6} className='px-4 py-6 text-center text-outline'>Aún no hay empresas registradas.</td></tr>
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
                        ? (
                          <div className='flex items-center gap-3'>
                            <div className='flex min-w-0 flex-col'>
                              <span className='text-on-surface'>{empresa.administrador.nombres} {empresa.administrador.apellidos}</span>
                              <span className='font-code-sm text-code-sm text-primary'>{empresa.administrador.usuario}</span>
                            </div>
                            <button type='button' onClick={() => setRestablecer(empresa)}
                              className='ml-auto shrink-0 rounded border border-primary/40 px-2 py-1 font-label-sm text-[10px] font-semibold uppercase text-primary hover:bg-surface-container-high'>
                              Restablecer clave
                            </button>
                          </div>
                        )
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
                          : 'bg-error-container text-on-error-container')}>
                        {empresa.estado === 'ACTIVA' ? 'Activa' : 'Suspendida'}
                      </span>
                    </td>
                    <td className='px-4 py-2.5 text-center'>
                      <button type='button' onClick={() => setConfirmar(empresa)}
                        className={'rounded px-2 py-1 font-label-sm text-[10px] font-semibold uppercase ' +
                          (empresa.estado === 'ACTIVA'
                            ? 'border border-error/60 text-error hover:bg-error-container/30'
                            : 'bg-primary text-on-primary')}>
                        {empresa.estado === 'ACTIVA' ? 'Suspender' : 'Reactivar'}
                      </button>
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
                onCreado={() => void cargar()} onListo={() => setParaAdmin(null)} />
            : <FormularioEmpresa onCreada={(empresa) => { void cargar(); setParaAdmin(empresa) }} />}
        </aside>
      </main>
    </div>
  )
}
