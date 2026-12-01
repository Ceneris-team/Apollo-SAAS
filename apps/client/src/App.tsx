import { MaterialesPage } from './features/admin/capacitaciones/MaterialesPage'
import { CapsulasPage } from './features/admin/capacitaciones/CapsulasPage'
import { RecorridoPage } from './features/admin/capacitaciones/RecorridoPage'
import { CapacitacionesPage } from './features/admin/capacitaciones/CapacitacionesPage'
import { AdminDashboard } from './features/admin/pages/AdminDashboard'
import { CambiarPasswordPage } from './features/auth/pages/CambiarPasswordPage'
import { LoginPage } from './features/auth/pages/LoginPage'
import { RUTA_CAMBIAR_PASSWORD } from './shared/lib/sesion'
import { AreasPuestosPage } from './features/admin/organizacion/AreasPuestosPage'
import { SedesPage } from './features/admin/sedes/SedesPage'
import { UsuariosPage } from './features/admin/usuarios/UsuariosPage'
import { EmpresasPage } from './features/superadmin/empresas/EmpresasPage'
import { useVigilanteSesion } from './shared/hooks/useVigilanteSesion'

/** Páginas que requieren sesión: se revisa periódicamente que siga siendo válida. */
function ConSesion({ children }: { children: React.ReactNode }) {
  useVigilanteSesion()
  return children
}

export default function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '')

  const curso = pathname.match(/^\/(?:admin|supervisor)\/capacitaciones\/([0-9a-f-]{36})\/(materiales|capsulas|recorrido)$/i)
  if (curso) {
    const [, id, seccion] = curso
    if (seccion === 'materiales') return <ConSesion><MaterialesPage key={id} cursoId={id} /></ConSesion>
    if (seccion === 'capsulas') return <ConSesion><CapsulasPage key={id} cursoId={id} /></ConSesion>
    return <ConSesion><RecorridoPage key={id} cursoId={id} /></ConSesion>
  }

  if (pathname === '/admin/capacitaciones' || pathname === '/supervisor/capacitaciones') return <ConSesion><CapacitacionesPage /></ConSesion>
  if (pathname === '/login') return <LoginPage />
  if (pathname === RUTA_CAMBIAR_PASSWORD) return <ConSesion><CambiarPasswordPage /></ConSesion>
  if (pathname === '/superadmin/empresas') return <ConSesion><EmpresasPage /></ConSesion>
  if (pathname === '/admin/usuarios') return <ConSesion><UsuariosPage /></ConSesion>
  if (pathname === '/admin/sedes') return <ConSesion><SedesPage /></ConSesion>
  if (pathname === '/admin/areas-puestos') return <ConSesion><AreasPuestosPage /></ConSesion>
  return <ConSesion><AdminDashboard /></ConSesion>
}
