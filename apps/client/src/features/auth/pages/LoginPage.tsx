import { useState, type FormEvent } from 'react'
import { LogoCompleto } from '../../../shared/components/Logo'
import { RUTA_CAMBIAR_PASSWORD, destinoPorRol, guardarUsuarioSesion, tomarAvisoLogin } from '../../../shared/lib/sesion'
import { notify } from '../../../shared/lib/toast'

export function LoginPage() {
  const [usuario, setUsuario] = useState(() => localStorage.getItem('apollo-usuario') ?? '')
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
        body: JSON.stringify({ usuario: usuario.trim(), password, subdominio: subdominioActual() || undefined }),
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
        setError(typeof mensaje === 'string' ? mensaje : 'No pudimos iniciar sesión. Intenta nuevamente más tarde.')
        return
      }

      if (recordarUsuario) localStorage.setItem('apollo-usuario', usuario.trim())
      else localStorage.removeItem('apollo-usuario')
      guardarUsuarioSesion(data.user)
      notify.success('Inicio de sesión exitoso')
      // HU-07: con contraseña temporal, primero se cambia.
      window.location.assign(data.user.debeCambiarPassword ? RUTA_CAMBIAR_PASSWORD : destinoPorRol(data.user.role))
    } catch {
      setError('No se pudo conectar. Revisa tu conexión e inténtalo nuevamente.')
    } finally {
      setCargando(false)
    }
  }

  return (
    <main className="min-h-screen bg-white text-[#211d1a]">
      <div className="grid min-h-screen lg:grid-cols-2">
        <section className="flex min-h-screen flex-col justify-between px-6 py-7 sm:px-10 lg:px-[clamp(48px,7vw,104px)] lg:py-9" aria-label="Acceso a Apollo">
          <a className="w-fit" href="/login" aria-label="Apollo inicio"><LogoCompleto className="h-14" /></a>
          <div className="mx-auto my-14 w-full max-w-[414px]">
            <div className="text-xs font-bold uppercase tracking-[.12em] text-[#d85d12]">Tu espacio de aprendizaje</div>
            <h1 className="mb-2 mt-3 text-[34px] font-bold leading-[1.12] tracking-[-1.5px] sm:text-[38px]">Qué bueno tenerte<br />de vuelta</h1>
            <p className="mb-[34px] mt-0 text-[15px] leading-relaxed text-[#817b76]">Ingresa tus datos para continuar con tu formación.</p>

            {error && <p role="alert" className="mb-5 rounded-lg border border-[#f3c4aa] bg-[#fff4ec] px-4 py-3 text-sm leading-relaxed text-[#963f12]">{error}</p>}

            <form onSubmit={ingresar}>
              <label htmlFor="usuario" className="mb-[9px] block text-[13px] font-semibold">Usuario</label>
              <div className="flex h-[50px] items-center gap-[10px] rounded-lg border border-[#e7e2dd] bg-white px-[14px] transition focus-within:border-[#f47721] focus-within:ring-[3px] focus-within:ring-[#f477211c]">
                <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-[18px] w-[18px] shrink-0 text-[#a29a93]"><circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.7" /><path d="M5 20c.5-3.3 3.1-5.2 7-5.2s6.5 1.9 7 5.2" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
                <input id="usuario" name="username" autoComplete="username" value={usuario} onChange={(event) => setUsuario(event.target.value)} placeholder="Tu nombre de usuario" required className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[#28231f] outline-none placeholder:text-[#b2aba5]" />
              </div>

              <div className="mt-[22px]">
                <label htmlFor="password" className="mb-[9px] block text-[13px] font-semibold">Contraseña</label>
                <div className="flex h-[50px] items-center gap-[10px] rounded-lg border border-[#e7e2dd] bg-white px-[14px] transition focus-within:border-[#f47721] focus-within:ring-[3px] focus-within:ring-[#f477211c]">
                  <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" className="h-[18px] w-[18px] text-[#a29a93]"><rect x="4.5" y="10" width="15" height="11" rx="2" stroke="currentColor" strokeWidth="1.7" /><path d="M8 10V7a4 4 0 0 1 8 0v3" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" /></svg>
                  <input id="password" name="password" type={mostrarPassword ? 'text' : 'password'} autoComplete="current-password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Tu contraseña" required className="min-w-0 flex-1 border-0 bg-transparent text-sm text-[#28231f] outline-none placeholder:text-[#b2aba5]" />
                  <button className="border-0 bg-transparent p-1 text-xs font-semibold text-[#847d77]" type="button" onClick={() => setMostrarPassword((visible) => !visible)}>{mostrarPassword ? 'Ocultar' : 'Ver'}</button>
                </div>
              </div>

              <div className="my-[18px] flex items-center justify-between gap-3 text-xs">
                <label className="flex items-center gap-2 text-[#66605b]"><input type="checkbox" checked={recordarUsuario} onChange={(event) => setRecordarUsuario(event.target.checked)} className="h-[15px] w-[15px] accent-[#ed701b]" />Recordar mi usuario</label>
                <a href="mailto:soporte@apollo.app" className="font-semibold text-[#d85d12] no-underline hover:underline">¿Necesitas ayuda?</a>
              </div>

              <button type="submit" disabled={cargando} className="h-[50px] w-full rounded-lg border-0 bg-[#ed701b] text-sm font-bold text-white shadow-[0_5px_12px_#ed701b2e] transition hover:bg-[#d95c0c] disabled:cursor-wait disabled:opacity-60">{cargando ? 'Ingresando…' : 'Ingresar'}</button>
              <p className="mt-5 flex items-center justify-center gap-[7px] text-[11px] text-[#9a938d]">Acceso seguro para tu organización</p>
            </form>
          </div>
          <div className="text-[11px] text-[#a49d97]">© 2026 Apollo · Formación que impulsa tu futuro</div>
        </section>

        <aside className="relative hidden min-h-[680px] items-center justify-center overflow-hidden bg-[#fff3e8] p-12 lg:flex" aria-label="Aprendizaje y crecimiento">
          <div className="pointer-events-none absolute -right-[210px] -top-[220px] h-[570px] w-[570px] rounded-full border border-[#f5c7a2]" />
          <div className="pointer-events-none absolute -bottom-[230px] -left-[190px] h-[430px] w-[430px] rounded-full border border-[#f5c7a2]" />
          <div className="relative z-10 w-full max-w-[570px] text-center">
            <div className="mx-auto mb-[30px] max-w-[440px]"><h2 className="mb-[11px] text-[34px] font-bold tracking-[-1.1px]">Aprende. Crece. Avanza.</h2><p className="m-0 text-sm leading-[1.65] text-[#876e5d]">Todo tu desarrollo profesional, en un solo lugar. Continúa donde lo dejaste y alcanza tu próximo objetivo.</p></div>
            <svg className="w-full drop-shadow-[0_22px_30px_#ad67321c]" viewBox="0 0 600 440" fill="none" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Una persona aprende frente a una computadora">
              <ellipse cx="303" cy="393" rx="231" ry="22" fill="#EBC6A8" opacity=".45" /><circle cx="303" cy="212" r="164" fill="#FBE1CB" /><circle cx="303" cy="212" r="132" stroke="#F1B98E" strokeDasharray="4 8" />
              <rect x="171" y="119" width="258" height="175" rx="13" fill="#3B312B" /><rect x="181" y="129" width="238" height="151" rx="7" fill="#FFF9F3" /><rect x="199" y="148" width="87" height="113" rx="7" fill="#FFE5D1" /><circle cx="243" cy="180" r="21" fill="#F5A06A" /><path d="M208 241c3-24 17-38 35-38 19 0 33 14 36 38" fill="#E97327" /><rect x="303" y="152" width="93" height="9" rx="4.5" fill="#E9E1DA" /><rect x="303" y="172" width="76" height="9" rx="4.5" fill="#E9E1DA" /><rect x="303" y="198" width="91" height="7" rx="3.5" fill="#F3C5A4" /><rect x="303" y="213" width="75" height="7" rx="3.5" fill="#F3C5A4" /><rect x="303" y="238" width="54" height="18" rx="9" fill="#EE7628" />
              <path d="M155 294h290l-23 20H179l-24-20Z" fill="#5A4B42" /><rect x="275" y="314" width="50" height="43" rx="4" fill="#D6C3B3" /><path d="M248 359h104l15 13H233l15-13Z" fill="#B59C88" />
              <path d="M449 285c0-25 20-45 45-45h12v105h-57v-60Z" fill="#F2A365" /><path d="M471 239v-27c0-14 11-25 25-25s25 11 25 25v45" stroke="#D86A22" strokeWidth="7" strokeLinecap="round" /><path d="M459 345h58l-8 28h-42l-8-28Z" fill="#E8792E" /><circle cx="487" cy="280" r="22" fill="#FFF5ED" /><path d="m480 280 5 5 10-11" stroke="#E8792E" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              <path d="M112 285c0-15 12-27 27-27s27 12 27 27v13h-54v-13Z" fill="#EE7628" /><path d="M107 355h66l-10 23h-46l-10-23Z" fill="#D98751" /><path d="M127 104V81m0 0-9 10m9-10 9 10M456 111V91m0 0-8 8m8-8 8 8" stroke="#E98A4C" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" /><circle cx="450" cy="169" r="10" fill="#F1AF7D" /><circle cx="157" cy="174" r="7" fill="#F1AF7D" />
            </svg>
            <div className="mt-1 inline-flex items-center gap-2 rounded-full border border-[#f3d1b7] bg-[#fff9f4c9] px-[15px] py-[10px] text-[11px] text-[#855d43]"><span className="h-[7px] w-[7px] rounded-full bg-[#ed701b]" />Un paso más cerca de tu próximo logro</div>
          </div>
        </aside>
      </div>
    </main>
  )
}

function subdominioActual() {
  const host = window.location.hostname.toLowerCase()
  const local = import.meta.env.VITE_APOLLO_DEFAULT_TENANT
  if (host === 'localhost' || /^\d+(?:\.\d+){3}$/.test(host)) return local ?? ''
  const partes = host.split('.')
  return partes.length > 2 ? partes[0] : ''
}
