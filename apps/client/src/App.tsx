import { MaterialesPage } from './features/admin/capacitaciones/MaterialesPage'
import { CapsulasPage } from './features/admin/capacitaciones/CapsulasPage'
import { RecorridoPage } from './features/admin/capacitaciones/RecorridoPage'
import { PreguntasPage } from './features/preguntas/PreguntasPage'
import { MisCapacitacionesPage } from './features/trabajador/MisCapacitacionesPage'
import { lazy, Suspense, useEffect } from 'react'
import { CapacitacionesPage } from './features/admin/capacitaciones/CapacitacionesPage'
import { CambiarPasswordPage } from './features/auth/pages/CambiarPasswordPage'
import { LoginPage } from './features/auth/pages/LoginPage'
import { WorkerDashboard } from './features/worker/pages/WorkerDashboard'
import {
  destinoPorRol,
  obtenerUsuarioSesion,
  RUTA_CAMBIAR_PASSWORD,
  RUTA_PERFIL,
} from './shared/lib/sesion'
import { PerfilPage } from './features/perfil/PerfilPage'
import { UploadsPage } from './features/uploads/UploadsPage'
import { AreasPuestosPage } from './features/admin/organizacion/AreasPuestosPage'
import { SedesPage } from './features/admin/sedes/SedesPage'
import { UsuariosPage } from './features/admin/usuarios/UsuariosPage'
import { EmpresasPage } from './features/superadmin/empresas/EmpresasPage'
import { useVigilanteSesion } from './shared/hooks/useVigilanteSesion'

// HU-20: el visor se descarga aparte, solo al abrir una cápsula de diapositivas.
const VisorDiapositivasPage = lazy(() => import('./features/diapositivas/VisorDiapositivasPage'))

/** Páginas que requieren sesión: se revisa periódicamente que siga siendo válida. */
function ConSesion({ children }: { children: React.ReactNode }) {
  const estado = useVigilanteSesion()
  if (estado === 'verificando')
    return (
      <main className="ds-app grid min-h-screen place-items-center p-6" role="status">
        Verificando tu sesión…
      </main>
    )
  if (estado === 'error')
    return (
      <main className="ds-app grid min-h-screen place-items-center p-6">
        <div role="alert" className="max-w-[28rem] text-center">
          <p>No se pudo verificar tu sesión. Comprueba tu conexión e inténtalo nuevamente.</p>
          <button
            type="button"
            className="mt-4 font-medium text-ds-accent underline"
            onClick={() => window.location.reload()}
          >
            Reintentar
          </button>
        </div>
      </main>
    )
  return children
}

function InicioSegunRol() {
  const rol = obtenerUsuarioSesion()?.role

  useEffect(() => {
    window.location.replace(destinoPorRol(rol))
  }, [rol])

  return (
    <main className="ds-app grid min-h-screen place-items-center p-6" role="status">
      Abriendo tu espacio…
    </main>
  )
}

export default function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '')

  // HU-44: el trabajador no usa las pantallas de administración; su inicio es «Mis capacitaciones».
  if (
    obtenerUsuarioSesion()?.role === 'TRABAJADOR' &&
    /^\/(admin|supervisor|superadmin)(\/|$)/.test(pathname)
  ) {
    window.location.replace('/mis-capacitaciones')
    return null
  }
  if (pathname === '/trabajador')
    return (
      <ConSesion>
        <WorkerDashboard />
      </ConSesion>
    )
  if (pathname === '/trabajador/capacitaciones')
    return (
      <ConSesion>
        <MisCapacitacionesPage />
      </ConSesion>
    )

  // DEF-16: el trabajador abre el visor desde «Mis capacitaciones» (/trabajador/…).
  const visor = pathname.match(
    /^\/(?:admin|supervisor|trabajador)\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/diapositivas$/i,
  )
  if (visor)
    return (
      <ConSesion>
        <Suspense fallback={<div className="fixed inset-0 bg-[#0b1220]" />}>
          <VisorDiapositivasPage key={visor[2]} cursoId={visor[1]} capsulaId={visor[2]} />
        </Suspense>
      </ConSesion>
    )

  const curso = pathname.match(
    /^\/(?:admin|supervisor)\/capacitaciones\/([0-9a-f-]{36})\/(materiales|capsulas|recorrido|preguntas)$/i,
  )
  if (curso) {
    const [, id, seccion] = curso
    if (seccion === 'materiales')
      return (
        <ConSesion>
          <MaterialesPage key={id} cursoId={id} />
        </ConSesion>
      )
    if (seccion === 'capsulas')
      return (
        <ConSesion>
          <CapsulasPage key={id} cursoId={id} />
        </ConSesion>
      )
    if (seccion === 'preguntas')
      return (
        <ConSesion>
          <PreguntasPage key={id} cursoId={id} />
        </ConSesion>
      )
    return (
      <ConSesion>
        <RecorridoPage key={id} cursoId={id} />
      </ConSesion>
    )
  }

  if (pathname === '/admin/capacitaciones' || pathname === '/supervisor/capacitaciones')
    return (
      <ConSesion>
        <CapacitacionesPage />
      </ConSesion>
    )
  if (pathname === '/mis-capacitaciones')
    return (
      <ConSesion>
        <MisCapacitacionesPage />
      </ConSesion>
    )
  if (pathname === '/login') return <LoginPage />
  if (pathname === RUTA_CAMBIAR_PASSWORD)
    return (
      <ConSesion>
        <CambiarPasswordPage />
      </ConSesion>
    )
  if (pathname === RUTA_PERFIL)
    return (
      <ConSesion>
        <PerfilPage />
      </ConSesion>
    )
  if (pathname === '/superadmin/empresas')
    return (
      <ConSesion>
        <EmpresasPage />
      </ConSesion>
    )
  if (pathname === '/admin/usuarios')
    return (
      <ConSesion>
        <UsuariosPage />
      </ConSesion>
    )
  if (pathname === '/admin/sedes')
    return (
      <ConSesion>
        <SedesPage />
      </ConSesion>
    )
  if (pathname === '/admin/areas-puestos')
    return (
      <ConSesion>
        <AreasPuestosPage />
      </ConSesion>
    )
  if (pathname === '/admin/archivos')
    return (
      <ConSesion>
        <UploadsPage />
      </ConSesion>
    )
  if (obtenerUsuarioSesion()?.role === 'TRABAJADOR')
    return (
      <ConSesion>
        <MisCapacitacionesPage />
      </ConSesion>
    )
  return (
    <ConSesion>
      <InicioSegunRol />
    </ConSesion>
  )
}
