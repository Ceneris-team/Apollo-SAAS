import { AdminDashboard } from './features/admin/pages/AdminDashboard'
import { LoginPage } from './features/auth/pages/LoginPage'

export default function App() {
  const { pathname } = window.location

  return pathname === '/login' || pathname === '/login/'
    ? <LoginPage />
    : <AdminDashboard />
}
