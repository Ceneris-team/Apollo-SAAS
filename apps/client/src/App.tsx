import { CapacitacionesPage } from './features/admin/capacitaciones/CapacitacionesPage'
import { AdminDashboard } from './features/admin/pages/AdminDashboard'
import { CambiarPasswordPage } from './features/auth/pages/CambiarPasswordPage'
import { LoginPage } from './features/auth/pages/LoginPage'
import { RUTA_CAMBIAR_PASSWORD, RUTA_PERFIL } from './shared/lib/sesion'
import { PerfilPage } from './features/perfil/PerfilPage'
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

  if (pathname === '/admin/capacitaciones' || pathname === '/supervisor/capacitaciones') return <ConSesion><CapacitacionesPage /></ConSesion>
  if (pathname === '/login') return <LoginPage />
  if (pathname === RUTA_CAMBIAR_PASSWORD) return <ConSesion><CambiarPasswordPage /></ConSesion>
  if (pathname === RUTA_PERFIL) return <ConSesion><PerfilPage /></ConSesion>
  if (pathname === '/superadmin/empresas') return <ConSesion><EmpresasPage /></ConSesion>
  if (pathname === '/admin/usuarios') return <ConSesion><UsuariosPage /></ConSesion>
  if (pathname === '/admin/sedes') return <ConSesion><SedesPage /></ConSesion>
  if (pathname === '/admin/areas-puestos') return <ConSesion><AreasPuestosPage /></ConSesion>
  return <ConSesion><AdminDashboard /></ConSesion>
}
