import { lazy, Suspense, useEffect } from 'react'
import { MaterialesPage } from './features/admin/capacitaciones/MaterialesPage'
import { CapsulasPage } from './features/admin/capacitaciones/CapsulasPage'
import { ImagenesJuegosPage } from './features/admin/capacitaciones/ImagenesJuegosPage'
import { RecorridoPage } from './features/admin/capacitaciones/RecorridoPage'
import { PreguntasPage } from './features/preguntas/PreguntasPage'
import { MisCapacitacionesPage } from './features/trabajador/MisCapacitacionesPage'
import { CursoModulosPage } from './features/trabajador/CursoModulosPage'
import { CapacitacionesPage } from './features/admin/capacitaciones/CapacitacionesPage'
import { MatrizPuestosPage } from './features/admin/capacitaciones/MatrizPuestosPage'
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
import { CertificadoConfigPage } from './features/admin/certificado/CertificadoConfigPage'
import { UsuariosPage } from './features/admin/usuarios/UsuariosPage'
import { VerificacionesPage } from './features/verificaciones/VerificacionesPage'
import { EmpresasPage } from './features/superadmin/empresas/EmpresasPage'
import { useVigilanteSesion } from './shared/hooks/useVigilanteSesion'
import { esRol, INICIO } from './shared/lib/espacios'
import { RUTA_CAMBIAR_PASSWORD, RUTA_PERFIL } from './shared/lib/sesion'
import { useRutaActual } from './shared/lib/navegacion'
import { GestionCursoPage } from './features/admin/capacitaciones/ResultadosCurso'
import { PesosNotaPage } from './features/admin/capacitaciones/PesosNotaPage'
import { FirmasPage } from './features/firmas/FirmasPage'
import { CargaPagina } from './shared/components/ui/Carga'
import { CargaCertificado } from './features/certificados/CargaCertificado'
import { ReporteVerificacionPage } from './features/espacios/ReporteVerificacionPage'

const JuegoAutorPage = lazy(() => import('./features/player/juegos/JuegoAutorPage'))
const VisorDiapositivasPage = lazy(() => import('./features/diapositivas/VisorDiapositivasPage'))
const VideoConsultaPage = lazy(() => import('./features/trabajador/video/VideoConsultaPage'))
const CertificadoPage = lazy(() => import('./features/certificados/CertificadoPage'))
const PracticaInteraccionPage = import.meta.env.DEV
  ? lazy(() => import('./features/player/juegos/PracticaInteraccionPage'))
  : null
const PracticaMotorPage = import.meta.env.DEV
  ? lazy(() => import('./features/player/juegos/PracticaMotorPage'))
  : null

function Redirigir({ destino }: { destino: string }) {
  useEffect(() => window.location.replace(destino), [destino])
  return <CargaPagina mensaje="Abriendo tu espacio…" />
}

