import { useState, type FormEvent } from 'react'
import { MarcaApollo } from '../../../shared/components/Logo'
import { CheckCircle2, Circle } from 'lucide-react'
import { cn } from '../../../shared/lib/cn'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { claseControl } from '../../../shared/components/ui/estilos'
import {
  apiFetch,
  cerrarSesion,
  destinoPorRol,
  guardarUsuarioSesion,
} from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'
import { PASSWORD_MAX, REGLAS_PASSWORD_TEMPORAL } from '../../../shared/lib/reglasPassword'

export function CambiarPasswordPage() {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reglasOk = REGLAS_PASSWORD_TEMPORAL.every((regla) => regla.valida(nueva))

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    if (!reglasOk) {
      setError('Completa los requisitos de contraseña indicados en el formulario.')
      return
    }
    if (nueva === actual) {
      setError('La nueva contraseña no puede ser igual a la temporal.')
      return
    }
    if (nueva !== confirmacion) {
      setError('Las contraseñas nuevas no coinciden.')
      return
    }

    setGuardando(true)
    try {
      const respuesta = await apiFetch('/api/auth/cambiar-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ passwordActual: actual, passwordNueva: nueva }),
      })
      const data = await respuesta.json().catch(() => null)
      if (!respuesta.ok) {
        const mensaje = Array.isArray(data?.message) ? data.message[0] : data?.message
        setError(typeof mensaje === 'string' ? mensaje : 'No se pudo cambiar la contraseña.')
        return
      }

      guardarUsuarioSesion(data.user)
      notify.success('Contraseña actualizada')
      window.location.assign(destinoPorRol(data.user?.role))
    } catch {
      setError('No se pudo conectar. Revisa tu conexión e inténtalo nuevamente.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <main className="ds-app min-h-screen bg-ds-surface">
      <section
        className="flex min-h-screen flex-col justify-between px-6 py-7 sm:px-10 lg:py-9"
        aria-label="Cambio obligatorio de contraseña"
      >
        <div className="flex items-center justify-between">
          <MarcaApollo />
          <Button variante="ghost" onClick={() => cerrarSesion()}>
            Cerrar sesión
          </Button>
        </div>
        <div className="mx-auto my-14 w-full max-w-[440px]">
          <h1 className="mb-2 text-[28px] font-bold leading-9 tracking-[-0.03em]">
            Crea tu contraseña
          </h1>
          <p className="mb-[30px] mt-0 text-[15px] leading-relaxed text-muted-foreground">
            Estás usando una contraseña temporal. Cámbiala por una que solo tú conozcas para
            continuar.
          </p>

          {error && (
            <div className="mb-5">
              <Alerta>{error}</Alerta>
            </div>
          )}

          <form onSubmit={guardar} noValidate>
            <label htmlFor="password-actual" className="mb-[9px] block text-[13px] font-semibold">
              Contraseña temporal
            </label>
            <input
              id="password-actual"
              type={mostrar ? 'text' : 'password'}
              autoComplete="current-password"
              value={actual}
              onChange={(event) => setActual(event.target.value)}
              required
              maxLength={1024}
              className={claseControl}
            />

            <label
              htmlFor="password-nueva"
              className="mb-[9px] mt-[22px] block text-[13px] font-semibold"
            >
              Nueva contraseña
            </label>
            <input
              id="password-nueva"
              type={mostrar ? 'text' : 'password'}
              autoComplete="new-password"
              value={nueva}
              onChange={(event) => setNueva(event.target.value)}
              required
              maxLength={PASSWORD_MAX * 2}
              className={claseControl}
            />

            <ul
              className="mt-3 flex flex-col gap-1.5 text-[13px]"
              aria-label="Requisitos de la contraseña"
            >
              {REGLAS_PASSWORD_TEMPORAL.map((regla) => {
                const cumple = regla.valida(nueva)
                return (
                  <li
                    key={regla.texto}
                    className={cn(
                      'flex items-center gap-2',
                      cumple ? 'text-success' : 'text-muted-foreground',
                    )}
                  >
                    {cumple ? (
                      <CheckCircle2 aria-hidden className="size-4" />
                    ) : (
                      <Circle aria-hidden className="size-4" />
                    )}
                    {regla.texto}
                  </li>
                )
              })}
              <li
                className={cn(
                  'flex items-center gap-2',
                  nueva && nueva !== actual ? 'text-success' : 'text-muted-foreground',
                )}
              >
                {nueva && nueva !== actual ? (
                  <CheckCircle2 aria-hidden className="size-4" />
                ) : (
                  <Circle aria-hidden className="size-4" />
                )}
                Distinta de la contraseña temporal
              </li>
            </ul>

            <label
              htmlFor="password-confirmacion"
              className="mb-[9px] mt-[22px] block text-[13px] font-semibold"
            >
              Repite la nueva contraseña
            </label>
            <input
              id="password-confirmacion"
              type={mostrar ? 'text' : 'password'}
              autoComplete="new-password"
              value={confirmacion}
              onChange={(event) => setConfirmacion(event.target.value)}
              required
              maxLength={PASSWORD_MAX * 2}
              className={claseControl}
            />

            <label className="my-[18px] flex items-center gap-2.5 text-[14px] text-foreground">
              <input
                type="checkbox"
                checked={mostrar}
                onChange={(event) => setMostrar(event.target.checked)}
                className="size-5 accent-primary"
              />
              Mostrar contraseñas
            </label>

            <Button type="submit" bloque cargando={guardando} className="h-[52px] text-[15px]">
              {guardando ? 'Guardando…' : 'Guardar y continuar'}
            </Button>
          </form>
        </div>
        <div className="text-[12px] text-muted-foreground">© 2026 Apollo</div>
      </section>
    </main>
  )
}
