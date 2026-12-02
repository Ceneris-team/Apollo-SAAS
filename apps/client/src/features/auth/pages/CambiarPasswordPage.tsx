import { useState, type FormEvent } from 'react'
import { LogoCompleto } from '../../../shared/components/Logo'
import {
  apiFetch,
  cerrarSesion,
  destinoPorRol,
  guardarUsuarioSesion,
} from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'

const REGLAS = [
  { texto: 'Al menos 8 caracteres', valida: (valor: string) => valor.length >= 8 },
  { texto: 'Al menos una letra', valida: (valor: string) => /\p{L}/u.test(valor) },
  { texto: 'Al menos un número', valida: (valor: string) => /\d/.test(valor) },
]

export function CambiarPasswordPage() {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [mostrar, setMostrar] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reglasOk = REGLAS.every((regla) => regla.valida(nueva))

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    if (!reglasOk) {
      setError('La nueva contraseña debe tener al menos 8 caracteres, con letras y números.')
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
    <main className="ds-app min-h-screen bg-[#ebf0fe] text-[#0b0a0a]">
      <section
        className="flex min-h-screen flex-col justify-between px-6 py-7 sm:px-10 lg:py-9"
        aria-label="Cambio obligatorio de contraseña"
      >
        <div className="flex items-center justify-between">
          <LogoCompleto className="h-14" />
          <button
            type="button"
            onClick={() => cerrarSesion()}
            className="rounded px-3 py-1 text-xs font-semibold text-[#847d77] hover:bg-[#f6f1ec]"
          >
            Cerrar sesión
          </button>
        </div>
        <div className="mx-auto my-14 w-full max-w-[480px] rounded-ds-card border border-ds-border bg-white p-8 shadow-[0_12px_35px_rgba(15,44,93,.08)]">
          <div className="text-xs font-bold uppercase tracking-[.12em] text-[#24549d]">
            Primer ingreso
          </div>
          <h1 className="mb-2 mt-3 text-[30px] font-bold leading-[1.12] tracking-[-1px] sm:text-[34px]">
            Crea tu nueva contraseña
          </h1>
          <p className="mb-[30px] mt-0 text-[15px] leading-relaxed text-[#817b76]">
            Estás usando una contraseña temporal. Cámbiala por una que solo tú conozcas para
            continuar.
          </p>

          {error && (
            <p
              role="alert"
              className="mb-5 rounded-lg border border-[#f3c4aa] bg-[#fff4ec] px-4 py-3 text-sm leading-relaxed text-[#963f12]"
            >
              {error}
            </p>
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
              className="h-[50px] w-full rounded-ds-control border border-[#d3deed] px-[14px] text-sm outline-none focus:border-[#24549d] focus:ring-[3px] focus:ring-[#24549d1c]"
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
              minLength={8}
              maxLength={128}
              className="h-[50px] w-full rounded-ds-control border border-[#d3deed] px-[14px] text-sm outline-none focus:border-[#24549d] focus:ring-[3px] focus:ring-[#24549d1c]"
            />

            <ul
              className="mt-3 flex flex-col gap-1 text-xs"
              aria-label="Requisitos de la contraseña"
            >
              {REGLAS.map((regla) => {
                const cumple = regla.valida(nueva)
                return (
                  <li key={regla.texto} className={cumple ? 'text-[#2f7d4f]' : 'text-[#9a938d]'}>
                    <span aria-hidden="true">{cumple ? '✓' : '○'}</span> {regla.texto}
                  </li>
                )
              })}
              <li className={nueva && nueva !== actual ? 'text-[#2f7d4f]' : 'text-[#9a938d]'}>
                <span aria-hidden="true">{nueva && nueva !== actual ? '✓' : '○'}</span> Distinta de
                la contraseña temporal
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
              maxLength={128}
              className="h-[50px] w-full rounded-ds-control border border-[#d3deed] px-[14px] text-sm outline-none focus:border-[#24549d] focus:ring-[3px] focus:ring-[#24549d1c]"
            />

            <label className="my-[18px] flex items-center gap-2 text-xs text-[#66605b]">
              <input
                type="checkbox"
                checked={mostrar}
                onChange={(event) => setMostrar(event.target.checked)}
                className="h-[15px] w-[15px] accent-[#0f2c5d]"
              />
              Mostrar contraseñas
            </label>

            <button
              type="submit"
              disabled={guardando}
              className="h-[50px] w-full rounded-ds-control border-0 bg-[#0f2c5d] text-sm font-bold text-white shadow-[0_5px_12px_#0f2c5d2e] transition hover:bg-[#1b4079] disabled:cursor-wait disabled:opacity-60"
            >
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </form>
        </div>
        <div className="text-[11px] text-[#a49d97]">
          © 2026 Apollo · Formación que impulsa tu futuro
        </div>
      </section>
    </main>
  )
}
