import { AdminDashboard } from './features/admin/pages/AdminDashboard'
import { LoginPage } from './features/auth/pages/LoginPage'
import { UsuariosPage } from './features/admin/usuarios/UsuariosPage'
import { EmpresasPage } from './features/superadmin/empresas/EmpresasPage'

export default function App() {
  const pathname = window.location.pathname.replace(/\/+$/, '')

  if (pathname === '/login') return <LoginPage />
  if (pathname === '/superadmin/empresas') return <EmpresasPage />
  if (pathname === '/admin/usuarios') return <UsuariosPage />
  return <AdminDashboard />
}