function RutaPrivada({ ruta }: { ruta: string }) {
  const { estado, usuario } = useVigilanteSesion()
  if (estado === 'verificando') return <CargaPagina mensaje="Verificando tu sesión…" />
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

  const consulta = ruta.match(
    /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/diapositivas$/i,
  )
  if (consulta && new URLSearchParams(window.location.search).get('consulta') === '1')
    return (
      <Suspense fallback={<CargaPagina mensaje="Cargando diapositivas…" />}>
        <VisorDiapositivasPage cursoId={consulta[1]} capsulaId={consulta[2]} />
      </Suspense>
    )

  // HU-46 (DEF-161): repaso del video en un curso aprobado o de solo consulta.
  const videoConsulta = ruta.match(
    /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/video$/i,
  )
  if (videoConsulta && new URLSearchParams(window.location.search).get('consulta') === '1')
    return (
      <Suspense fallback={<CargaPagina mensaje="Cargando video…" />}>
        <VideoConsultaPage cursoId={videoConsulta[1]} capsulaId={videoConsulta[2]} />
      </Suspense>
    )

  const cursoTrabajador = ruta.match(
    /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})(?:\/capsulas\/([0-9a-f-]{36})\/(?:juego|pantalla|diapositivas))?$/i,
  )
  if (cursoTrabajador)
    return (
      <CursoModulosPage
        key={ruta}
        cursoId={cursoTrabajador[1]}
        capsulaInicial={cursoTrabajador[2]}
      />
    )
  const autorJuego = ruta.match(
    /^\/(?:admin|supervisor|superadmin)\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/juego$/i,
  )
  if (autorJuego)
    return (
      <Suspense fallback={<CargaPagina mensaje="Cargando revisión…" />}>
        <JuegoAutorPage
          key={autorJuego[2]}
          cursoId={autorJuego[1]}
          capsulaId={autorJuego[2]}
          puedePublicar={usuario.role === 'ADMINISTRADOR_EMPRESA' || usuario.role === 'SUPERADMIN'}
          plataforma={usuario.role === 'SUPERADMIN'}
        />
      </Suspense>
    )

  const vistaPrevia = ruta.match(
    /^\/(?:admin|supervisor)\/capacitaciones\/([0-9a-f-]{36})(?:\/vista-previa|\/capsulas\/([0-9a-f-]{36})\/(?:pantalla|diapositivas|juego\/vista-previa))$/i,
  )
  if (vistaPrevia)
    return (
      <RecorridoPage
        key={ruta}
        cursoId={vistaPrevia[1]}
        vistaPreviaInicial={{ capsulaId: vistaPrevia[2] }}
      />
    )
  const curso = ruta.match(
    /^\/(admin|supervisor)\/capacitaciones\/([0-9a-f-]{36})\/(materiales|capsulas|imagenes|recorrido|preguntas|nota|revision|resultados)$/i,
  )
  if (curso) {
    const [, espacio, id, seccion] = curso
    if (seccion === 'materiales') return <MaterialesPage key={id} cursoId={id} />
    if (seccion === 'capsulas') return <CapsulasPage key={id} cursoId={id} />
    if (seccion === 'imagenes')
      return (
        <ImagenesJuegosPage
          key={id}
          cursoId={id}
          rol={espacio === 'admin' ? 'ADMINISTRADOR_EMPRESA' : 'SUPERVISOR'}
        />
      )
    if (seccion === 'preguntas') return <PreguntasPage key={id} cursoId={id} />
    if (seccion === 'nota') return <PesosNotaPage key={id} cursoId={id} />
    if (seccion === 'revision' || seccion === 'resultados') {
      const rol = espacio === 'admin' ? 'ADMINISTRADOR_EMPRESA' : 'SUPERVISOR'
      if (seccion === 'resultados' && rol !== 'ADMINISTRADOR_EMPRESA')
        return <Redirigir destino={`/${espacio}/capacitaciones/${id}/recorrido`} />
      return <GestionCursoPage key={id} cursoId={id} rol={rol} seccion={seccion} />
    }
    return <RecorridoPage key={id} cursoId={id} />
  }

  switch (ruta) {
    case '/admin':
      return <AdminDashboard />
    case '/admin/capacitaciones':
      return <CapacitacionesPage />
    case '/admin/capacitaciones/matriz-puestos':
      return <MatrizPuestosPage />
    case '/admin/firmas':
      return <FirmasPage key="admin" rol="ADMINISTRADOR_EMPRESA" />
    case '/admin/contenido-ia':
      return <CapacitacionesPage asistida />
    case '/admin/evaluacion':
      return <EvaluacionPage />
    case '/admin/reportes':
      return <ReportesPage rol="ADMINISTRADOR_EMPRESA" />
    case '/admin/usuarios':
      return <UsuariosPage />
    case '/admin/verificaciones-identidad':
      return <VerificacionesPage rol="ADMINISTRADOR_EMPRESA" />
    case '/supervisor/verificaciones-identidad':
      return <VerificacionesPage rol="SUPERVISOR" />
    case '/admin/sedes':
      return <SedesPage />
    case '/admin/areas-puestos':
      return <AreasPuestosPage />
    case '/admin/archivos':
      return <UploadsPage />
    case '/admin/certificado':
      return <CertificadoConfigPage />
    case '/supervisor':
      return <EquipoPage inicio />
    case '/supervisor/equipo':
      return <EquipoPage />
    case '/supervisor/capacitaciones':
      return <CapacitacionesPage />
    case '/supervisor/reportes':
      return <ReportesPage rol="SUPERVISOR" />
    case '/supervisor/archivos':
      return <ArchivosEquipoPage />
    case '/superadmin':
      return <SuperadminInicio />
    case '/superadmin/empresas':
      return <EmpresasPage />
    case '/superadmin/firmas':
      return <FirmasPage key="superadmin" rol="SUPERADMIN" />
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
  const ruta = useRutaActual()
  if (ruta === '/reportes/verificacion') return <ReporteVerificacionPage />
  const certificado = ruta.match(/^\/certificados(?:\/([^/]+)(\/documento)?)?$/)
  if (certificado) {
    const codigo =
      certificado[1] ?? new URLSearchParams(window.location.search).get('codigo')?.trim() ?? ''
    const documento = !!certificado[2]
    return (
      <Suspense fallback={<CargaCertificado documento={documento} />}>
        <CertificadoPage key={`${ruta}:${codigo}`} codigo={codigo} documento={documento} />
      </Suspense>
    )
  }
  if (PracticaMotorPage && ruta === '/dev/ht-17')
    return (
      <Suspense fallback={<CargaPagina mensaje="Cargando la práctica…" />}>
        <PracticaMotorPage />
      </Suspense>
    )
  if (PracticaInteraccionPage && ruta === '/dev/ht-18')
    return (
      <Suspense fallback={<CargaPagina mensaje="Cargando la práctica…" />}>
        <PracticaInteraccionPage />
      </Suspense>
    )
  return ruta === '/login' ? <LoginPage /> : <RutaPrivada ruta={ruta} />
}
