import { useState, type FormEvent } from 'react'
import { Building2, Eye, EyeOff, GraduationCap, LockKeyhole, ShieldCheck, User } from 'lucide-react'
import { SUBDOMINIOS_RESERVADOS } from '@apollo/shared/src/dtos/empresa.dto'
import { LogoCompleto } from '../../../shared/components/Logo'
import { SelectorTema } from '../../../shared/components/SelectorTema'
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
    <main className="ds-app min-h-screen font-sans">
      <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <section
          className="flex min-h-screen flex-col justify-between bg-ds-surface px-4 py-7 sm:px-10 lg:px-[clamp(48px,7vw,104px)] lg:py-9"
          aria-label="Acceso a Apollo"
        >
          <div className="flex items-center justify-between gap-3">
            <a className="w-fit" href="/login" aria-label="Apollo inicio">
              <LogoCompleto className="h-14" />
            </a>
            <SelectorTema />
          </div>

          <div className="mx-auto my-12 w-full max-w-[400px]">
            <p className="text-[13px] font-medium text-ds-accent">Tu espacio de aprendizaje</p>
            <h1 className="mt-2 text-[26px] font-semibold leading-tight tracking-[-0.6px] text-ds-text">
              Qué bueno tenerte de vuelta
            </h1>
            <p className="mt-1.5 text-[14px] text-ds-text-secondary">
              Ingresa tus datos para continuar con tu formación.
            </p>

            {error && (
              <div className="mt-6">
                <Alerta>{error}</Alerta>
              </div>
            )}

            <form onSubmit={ingresar} className="mt-7 flex flex-col gap-4">
              <div>
                <label htmlFor="subdominio" className={claseLabel}>
                  Subdominio de la empresa
                </label>
                <div className="relative">
                  <Building2
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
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
                    className={cn(claseControl, 'pl-10')}
                  />
                </div>
                <p id="ayuda-subdominio" className="mt-1 text-[12px] text-ds-text-secondary">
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
                    className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
                  />
                  <input
                    id="usuario"
                    name="username"
                    autoComplete="username"
                    value={usuario}
                    required
                    onChange={(event) => setUsuario(event.target.value)}
                    placeholder="Tu nombre de usuario"
                    className={cn(claseControl, 'pl-10')}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="password" className={claseLabel}>
                  Contraseña
                </label>
                <div className="relative">
                  <LockKeyhole
                    aria-hidden
                    className="pointer-events-none absolute left-3 top-1/2 size-[18px] -translate-y-1/2 text-ds-text-secondary"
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
                    className={cn(claseControl, 'px-10')}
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

              <div className="flex flex-wrap items-center justify-between gap-3 text-[13px]">
                <label className="flex items-center gap-2 text-ds-text-secondary">
                  <input
                    type="checkbox"
                    checked={recordarUsuario}
                    onChange={(event) => setRecordarUsuario(event.target.checked)}
                    className="size-4 rounded accent-ds-primary"
                  />
                  Recordar mi usuario
                </label>
                <a
                  href="mailto:soporte@apollo.app"
                  className="font-medium text-ds-accent hover:underline"
                >
                  ¿Necesitas ayuda?
                </a>
              </div>

              <Button type="submit" bloque cargando={cargando} className="mt-1">
                {cargando ? 'Ingresando…' : 'Ingresar'}
              </Button>
              <p className="flex items-center justify-center gap-1.5 text-[12px] text-ds-text-secondary">
                <ShieldCheck aria-hidden className="size-4" />
                Acceso seguro para tu organización
              </p>
            </form>
          </div>

          <p className="text-[12px] text-ds-text-secondary">
            © 2026 Apollo · Formación que impulsa tu futuro
          </p>
        </section>

        <aside
          className="hidden flex-col items-center justify-center border-l border-ds-border bg-ds-bg p-12 lg:flex"
          aria-label="Aprendizaje y crecimiento"
        >
          <div className="w-full max-w-[440px]">
            <span
              aria-hidden
              className="flex size-12 items-center justify-center rounded-ds-card bg-ds-accent-subtle text-ds-accent"
            >
              <GraduationCap className="size-6" />
            </span>
            <h2 className="mt-6 text-[26px] font-semibold leading-tight tracking-[-0.6px] text-ds-text">
              Aprende. Crece. Avanza.
            </h2>
            <p className="mt-2 text-[14px] leading-relaxed text-ds-text-secondary">
              Todo tu desarrollo profesional, en un solo lugar. Continúa donde lo dejaste y alcanza
              tu próximo objetivo.
            </p>
            <div className="mt-8 inline-flex items-center gap-2 rounded-ds-control border border-ds-border bg-ds-surface px-3 py-2 text-[13px] text-ds-text-secondary">
              <span aria-hidden className="size-1.5 rounded-full bg-ds-active" />
              Un paso más cerca de tu próximo logro
            </div>
          </div>
        </aside>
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
