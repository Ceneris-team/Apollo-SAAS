import { useState, type FormEvent } from 'react'
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  LockKeyhole,
  ShieldCheck,
  TrendingUp,
  User,
} from 'lucide-react'
import { SUBDOMINIOS_RESERVADOS } from '@apollo/shared/src/dtos/empresa.dto'
import { MarcaApollo } from '../../../shared/components/Logo'
import { Button, IconButton } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { claseControl, claseLabel } from '../../../shared/components/ui/estilos'
import { cn } from '../../../shared/lib/cn'
import {
  destinoPorRol,
  guardarUsuarioSesion,
  RUTA_CAMBIAR_PASSWORD,
  tomarAvisoLogin,
} from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'

export function LoginPage() {
  const [usuario, setUsuario] = useState(() => localStorage.getItem('apollo-usuario') ?? '')
  const [subdominio, setSubdominio] = useState(subdominioActual)
  const [password, setPassword] = useState('')
  const [mostrarPassword, setMostrarPassword] = useState(false)
  const [recordarUsuario, setRecordarUsuario] = useState(false)
  const [cargando, setCargando] = useState(false)
  const [error, setError] = useState<string | null>(() => tomarAvisoLogin())

  async function ingresar(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setCargando(true)
    setError(null)
    try {
      const respuesta = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          usuario: usuario.trim(),
          password,
          subdominio: subdominio.trim().toLowerCase() || undefined,
        }),
      })
      const data = await respuesta.json().catch(() => null)
      if (respuesta.status === 423) {
        setError('Tu cuenta está bloqueada temporalmente. Intenta nuevamente en 15 minutos.')
        return
      }
      if (respuesta.status === 401) {
        setError('Usuario o contraseña incorrectos.')
        return
      }
      if (!respuesta.ok || !data?.user?.role) {
        const mensaje = Array.isArray(data?.message) ? data.message.join(', ') : data?.message
        setError(
          typeof mensaje === 'string'
            ? mensaje
            : 'No pudimos iniciar sesión. Intenta nuevamente más tarde.',
        )
        return
      }

      if (recordarUsuario) localStorage.setItem('apollo-usuario', usuario.trim())
      else localStorage.removeItem('apollo-usuario')
      guardarUsuarioSesion(data.user)
      notify.success('Inicio de sesión exitoso')
      window.location.assign(
        data.user.debeCambiarPassword ? RUTA_CAMBIAR_PASSWORD : destinoPorRol(data.user.role),
      )
    } catch {
      setError('No se pudo conectar. Revisa tu conexión e inténtalo nuevamente.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="ds-app min-h-screen bg-ds-surface font-sans">
      {/* v2: dos columnas. A la izquierda un panel marino sobrio (un resplandor y un dato);
          a la derecha el formulario. En celular solo queda el formulario. */}
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1.2fr)_minmax(440px,1fr)]">
        <aside
          className="apollo-destacada relative m-4 hidden flex-col overflow-hidden rounded-ds-modal p-12 lg:flex"
          aria-label="Aprendizaje y crecimiento"
        >
          <span
            aria-hidden
            className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_55%_at_90%_0%,rgb(26_95_208/0.32),transparent_70%)]"
          />
          <div className="relative">
            <MarcaApollo claro />
          </div>
          <div
            aria-hidden
            className="relative ml-auto mt-16 w-[290px] rounded-ds-card border border-white/10 bg-white/[0.06] p-5"
          >
            <p className="text-[12px] text-strong-muted">Cumplimiento del equipo</p>
            <div className="mt-1 flex items-center justify-between">
              <p className="text-[26px] font-bold tracking-[-0.02em]">Al día</p>
              <span className="flex items-center gap-1 text-[12px] font-semibold text-[#7ee0a6]">
                <TrendingUp className="size-3.5" />
                En avance
              </span>
            </div>
            <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/15">
              <div className="h-full w-3/4 rounded-full bg-highlight" />
            </div>
          </div>
          <div className="relative mt-auto">
            <h2 className="max-w-[560px] text-[clamp(34px,3.4vw,50px)] font-bold leading-[1.1] tracking-[-0.035em]">
              Lleva la formación de tu equipo al <span className="text-highlight">siguiente</span>{' '}
              nivel
            </h2>
            <p className="mt-4 max-w-[460px] text-[16px] leading-relaxed text-strong-muted">
              Presentaciones, videos, documentos y juegos en un solo recorrido, con seguimiento y
              constancias al día.
            </p>
          </div>
        </aside>

        <section
          className="flex min-h-screen flex-col justify-between px-5 py-7 sm:px-10 lg:px-[clamp(40px,6vw,96px)] lg:py-9"
          aria-label="Acceso a Apollo"
        >
          <div className="flex items-center justify-between gap-3">
            <a className="w-fit lg:invisible" href="/login" aria-label="Apollo inicio">
              <MarcaApollo />
            </a>
          </div>

          <div className="mx-auto my-10 w-full max-w-[400px]">
            <h1 className="text-[30px] font-bold leading-tight tracking-[-0.03em] text-ds-text">
              Bienvenido de vuelta
            </h1>
            <p className="mt-1.5 text-[14px] text-ds-text-secondary">
              Ingresa con el usuario que te dio tu empresa.
            </p>

            {error && (
              <div className="mt-6">
                <Alerta>{error}</Alerta>
              </div>
            )}

            <form onSubmit={ingresar} className="mt-7 flex flex-col gap-5">
              <div>
                <label htmlFor="subdominio" className={claseLabel}>
                  Subdominio de la empresa
                </label>
                <div className="relative">
                  <Building2
                    aria-hidden
                    className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
                  />
                  <input
                    id="subdominio"
                    name="subdominio"
                    autoCapitalize="none"
                    autoComplete="off"
                    spellCheck={false}
                    maxLength={63}
                    value={subdominio}
                    onChange={(event) => setSubdominio(event.target.value)}
                    placeholder="mi-empresa"
                    aria-describedby="ayuda-subdominio"
                    className={cn(claseControl, 'pl-11')}
                  />
                </div>
                <p id="ayuda-subdominio" className="mt-1.5 text-[12px] text-ds-text-secondary">
                  Déjalo vacío para ingresar como superadmin.
                </p>
              </div>
              <div>
                <label htmlFor="usuario" className={claseLabel}>
                  Usuario
                </label>
                <div className="relative">
                  <User
                    aria-hidden
                    className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
                  />
                  <input
                    id="usuario"
                    name="username"
                    autoComplete="username"
                    value={usuario}
                    required
                    onChange={(event) => setUsuario(event.target.value)}
                    placeholder="Tu nombre de usuario"
                    className={cn(claseControl, 'pl-11')}
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-3">
                  <label htmlFor="password" className={claseLabel}>
                    Contraseña
                  </label>
                  <a
                    href="mailto:soporte@apollo.app"
                    className="mb-2 text-[13px] font-semibold text-ds-accent hover:underline"
                  >
                    ¿Necesitas ayuda?
                  </a>
                </div>
                <div className="relative">
                  <LockKeyhole
                    aria-hidden
                    className="pointer-events-none absolute left-4 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
                  />
                  <input
                    id="password"
                    name="password"
                    type={mostrarPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    required
                    onChange={(event) => setPassword(event.target.value)}
                    placeholder="Tu contraseña"
                    className={cn(claseControl, 'pl-11 pr-12')}
                  />
                  <IconButton
                    etiqueta={mostrarPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                    tamano="sm"
                    aria-pressed={mostrarPassword}
                    onClick={() => setMostrarPassword((visible) => !visible)}
                    className="absolute right-1.5 top-1/2 -translate-y-1/2"
                  >
                    {mostrarPassword ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
                  </IconButton>
                </div>
              </div>

              <label className="flex items-center gap-2.5 text-[14px] text-ds-text">
                <input
                  type="checkbox"
                  checked={recordarUsuario}
                  onChange={(event) => setRecordarUsuario(event.target.checked)}
                  className="size-5 rounded accent-ds-primary"
                />
                Recordar mi usuario
              </label>

              <Button type="submit" bloque cargando={cargando} className="h-[52px] text-[15px]">
                {cargando ? (
                  'Ingresando…'
                ) : (
                  <>
                    Ingresar
                    <ArrowRight aria-hidden />
                  </>
                )}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-[12px] text-ds-text-secondary">
                <ShieldCheck aria-hidden className="size-4" />
                Acceso seguro para tu organización
              </p>
            </form>
          </div>

          <p className="flex justify-between text-[12px] text-ds-text-secondary">
            <span>© 2026 Apollo</span>
            <span>Formación que impulsa tu futuro</span>
          </p>
        </section>
      </div>
    </main>
  )
}

function subdominioActual() {
  const host = window.location.hostname.toLowerCase()
  const local = import.meta.env.VITE_APOLLO_DEFAULT_TENANT
  if (host === 'localhost' || host === '[::1]' || /^\d+(?:\.\d+){3}$/.test(host)) return local ?? ''
  const partes = host.split('.')
  const subdominio = partes.length > 2 || host.endsWith('.localhost') ? partes[0] : ''
  return SUBDOMINIOS_RESERVADOS.has(subdominio) ? '' : subdominio
}
