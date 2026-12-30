import { lazy, Suspense, useEffect } from 'react'
import { LoginPage } from './features/auth/pages/LoginPage'
import { useVigilanteSesion } from './shared/hooks/useVigilanteSesion'
import { esRol, INICIO } from './shared/lib/espacios'
import { obtenerUsuarioSesion, RUTA_CAMBIAR_PASSWORD, RUTA_PERFIL } from './shared/lib/sesion'
import { useRutaActual } from './shared/lib/navegacion'
import { CargaPagina } from './shared/components/ui/Carga'
import {
  precargarCursoDelTrabajador,
  precargarPrimeraDiapositiva,
} from './features/diapositivas/precargaVisor'
import { paginaCurso } from './features/trabajador/cursoDirecto'
import { CargaCertificado } from './features/certificados/CargaCertificado'
import { ReporteVerificacionPage } from './features/espacios/ReporteVerificacionPage'

/*
 * DEF-183 (CA1): cada pantalla se descarga cuando hace falta. Antes todas se
 * importaban de golpe y el paquete inicial pasaba de 780 KB, así que abrir el
 * visor por enlace directo con 4G descargaba también el panel de administración
 * entero antes de pintar la primera diapositiva.
 */
const MaterialesPage = lazy(() =>
  import('./features/admin/capacitaciones/MaterialesPage').then((m) => ({
    default: m.MaterialesPage,
  })),
)
const CapsulasPage = lazy(() =>
  import('./features/admin/capacitaciones/CapsulasPage').then((m) => ({ default: m.CapsulasPage })),
)
const ImagenesJuegosPage = lazy(() =>
  import('./features/admin/capacitaciones/ImagenesJuegosPage').then((m) => ({
    default: m.ImagenesJuegosPage,
  })),
)
const RecorridoPage = lazy(() =>
  import('./features/admin/capacitaciones/RecorridoPage').then((m) => ({
    default: m.RecorridoPage,
  })),
)
const PreguntasPage = lazy(() =>
  import('./features/preguntas/PreguntasPage').then((m) => ({ default: m.PreguntasPage })),
)
const MisCapacitacionesPage = lazy(() =>
  import('./features/trabajador/MisCapacitacionesPage').then((m) => ({
    default: m.MisCapacitacionesPage,
  })),
)
const CapacitacionesPage = lazy(() =>
  import('./features/admin/capacitaciones/CapacitacionesPage').then((m) => ({
    default: m.CapacitacionesPage,
  })),
)
const MatrizPuestosPage = lazy(() =>
  import('./features/admin/capacitaciones/MatrizPuestosPage').then((m) => ({
    default: m.MatrizPuestosPage,
  })),
)
const AdminDashboard = lazy(() =>
  import('./features/admin/pages/AdminDashboard').then((m) => ({ default: m.AdminDashboard })),
)
const CambiarPasswordPage = lazy(() =>
  import('./features/auth/pages/CambiarPasswordPage').then((m) => ({
    default: m.CambiarPasswordPage,
  })),
)
const ArchivosEquipoPage = lazy(() =>
  import('./features/espacios/EspaciosPage').then((m) => ({ default: m.ArchivosEquipoPage })),
)
const EquipoPage = lazy(() =>
  import('./features/espacios/EspaciosPage').then((m) => ({ default: m.EquipoPage })),
)
const ReportesPage = lazy(() =>
  import('./features/espacios/EspaciosPage').then((m) => ({ default: m.ReportesPage })),
)
const SuperadminInicio = lazy(() =>
  import('./features/espacios/EspaciosPage').then((m) => ({ default: m.SuperadminInicio })),
)
const EvaluacionPage = lazy(() =>
  import('./features/espacios/EvaluacionPage').then((m) => ({ default: m.EvaluacionPage })),
)
const PerfilPage = lazy(() =>
  import('./features/perfil/PerfilPage').then((m) => ({ default: m.PerfilPage })),
)
const UploadsPage = lazy(() =>
  import('./features/uploads/UploadsPage').then((m) => ({ default: m.UploadsPage })),
)
const AreasPuestosPage = lazy(() =>
  import('./features/admin/organizacion/AreasPuestosPage').then((m) => ({
    default: m.AreasPuestosPage,
  })),
)
const SedesPage = lazy(() =>
  import('./features/admin/sedes/SedesPage').then((m) => ({ default: m.SedesPage })),
)
const CertificadoConfigPage = lazy(() =>
  import('./features/admin/certificado/CertificadoConfigPage').then((m) => ({
    default: m.CertificadoConfigPage,
  })),
)
const UsuariosPage = lazy(() =>
  import('./features/admin/usuarios/UsuariosPage').then((m) => ({ default: m.UsuariosPage })),
)
const VerificacionesPage = lazy(() =>
  import('./features/verificaciones/VerificacionesPage').then((m) => ({
    default: m.VerificacionesPage,
  })),
)
const EmpresasPage = lazy(() =>
  import('./features/superadmin/empresas/EmpresasPage').then((m) => ({ default: m.EmpresasPage })),
)
const ConsumoPage = lazy(() =>
  import('./features/superadmin/consumo/ConsumoPage').then((m) => ({ default: m.ConsumoPage })),
)
const GestionCursoPage = lazy(() =>
  import('./features/admin/capacitaciones/ResultadosCurso').then((m) => ({
    default: m.GestionCursoPage,
  })),
)
const PesosNotaPage = lazy(() =>
  import('./features/admin/capacitaciones/PesosNotaPage').then((m) => ({
    default: m.PesosNotaPage,
  })),
)
const ConsumoIaPage = lazy(() =>
  import('./features/admin/capacitaciones/ConsumoIaPage').then((m) => ({
    default: m.ConsumoIaPage,
  })),
)
const FirmasPage = lazy(() =>
  import('./features/firmas/FirmasPage').then((m) => ({ default: m.FirmasPage })),
)
const BitacoraPage = lazy(() =>
  import('./features/bitacora/BitacoraPage').then((m) => ({ default: m.BitacoraPage })),
)

