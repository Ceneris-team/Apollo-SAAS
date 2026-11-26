import { useState, type FormEvent } from 'react'
import { LogoCompleto } from '../../../shared/components/Logo'
import { guardarSesion, tomarAvisoLogin } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'

export function LoginPage() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [loading, setLoading] = useState(false)
  // Si se llegó aquí por un cierre forzado (empresa suspendida), se muestra el motivo.
  const [error, setError] = useState<string | null>(() => tomarAvisoLogin())

  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setLoading(true)
    setError(null)

    try {
      const response = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })

      if (response.status === 404 || response.status >= 500) {
        setError('El servicio de inicio de sesión no está disponible.')
        return
      }

      if (!response.ok) {
        const data = await response.json().catch(() => null)
        const message = Array.isArray(data?.message) ? data.message.join(', ') : data?.message
        setError(typeof message === 'string' && message ? message : 'Credenciales inválidas.')
        return
      }

      const data = await response.json()

      if (typeof data?.accessToken !== 'string' || !data?.user) {
        setError('La respuesta del servicio de inicio de sesión no es válida.')
        return
      }

      guardarSesion(data.accessToken, data.user)
      notify.success('Inicio de sesión exitoso')
      const destinos: Record<string, string> = {
        SUPERADMIN: '/superadmin/empresas',
        ADMINISTRADOR_EMPRESA: '/admin/usuarios',
      }
      window.location.assign(destinos[data.user.role] ?? '/')
    } catch {
      setError('Error de conexión. Intente nuevamente.')
    } finally {
      setLoading(false)
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface p-4 text-on-surface sm:p-8">
      <div className="w-full max-w-[28rem] rounded-xl border border-surface-container-high bg-surface-container-lowest p-6 shadow-sm sm:p-12">
        <LogoCompleto className="mx-auto mb-2 h-28" />
        <h1 className="mb-8 text-center font-headline-lg text-headline-lg">Iniciar Sesión</h1>
        {error && (
          <p role="alert" className="mb-6 rounded border border-error-container bg-error-container/20 p-4 text-error">
            {error}
          </p>
        )}
        <form onSubmit={handleLogin} className="space-y-6">
          <div>
            <label htmlFor="email" className="mb-2 block font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
              Correo Electrónico
            </label>
            <input
              id="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="ingresar@empresa.com"
              required
              className="w-full rounded border border-surface-container-high bg-surface-container-lowest p-2 focus:ring-1 focus:ring-primary"
            />
          </div>
          <div>
            <label htmlFor="password" className="mb-2 block font-label-sm text-label-sm uppercase tracking-wider text-on-surface-variant">
              Contraseña
            </label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="••••••••"
              required
              className="w-full rounded border border-surface-container-high bg-surface-container-lowest p-2 focus:ring-1 focus:ring-primary"
            />
          </div>
          <button type="submit" disabled={loading} className="w-full rounded bg-primary py-2 font-medium text-on-primary disabled:opacity-60">
            {loading ? 'Iniciando sesión...' : 'Acceder a la Plataforma'}
          </button>
        </form>
        <p className="mt-6 text-center text-sm text-on-surface-variant">
          ¿No tienes cuenta? <span className="text-primary">Regístrate</span>
        </p>
      </div>
    </main>
  )
}
