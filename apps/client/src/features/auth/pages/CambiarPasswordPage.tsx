import { useState, type FormEvent } from 'react'
import { LogoCompleto } from '../../../shared/components/Logo'
import { apiFetch, cerrarSesion, destinoPorRol, guardarUsuarioSesion } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'

/** Mismas reglas que valida el API (HU-07, APO-36). */
const REGLAS = [
  { id: 'largo', texto: 'Al menos 8 caracteres', cumple: (p: string) => p.length >= 8 },
  { id: 'letra', texto: 'Al menos una letra', cumple: (p: string) => /\p{L}/u.test(p) },
  { id: 'numero', texto: 'Al menos un número', cumple: (p: string) => /\d/.test(p) },
]

const cajaClase =
  'flex h-[50px] items-center gap-[10px] rounded-lg border border-[#e7e2dd] bg-white px-[14px] transition focus-within:border-[#f47721] focus-within:ring-[3px] focus-within:ring-[#f477211c]'
const inputClase =
  'min-w-0 flex-1 border-0 bg-transparent text-sm text-[#28231f] outline-none placeholder:text-[#b2aba5]'

function CampoPassword({ id, label, valor, onCambio, autoComplete, visible }: {
  id: string
  label: string
  valor: string
  onCambio: (valor: string) => void
  autoComplete: string
  visible: boolean
}) {
  return (
    <div className='mt-[22px] first:mt-0'>
      <label htmlFor={id} className='mb-[9px] block text-[13px] font-semibold'>{label}</label>
      <div className={cajaClase}>
        <svg viewBox='0 0 24 24' fill='none' aria-hidden='true' className='h-[18px] w-[18px] text-[#a29a93]'><rect x='4.5' y='10' width='15' height='11' rx='2' stroke='currentColor' strokeWidth='1.7' /><path d='M8 10V7a4 4 0 0 1 8 0v3' stroke='currentColor' strokeWidth='1.7' strokeLinecap='round' /></svg>
        <input id={id} type={visible ? 'text' : 'password'} autoComplete={autoComplete} value={valor} required maxLength={128}
          onChange={(e) => onCambio(e.target.value)} className={inputClase} />
      </div>
    </div>
  )
}

/**
 * HU-07: cambio obligatorio de la contraseña temporal en el primer ingreso.
 * Mientras no se cambie, el API rechaza el resto de pantallas y el cliente trae aquí.
 */
export function CambiarPasswordPage() {
  const [actual, setActual] = useState('')
  const [nueva, setNueva] = useState('')
  const [confirmacion, setConfirmacion] = useState('')
  const [visible, setVisible] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const reglasOk = REGLAS.every((r) => r.cumple(nueva))
  const coincide = confirmacion.length > 0 && nueva === confirmacion

  async function guardar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    setError(null)
    if (!reglasOk) return setError('La nueva contraseña debe tener al menos 8 caracteres, con letras y números.')
    if (nueva === actual) return setError('La nueva contraseña no puede ser igual a la temporal.')
    if (!coincide) return setError('Las contraseñas nuevas no coinciden.')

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
    <main className='min-h-screen bg-white text-[#211d1a]'>
      <section className='flex min-h-screen flex-col justify-between px-6 py-7 sm:px-10 lg:py-9' aria-label='Cambio de contraseña'>
        <div className='flex items-center justify-between'>
          <LogoCompleto className='h-14' />
          <button type='button' onClick={() => cerrarSesion()} className='rounded px-3 py-1 text-xs font-semibold text-[#847d77] hover:bg-[#f6f1ec]'>
            Cerrar sesión
          </button>
        </div>
        <div className='mx-auto my-14 w-full max-w-[414px]'>
          <div className='text-xs font-bold uppercase tracking-[.12em] text-[#d85d12]'>Primer ingreso</div>
          <h1 className='mb-2 mt-3 text-[30px] font-bold leading-[1.12] tracking-[-1px] sm:text-[34px]'>Crea tu nueva contraseña</h1>
          <p className='mb-[30px] mt-0 text-[15px] leading-relaxed text-[#817b76]'>
            Estás usando una contraseña temporal. Cámbiala por una que solo tú conozcas para continuar.
          </p>

          {error && <p role='alert' className='mb-5 rounded-lg border border-[#f3c4aa] bg-[#fff4ec] px-4 py-3 text-sm leading-relaxed text-[#963f12]'>{error}</p>}

          <form onSubmit={guardar} noValidate>
            <CampoPassword id='actual' label='Contraseña temporal' valor={actual} onCambio={setActual} autoComplete='current-password' visible={visible} />
            <CampoPassword id='nueva' label='Nueva contraseña' valor={nueva} onCambio={setNueva} autoComplete='new-password' visible={visible} />
            <ul className='mt-3 flex flex-col gap-1 text-xs' aria-label='Requisitos de la contraseña'>
              {REGLAS.map((r) => {
                const ok = r.cumple(nueva)
                return (
                  <li key={r.id} className={ok ? 'text-[#2f7d4f]' : 'text-[#9a938d]'}>
                    <span aria-hidden='true'>{ok ? '✓' : '○'}</span> {r.texto}
                  </li>
                )
              })}
              <li className={nueva && nueva !== actual ? 'text-[#2f7d4f]' : 'text-[#9a938d]'}>
                <span aria-hidden='true'>{nueva && nueva !== actual ? '✓' : '○'}</span> Distinta de la contraseña temporal
              </li>
            </ul>
            <CampoPassword id='confirmacion' label='Repite la nueva contraseña' valor={confirmacion} onCambio={setConfirmacion} autoComplete='new-password' visible={visible} />
            {confirmacion && !coincide && <p className='mt-2 text-xs text-[#963f12]'>Las contraseñas no coinciden.</p>}

            <label className='my-[18px] flex items-center gap-2 text-xs text-[#66605b]'>
              <input type='checkbox' checked={visible} onChange={(e) => setVisible(e.target.checked)} className='h-[15px] w-[15px] accent-[#ed701b]' />
              Mostrar contraseñas
            </label>

            <button type='submit' disabled={guardando}
              className='h-[50px] w-full rounded-lg border-0 bg-[#ed701b] text-sm font-bold text-white shadow-[0_5px_12px_#ed701b2e] transition hover:bg-[#d95c0c] disabled:cursor-wait disabled:opacity-60'>
              {guardando ? 'Guardando…' : 'Guardar'}
            </button>
          </form>
        </div>
        <div className='text-[11px] text-[#a49d97]'>© 2026 Apollo · Formación que impulsa tu futuro</div>
      </section>
    </main>
  )
}