const JuegoAutorPage = lazy(() => import('./features/player/juegos/JuegoAutorPage'))
const VisorDiapositivasPage = lazy(() => import('./features/diapositivas/VisorDiapositivasPage'))
const VideoConsultaPage = lazy(() => import('./features/trabajador/video/VideoConsultaPage'))
const CertificadoPage = lazy(() => import('./features/certificados/CertificadoPage'))

/*
 * DEF-183: con un enlace directo al visor, su paquete y sus datos se pedían recién
 * después de comprobar la sesión, uno detrás de otro. Se lanzan ya, en paralelo:
 * con 4G lento eso adelanta casi un segundo la primera diapositiva.
 */
const enlaceDirectoVisor =
  typeof window === 'undefined'
    ? null
    : window.location.pathname.match(
        /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/diapositivas$/i,
      )
if (enlaceDirectoVisor) {
  void import('./features/diapositivas/VisorDiapositivasPage')
  precargarPrimeraDiapositiva(enlaceDirectoVisor[1], enlaceDirectoVisor[2])
  // Sin «?consulta=1» la cápsula se abre dentro de la ventana del curso: también su
  // pantalla (unos 60 KB con la ventana) y sus dos consultas se piden desde ya.
  if (new URLSearchParams(window.location.search).get('consulta') !== '1') {
    void import('./features/trabajador/CursoModulosPage')
    precargarCursoDelTrabajador(enlaceDirectoVisor[1])
  }
}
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
  // DEF-183: una sola espera para todas las pantallas que se descargan aparte.
  return (
    <Suspense fallback={<CargaPagina mensaje="Cargando…" />}>
      <Ruta ruta={ruta} />
    </Suspense>
  )
}

/** HU-20: enlace directo del trabajador al visor de una cápsula («?consulta=1»). */
const rutaConsultaDiapositivas = (ruta: string) =>
  new URLSearchParams(window.location.search).get('consulta') === '1'
    ? ruta.match(
        /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/diapositivas$/i,
      )
    : null

function Ruta({ ruta }: { ruta: string }) {
  const { estado, usuario } = useVigilanteSesion()
  /*
   * DEF-183 (CA1): con un enlace directo, el visor esperaba a que terminara
   * /api/auth/me para empezar a pedir sus datos y la primera imagen; con 4G eso
   * son medio segundo en fila. La sesión guardada basta para empezar a mostrarlo
   * y la comprobación sigue en curso: si falla o pide cambiar la contraseña, el
   * propio flujo de abajo sustituye el visor en cuanto responde. La API vuelve a
   * comprobar el permiso en cada petición, así que no se adelanta ningún dato.
   */
  const consulta = rutaConsultaDiapositivas(ruta)
  const guardada = obtenerUsuarioSesion()
  if (
    consulta &&
    estado === 'verificando' &&
    guardada?.role === 'TRABAJADOR' &&
    !guardada.debeCambiarPassword
  )
    return <VisorDiapositivasPage cursoId={consulta[1]} capsulaId={consulta[2]} />
  /*
   * DEF-183 (ronda 7): lo mismo sin «?consulta=1», que abre la cápsula dentro del curso.
   * Misma clave y mismo sitio que abajo: al confirmarse la sesión no se vuelve a montar.
   */
  const directo = ruta.match(
    /^\/trabajador\/capacitaciones\/([0-9a-f-]{36})\/capsulas\/([0-9a-f-]{36})\/diapositivas$/i,
  )
  if (
    directo &&
    estado === 'verificando' &&
    guardada?.role === 'TRABAJADOR' &&
    !guardada.debeCambiarPassword
  )
    return <paginaCurso.Pagina key={ruta} cursoId={directo[1]} capsulaInicial={directo[2]} />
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

  if (consulta) return <VisorDiapositivasPage cursoId={consulta[1]} capsulaId={consulta[2]} />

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
      <paginaCurso.Pagina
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
    /^\/(admin|supervisor)\/capacitaciones\/([0-9a-f-]{36})\/(materiales|capsulas|imagenes|recorrido|preguntas|nota|revision|resultados|consumo)$/i,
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
    if (seccion === 'consumo') return <ConsumoIaPage key={id} cursoId={id} />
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
    case '/admin/bitacora':
      return <BitacoraPage key="admin" rol="ADMINISTRADOR_EMPRESA" />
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
    case '/superadmin/consumo':
      return <ConsumoPage />
    case '/superadmin/firmas':
      return <FirmasPage key="superadmin" rol="SUPERADMIN" />
    case '/superadmin/bitacora':
      return <BitacoraPage key="superadmin" rol="SUPERADMIN" />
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
