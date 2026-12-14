import { lazy, Suspense, useEffect } from 'react'
import { MaterialesPage } from './features/admin/capacitaciones/MaterialesPage'
import { CapsulasPage } from './features/admin/capacitaciones/CapsulasPage'
import { RecorridoPage } from './features/admin/capacitaciones/RecorridoPage'
import { PreguntasPage } from './features/preguntas/PreguntasPage'
import { MisCapacitacionesPage } from './features/trabajador/MisCapacitacionesPage'
import { CursoModulosPage } from './features/trabajador/CursoModulosPage'
import { CapacitacionesPage } from './features/admin/capacitaciones/CapacitacionesPage'
import { AdminDashboard } from './features/admin/pages/AdminDashboard'
import { CambiarPasswordPage } from './features/auth/pages/CambiarPasswordPage'
import { LoginPage } from './features/auth/pages/LoginPage'
import {
  ArchivosEquipoPage,
  EquipoPage,
  ReportesPage,
  SuperadminInicio,
} from './features/espacios/EspaciosPage'
import { EvaluacionPage } from './features/espacios/EvaluacionPage'
import { PerfilPage } from './features/perfil/PerfilPage'
import { UploadsPage } from './features/uploads/UploadsPage'
import { AreasPuestosPage } from './features/admin/organizacion/AreasPuestosPage'
import { SedesPage } from './features/admin/sedes/SedesPage'
import { UsuariosPage } from './features/admin/usuarios/UsuariosPage'
import { EmpresasPage } from './features/superadmin/empresas/EmpresasPage'
import { useVigilanteSesion } from './shared/hooks/useVigilanteSesion'
import { esRol, INICIO } from './shared/lib/espacios'
import { RUTA_CAMBIAR_PASSWORD, RUTA_PERFIL } from './shared/lib/sesion'

const VisorDiapositivasPage = lazy(() => import('./features/diapositivas/VisorDiapositivasPage'))
const VideoModuloPage = lazy(() => import('./features/trabajador/video/VideoModuloPage'))
const PracticaInteraccionPage = import.meta.env.DEV
  ? lazy(() => import('./features/player/juegos/PracticaInteraccionPage'))
  : null

function Redirigir({ destino }: { destino: string }) {
  useEffect(() => window.location.replace(destino), [destino])
  return (
    <main className="ds-app grid min-h-screen place-items-center p-6" role="status">
      Abriendo tu espacio…
    </main>
  )
}

function RutaPrivada({ ruta }: { ruta: string }) {
  const { estado, usuario } = useVigilanteSesion()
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
  if (!usuario || !esRol(usuario.role)) return <Redirigir destino="/login" />
  const inicio = INICIO[usuario.role]
  if (usuario.debeCambiarPassword)
    return ruta === RUTA_CAMBIAR_PASSWORD ? (
      <CambiarPasswordPage />
    ) : (
      <Redirigir destino={RUTA_CAMBIAR_PASSWORD} />
    )
  if (ruta === RUTA_PERFIL) return <PerfilPage />
  if (ruta === '/mis-capacitaciones' && usuario.role === 'TRABAJADOR')
    return <Redirigir destino="/trabajador/capacitaciones" />
  if (ruta !== inicio && !ruta.startsWith(`${inicio}/`)) return <Redirigir destino={inicio} />

  // DEF-16: el trabajador abre el visor desde «Mis capacitaciones» (/trabajador/…).
  const visor = ruta.match(
    /^\/(?:admin|supervisor|trabajador)\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/diapositivas$/i,
  )
  if (visor)
    return (
      <Suspense fallback={<div className="fixed inset-0 bg-[#0b1220]" />}>
        <VisorDiapositivasPage key={visor[2]} cursoId={visor[1]} capsulaId={visor[2]} />
      </Suspense>
    )
  // HU-45: módulo de video del trabajador (solo deja retroceder).
  const videoTrabajador = ruta.match(
    /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/video$/i,
  )
  if (videoTrabajador)
    return (
      <Suspense fallback={null}>
        <VideoModuloPage
          key={videoTrabajador[2]}
          cursoId={videoTrabajador[1]}
          capsulaId={videoTrabajador[2]}
        />
      </Suspense>
    )
  // v2: curso del trabajador por módulos (cápsula = módulo).
  const cursoTrabajador = ruta.match(/^\/trabajador\/capacitaciones\/([0-9a-f-]{36})$/i)
  if (cursoTrabajador)
    return <CursoModulosPage key={cursoTrabajador[1]} cursoId={cursoTrabajador[1]} />
  const curso = ruta.match(
    /^\/(?:admin|supervisor)\/capacitaciones\/([0-9a-f-]{36})\/(materiales|capsulas|recorrido|preguntas)$/i,
  )
  if (curso) {
    const [, id, seccion] = curso
    if (seccion === 'materiales') return <MaterialesPage key={id} cursoId={id} />
    if (seccion === 'capsulas') return <CapsulasPage key={id} cursoId={id} />
    if (seccion === 'preguntas') return <PreguntasPage key={id} cursoId={id} />
    return <RecorridoPage key={id} cursoId={id} />
  }

  switch (ruta) {
    case '/admin':
      return <AdminDashboard />
    case '/admin/capacitaciones':
      return <CapacitacionesPage />
    case '/admin/contenido-ia':
      return <CapacitacionesPage asistida />
    case '/admin/evaluacion':
      return <EvaluacionPage />
    case '/admin/reportes':
      return <ReportesPage rol="ADMINISTRADOR_EMPRESA" />
    case '/admin/usuarios':
      return <UsuariosPage />
    case '/admin/sedes':
      return <SedesPage />
    case '/admin/areas-puestos':
      return <AreasPuestosPage />
    case '/admin/archivos':
      return <UploadsPage />
    case '/supervisor':
      return <EquipoPage inicio />
    case '/supervisor/equipo':
      return <EquipoPage />
    case '/supervisor/capacitaciones':
      return <ReportesPage rol="SUPERVISOR" capacitaciones />
    case '/supervisor/reportes':
      return <ReportesPage rol="SUPERVISOR" />
    case '/supervisor/archivos':
      return <ArchivosEquipoPage />
    case '/superadmin':
      return <SuperadminInicio />
    case '/superadmin/empresas':
      return <EmpresasPage />
    case '/trabajador':
      return <MisCapacitacionesPage vista="inicio" />
    case '/trabajador/capacitaciones':
      return <MisCapacitacionesPage />
    case '/trabajador/progreso':
      return <MisCapacitacionesPage vista="progreso" />
    default:
      return <Redirigir destino={inicio} />
  }
}

export default function App() {
  const ruta = window.location.pathname.replace(/\/+$/, '') || '/'
  if (PracticaInteraccionPage && ruta === '/dev/ht-18')
    return (
      <Suspense fallback={<p role="status">Cargando la práctica…</p>}>
        <PracticaInteraccionPage />
      </Suspense>
    )
  return ruta === '/login' ? <LoginPage /> : <RutaPrivada ruta={ruta} />
}
