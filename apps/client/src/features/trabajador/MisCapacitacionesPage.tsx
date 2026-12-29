import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  AlertTriangle,
  Award,
  BookOpen,
  BookOpenCheck,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Eye,
  GraduationCap,
  Layers,
  PartyPopper,
  Play,
  RotateCcw,
  Target,
  UserRoundX,
} from 'lucide-react'
import type {
  EstadoMiCapacitacion,
  MiCapacitacionDto,
  MisCapacitacionesDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { TrabajadorLayout } from '../../shared/components/layout/TrabajadorLayout'
import { Button } from '../../shared/components/ui/Button'
import { Mosaico, Pastilla, StatCard } from '../../shared/components/ui/DataDisplay'
import { cn } from '../../shared/lib/cn'
import { obtenerUsuarioSesion, RUTA_PERFIL } from '../../shared/lib/sesion'
import {
  cargarMisCapacitaciones,
  duracion,
  fechaConAnio,
  fechaCortaEnLima,
  nota,
  rutaCursoTrabajador,
} from './misCapacitaciones'
import { PlazoCurso } from './PlazoCurso'

function AccionesCertificado({ codigo }: { codigo: string }) {
  const [descargando, setDescargando] = useState(false)
  const [error, setError] = useState('')

  async function descargar() {
    setDescargando(true)
    setError('')
    try {
      const { descargarDesdeLista } = await import('../certificados/descargarDesdeLista')
      await descargarDesdeLista(codigo)
    } catch (e) {
      setError(
        e instanceof Error && e.message !== 'Failed to fetch'
          ? e.message
          : 'No se pudo descargar el certificado. Inténtalo de nuevo.',
      )
    } finally {
      setDescargando(false)
    }
  }

  return (
    <div className="flex flex-col gap-2">
      <div className="flex flex-wrap items-center gap-2">
        <Button variante="secondary" className="h-11" asChild>
          <a href={`/certificados/${encodeURIComponent(codigo)}/documento`}>
            <Eye aria-hidden /> Ver certificado
          </a>
        </Button>
        <Button
          variante="secondary"
          className="h-11"
          cargando={descargando}
          disabled={descargando}
          onClick={descargar}
        >
          <Download aria-hidden />{' '}
          {descargando ? 'Preparando Certificado...' : 'Descargar Certificado'}
        </Button>
      </div>
      {error && (
        <p role="alert" className="text-[13px] text-ds-danger">
          {error}
        </p>
      )}
    </div>
  )
}

const GRUPOS: { estado: EstadoMiCapacitacion; titulo: string; vacio?: string }[] = [
  { estado: 'PENDIENTE', titulo: 'Pendientes' },
  { estado: 'EN_CURSO', titulo: 'En curso' },
  { estado: 'SIN_INTENTOS', titulo: 'Sin intentos disponibles' },
  { estado: 'APROBADA', titulo: 'Aprobadas' },
]

const abrirCurso = (c: MiCapacitacionDto) => window.location.assign(rutaCursoTrabajador(c.id))
const AbrirCapacitacion = createContext<(c: MiCapacitacionDto) => void>(abrirCurso)

/** HU-44: «Mis capacitaciones» del trabajador según su puesto. */
type Vista = 'inicio' | 'cursos' | 'progreso'

export function MisCapacitacionesPage({ vista = 'cursos' }: { vista?: Vista }) {
  const sesion = obtenerUsuarioSesion()
  const [data, setData] = useState<MisCapacitacionesDto | null>(null)
  const [error, setError] = useState('')
  const [verAprobadas, setVerAprobadas] = useState(vista === 'progreso')
  const [verConsulta, setVerConsulta] = useState(false)

  const cargar = useCallback(async () => {
    setError('')
    try {
      setData(await cargarMisCapacitaciones())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar tus capacitaciones.')
    }
  }, [])
  useEffect(() => {
    if (sesion?.role === 'TRABAJADOR') void cargar()
  }, [sesion?.role, cargar])

  if (sesion?.role !== 'TRABAJADOR') {
    return (
      <TrabajadorLayout>
        <p className="text-sm text-ds-text-secondary">
          Esta sección es para trabajadores.{' '}
          <a className="text-ds-accent underline" href="/login">
            Iniciar sesión
          </a>
        </p>
      </TrabajadorLayout>
    )
  }

  return (
    <TrabajadorLayout>
      {error ? (
        <div role="alert" className="rounded-ds-card bg-ds-surface p-6 text-center">
          <p className="text-sm text-ds-text">{error}</p>
          <Button variante="outline" className="mt-4" onClick={() => void cargar()}>
            <RotateCcw />
            Reintentar
          </Button>
        </div>
      ) : !data ? (
        <Esqueleto />
      ) : (
        <AbrirCapacitacion.Provider value={abrirCurso}>
          <Contenido
            data={data}
            vista={vista}
            verAprobadas={verAprobadas}
            onVerAprobadas={() => setVerAprobadas((v) => !v)}
            verConsulta={verConsulta}
            onVerConsulta={() => setVerConsulta((v) => !v)}
          />
        </AbrirCapacitacion.Provider>
      )}
    </TrabajadorLayout>
  )
}

function Contenido({
  data,
  vista,
  verAprobadas,
  onVerAprobadas,
  verConsulta,
  onVerConsulta,
}: {
  data: MisCapacitacionesDto
  vista: Vista
  verAprobadas: boolean
  onVerAprobadas: () => void
  verConsulta: boolean
  onVerConsulta: () => void
}) {
  const { resumen } = data
  // HU-16: en curso de un puesto anterior; se muestran aparte y no cuentan en el resumen.
  const consulta = data.capacitaciones.filter((c) => c.soloConsulta)
  const vencidas = data.capacitaciones.filter((c) => !c.soloConsulta && c.urgencia === 'VENCIDA')
  const continuar = data.capacitaciones.find((c) => c.id === data.continuarId)
  const porAprobar = resumen.total - resumen.aprobadas
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-[28px] font-bold leading-9 tracking-[-0.025em] text-ds-text">
          {vista === 'inicio'
            ? `Hola, ${data.trabajador.nombres}`
            : vista === 'progreso'
              ? 'Mi progreso y constancias'
              : 'Mis capacitaciones'}
        </h1>
        <p className="mt-1 text-[15px] text-ds-text-secondary">
          {vista === 'progreso'
            ? 'Consulta tu avance y los certificados de tus cursos aprobados.'
            : data.trabajador.puesto
              ? `Asignadas a tu puesto: ${data.trabajador.puesto}. Primero las que vencen antes.`
              : 'Tus capacitaciones'}
        </p>
      </header>

      {data.sinPuesto && (
        <Vacio
          icono={<UserRoundX />}
          titulo="Aún no tienes un puesto asignado"
          texto="Tus capacitaciones dependen de tu puesto. Consulta con tu supervisor."
        />
      )}
      {!resumen.total ? (
        !data.sinPuesto && (
          <Vacio
            icono={<BookOpenCheck />}
            titulo="No tienes capacitaciones asignadas"
            texto="Cuando tu empresa te asigne una, aparecerá aquí."
          />
        )
      ) : vista === 'inicio' ? (
        <Inicio data={data} continuar={continuar} porAprobar={porAprobar} />
      ) : vista === 'progreso' ? (
        <Progreso data={data} />
      ) : (
        <>
          {!porAprobar && !data.sinPuesto && (
            <Vacio
              icono={<PartyPopper />}
              titulo="¡Estás al día!"
              texto="Aprobaste todas las capacitaciones de tu puesto."
            />
          )}
          {vencidas.length > 0 && (
            <Grupo
              id="grupo-vencidas"
              titulo="Vencidas"
              descripcion="Capacitaciones cuya fecha límite ya pasó, incluso si todavía no las comenzaste."
              items={vencidas}
              abierto
            />
          )}
          {GRUPOS.map((g) => {
            const items = data.capacitaciones.filter(
              (c) => c.estado === g.estado && !c.soloConsulta && c.urgencia !== 'VENCIDA',
            )
            if (!items.length) return null
            const plegable = g.estado === 'APROBADA'
            return (
              <Grupo
                key={g.estado}
                id={`grupo-${g.estado}`}
                titulo={g.titulo}
                items={items}
                plegable={plegable}
                abierto={!plegable || verAprobadas}
                onAlternar={onVerAprobadas}
              />
            )
          })}
        </>
      )}
      {vista === 'cursos' && consulta.length > 0 && (
        <Grupo
          id="grupo-consulta"
          titulo="De tu puesto anterior"
          descripcion="Cambiaste de puesto: estas capacitaciones ya no son obligatorias y quedan solo para consulta."
          items={consulta}
          plegable
          abierto={verConsulta}
          onAlternar={onVerConsulta}
        />
      )}
    </div>
  )
}

/** Inicio (prototipo): «Continuar», resumen en cuatro tarjetas y las fechas límite. */
function Inicio({
  data,
  continuar,
  porAprobar,
}: {
  data: MisCapacitacionesDto
  continuar: MiCapacitacionDto | undefined
  porAprobar: number
}) {
  const { resumen } = data
  const abrir = useContext(AbrirCapacitacion)
  const conFecha = data.capacitaciones
    .filter((c) => c.estado !== 'APROBADA' && !c.soloConsulta && c.fechaLimite)
    .sort((a, b) => (a.diasRestantes ?? 0) - (b.diasRestantes ?? 0))
  const vencidas = conFecha.filter((c) => c.urgencia === 'VENCIDA').length
  const retenidos = data.capacitaciones.filter(
    (c) => c.estado === 'APROBADA' && !c.soloConsulta && !c.certificadoCodigo,
  ).length
  return (
    <>
      {continuar && <Continuar c={continuar} />}
      {!porAprobar && !data.sinPuesto && (
        <Vacio
          icono={<PartyPopper />}
          titulo="¡Estás al día!"
          texto="Aprobaste todas las capacitaciones de tu puesto."
        />
      )}
      <section aria-label="Resumen" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard etiqueta="Pendientes" valor={resumen.pendientes} icono={<BookOpen />} />
        <StatCard etiqueta="En curso" valor={resumen.enCurso} icono={<Play />} />
        <StatCard
          etiqueta="Sin intentos"
          valor={resumen.sinIntentos}
          icono={<AlertTriangle />}
          nota={resumen.sinIntentos ? 'Habla con tu supervisor' : undefined}
        />
        <StatCard
          etiqueta="Aprobadas"
          valor={resumen.aprobadas}
          icono={<CheckCircle2 />}
          nota={retenidos > 0 ? `${retenidos} con certificado retenido` : 'con constancia'}
        />
      </section>
      {vencidas > 0 && (
        <p
          role="status"
          className="flex items-center gap-2 rounded-ds-card bg-ds-surface p-4 text-sm font-semibold text-ds-danger"
        >
          <AlertTriangle aria-hidden className="size-5 shrink-0" />
          {vencidas} {vencidas === 1 ? 'capacitación vencida' : 'capacitaciones vencidas'}
        </p>
      )}
      {conFecha.length > 0 && (
        <section aria-labelledby="fechas-limite" className="rounded-ds-card bg-ds-surface">
          <h2
            id="fechas-limite"
            className="px-6 pb-2 pt-6 text-[17px] font-semibold tracking-[-0.01em] text-ds-text"
          >
            Fechas límite
          </h2>
          <ul className="flex flex-col gap-1 px-3 pb-3">
            {conFecha.map((c) => {
              if (!c.fechaLimite) return null
              return (
                <li key={c.id}>
                  <button
                    type="button"
                    onClick={() => abrir(c)}
                    className="flex w-full flex-wrap items-center gap-x-3.5 gap-y-2 rounded-ds-control px-3 py-2.5 text-left hover:bg-ds-secondary"
                  >
                    <Mosaico>
                      <BookOpen />
                    </Mosaico>
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-semibold text-ds-text">
                        {c.titulo}
                      </span>
                      <span className="block text-[12px] text-ds-text-secondary">
                        {c.avance.total} {c.avance.total === 1 ? 'módulo' : 'módulos'} ·{' '}
                        {duracion(c.duracionMinutos)}
                      </span>
                    </span>
                    <span className="ml-12 w-full text-[13px] sm:ml-0 sm:w-auto">
                      <PlazoCurso fecha={c.fechaLimite} />
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
      )}
      <Button asChild className="self-start">
        <a href="/trabajador/capacitaciones">Ver mis capacitaciones</a>
      </Button>
    </>
  )
}

/** Mi progreso (prototipo): resumen, constancias e intentos de evaluación. */
function Progreso({ data }: { data: MisCapacitacionesDto }) {
  const { resumen } = data
  const aprobadas = data.capacitaciones.filter((c) => c.estado === 'APROBADA')
  const vencidas = data.capacitaciones.filter((c) => c.urgencia === 'VENCIDA' && !c.soloConsulta)
  const constancias = data.capacitaciones
    .filter((c) => c.estado === 'APROBADA' || c.certificadoCodigo || c.certificadoRetenido)
    .map((c) => ({
      ...c,
      notaConstancia: c.constancia?.nota ?? c.nota.mejor,
      fechaConstancia: c.constancia?.aprobadoEn ?? c.aprobadoEn,
    }))
  const rendidas = data.capacitaciones.filter((c) => c.nota.intentosUsados > 0)
  const notas = aprobadas.map((c) => c.nota.mejor).filter((n): n is number => n !== null)
  const promedio = notas.length ? notas.reduce((a, b) => a + b, 0) / notas.length : null
  return (
    <>
      <section aria-label="Resumen" className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard destacada etiqueta="Aprobadas" valor={resumen.aprobadas} icono={<Award />} />
        <StatCard
          etiqueta="Nota promedio"
          valor={promedio === null ? null : nota(Math.round(promedio * 10) / 10)}
          icono={<GraduationCap />}
          nota={promedio === null ? 'Aún sin notas' : 'sobre 20'}
        />
        <StatCard etiqueta="En curso" valor={resumen.enCurso} icono={<Play />} />
        <StatCard etiqueta="Sin intentos" valor={resumen.sinIntentos} icono={<AlertTriangle />} />
      </section>
      {vencidas.length > 0 && (
        <Grupo id="progreso-vencidas" titulo="Vencidas" items={vencidas} abierto />
      )}
      <section aria-labelledby="constancias" className="rounded-ds-card bg-ds-surface">
        <h2
          id="constancias"
          className="px-6 pb-3 pt-6 text-[17px] font-semibold tracking-[-0.01em] text-ds-text"
        >
          Constancias
        </h2>
        {constancias.length ? (
          <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto">
            <table className="apollo-table w-full table-fixed border-collapse text-left text-[14px] sm:table-auto">
              <thead>
                <tr>
                  <th scope="col" className="h-12 px-2 text-[13px] sm:px-4">
                    Capacitación
                  </th>
                  <th scope="col" className="hidden h-12 px-4 text-right text-[13px] sm:table-cell">
                    Nota
                  </th>
                  <th scope="col" className="hidden h-12 px-4 text-[13px] sm:table-cell">
                    Aprobada
                  </th>
                  <th scope="col" className="h-12 w-[42%] px-2 text-[13px] sm:w-auto sm:px-4">
                    <span className="sr-only">Constancia</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {constancias.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="px-2 py-3 font-normal sm:px-4">
                      <span className="flex items-center gap-3.5">
                        <span className="hidden sm:block">
                          <Mosaico>
                            <Award />
                          </Mosaico>
                        </span>
                        <span className="min-w-0">
                          <span className="block font-semibold [overflow-wrap:anywhere]">
                            {c.titulo}
                          </span>
                          <span className="block text-xs text-ds-text-secondary sm:hidden">
                            {c.notaConstancia !== null && <>Nota {nota(c.notaConstancia)} / 20</>}
                            {c.notaConstancia !== null && c.fechaConstancia && ' · '}
                            {c.fechaConstancia && fechaCortaEnLima(c.fechaConstancia)}
                          </span>
                          {c.historial && (
                            <span className="block text-[12px] text-ds-text-secondary">
                              De un puesto anterior
                            </span>
                          )}
                          {(c.recertificacion || c.venceEn) && (
                            <span className="block text-[12px] text-ds-text-secondary">
                              {c.recertificacion
                                ? `Venció el ${fechaConAnio(c.recertificacion.vencioEn)}`
                                : `Vence el ${fechaConAnio(c.venceEn!)}`}
                            </span>
                          )}
                        </span>
                      </span>
                    </th>
                    <td className="hidden px-4 py-3 text-right font-bold tabular-nums sm:table-cell">
                      {c.notaConstancia === null ? '—' : nota(c.notaConstancia)}
                    </td>
                    <td className="hidden whitespace-nowrap px-4 py-3 text-ds-text-secondary sm:table-cell">
                      {c.fechaConstancia ? fechaCortaEnLima(c.fechaConstancia) : '—'}
                    </td>
                    <td className="px-2 py-3 text-right sm:px-4">
                      {c.certificadoCodigo ? (
                        <AccionesCertificado codigo={c.certificadoCodigo} />
                      ) : (
                        <a
                          href={`${RUTA_PERFIL}#seguridad`}
                          className="inline-flex rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
                        >
                          <Pastilla
                            tono="aviso"
                            icono={<Clock aria-hidden className="hidden sm:block" />}
                            className="h-auto min-h-7 whitespace-normal px-2 py-1 text-center sm:px-3"
                          >
                            Certificado retenido
                          </Pastilla>
                        </a>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="px-6 pb-6 text-[14px] text-ds-text-secondary">
            Cuando apruebes una capacitación, su constancia aparecerá aquí.
          </p>
        )}
      </section>
      {rendidas.length > 0 && (
        <section aria-labelledby="intentos" className="rounded-ds-card bg-ds-surface">
          <h2
            id="intentos"
            className="px-6 pb-3 pt-6 text-[17px] font-semibold tracking-[-0.01em] text-ds-text"
          >
            Intentos de evaluación
          </h2>
          <div className="apollo-table-viewport mx-3 mb-3 overflow-x-auto">
            <table className="apollo-table w-full min-w-[560px] border-collapse text-left text-[14px]">
              <thead>
                <tr>
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    Capacitación
                  </th>
                  <th scope="col" className="h-12 px-4 text-right text-[13px]">
                    Intentos
                  </th>
                  <th scope="col" className="h-12 px-4 text-right text-[13px]">
                    Mejor nota
                  </th>
                  <th scope="col" className="h-12 px-4 text-right text-[13px]">
                    Mínima
                  </th>
                  <th scope="col" className="h-12 px-4 text-[13px]">
                    Resultado
                  </th>
                </tr>
              </thead>
              <tbody>
                {rendidas.map((c) => (
                  <tr key={c.id}>
                    <td className="px-4 py-3 font-semibold">{c.titulo}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {c.nota.intentosUsados} de {c.nota.intentosMaximos}
                    </td>
                    <td className="px-4 py-3 text-right font-bold tabular-nums">
                      {c.nota.mejor === null ? '—' : nota(c.nota.mejor)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{nota(c.nota.minima)}</td>
                    <td className="px-4 py-3">
                      <EstadoPastilla estado={c.estado} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  )
}

const ESTADO_PASTILLA: Record<
  EstadoMiCapacitacion,
  { etiqueta: string; tono: 'neutro' | 'primario' | 'peligro' | 'exito' }
> = {
  PENDIENTE: { etiqueta: 'Pendiente', tono: 'neutro' },
  EN_CURSO: { etiqueta: 'En curso', tono: 'primario' },
  SIN_INTENTOS: { etiqueta: 'Sin intentos', tono: 'peligro' },
  APROBADA: { etiqueta: 'Aprobada', tono: 'exito' },
}

function EstadoPastilla({ estado }: { estado: EstadoMiCapacitacion }) {
  const e = ESTADO_PASTILLA[estado]
  return (
    <Pastilla
      tono={e.tono}
      icono={
        estado === 'APROBADA' ? (
          <CheckCircle2 aria-hidden />
        ) : estado === 'SIN_INTENTOS' ? (
          <AlertTriangle aria-hidden />
        ) : undefined
      }
    >
      {e.etiqueta}
    </Pastilla>
  )
}

function Grupo({
  id,
  titulo,
  descripcion,
  items,
  plegable = false,
  abierto,
  onAlternar,
}: {
  id: string
  titulo: string
  descripcion?: string
  items: MiCapacitacionDto[]
  plegable?: boolean
  abierto: boolean
  onAlternar?: () => void
}) {
  return (
    <section aria-labelledby={id}>
      <div className="mb-3.5 flex flex-wrap items-center gap-2.5">
        <h2 id={id} className="text-[18px] font-bold tracking-[-0.015em] text-ds-text">
          {titulo}
        </h2>
        <Pastilla>{items.length}</Pastilla>
        {plegable && (
          <button
            type="button"
            onClick={onAlternar}
            aria-expanded={abierto}
            aria-controls={`${id}-lista`}
            className="ml-auto flex h-10 items-center gap-1 rounded-full bg-ds-surface px-4 text-[13px] font-semibold text-ds-text hover:bg-ds-secondary"
          >
            {abierto ? 'Ocultar' : 'Ver'}
            <ChevronDown
              className={cn('size-4 transition-transform', abierto && 'rotate-180')}
              aria-hidden
            />
          </button>
        )}
      </div>
      {descripcion && abierto && (
        <p className="-mt-1 mb-3 text-[13px] text-ds-text-secondary">{descripcion}</p>
      )}
      {abierto && (
        <ul id={`${id}-lista`} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((c) => (
            <li key={c.id} className="flex">
              <Tarjeta c={c} />
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Continuar({ c }: { c: MiCapacitacionDto }) {
  const abrir = useContext(AbrirCapacitacion)
  return (
    <section
      aria-labelledby="continuar"
      className="apollo-destacada grid items-center gap-5 rounded-[28px] p-6 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:p-7"
    >
      <span
        aria-hidden
        className="hidden size-16 place-items-center rounded-[18px] bg-white/10 sm:grid"
      >
        <Play className="size-6" />
      </span>
      <div className="min-w-0">
        <p
          id="continuar"
          className="text-[12px] font-semibold uppercase tracking-[.04em] text-strong-muted"
        >
          Continuar donde lo dejaste
        </p>
        <p className="mt-1.5 break-words text-[22px] font-semibold leading-[30px] tracking-[-0.015em]">
          {c.titulo}
        </p>
        <p className="mt-0.5 text-[14px] text-strong-muted">
          Módulo {Math.min(c.avance.completadas + 1, c.avance.total)} de {c.avance.total}
        </p>
        <div className="mt-3.5 flex max-w-[440px] items-center gap-3">
          <div
            className="h-2 flex-1 overflow-hidden rounded-full bg-white/15"
            role="progressbar"
            aria-valuenow={c.avance.porcentaje}
            aria-valuemin={0}
            aria-valuemax={100}
            aria-label="Avance"
          >
            <div
              className="h-full rounded-full bg-highlight"
              style={{ width: `${c.avance.porcentaje}%` }}
            />
          </div>
          <span className="text-sm font-semibold tabular-nums">{c.avance.porcentaje}%</span>
        </div>
      </div>
      <button
        type="button"
        onClick={() => abrir(c)}
        className="flex h-[52px] w-full items-center justify-center gap-2 rounded-full bg-white px-7 text-[15px] font-semibold text-strong transition-colors hover:bg-ds-accent-subtle sm:w-auto"
      >
        <Play className="size-[18px]" aria-hidden />
        {c.nota.mejor !== null ? 'Reintentar la evaluación' : 'Continuar'}
      </button>
    </section>
  )
}

function Tarjeta({ c }: { c: MiCapacitacionDto }) {
  const abrir = useContext(AbrirCapacitacion)
  const aprobada = c.estado === 'APROBADA'
  const sinIntentos = c.estado === 'SIN_INTENTOS'
  const fechaLimite = !aprobada && !c.soloConsulta ? c.fechaLimite : null
  // HU-16: las de un puesto anterior no se pueden terminar.
  const accion = c.soloConsulta
    ? null
    : c.estado === 'PENDIENTE'
      ? 'Empezar'
      : c.estado === 'EN_CURSO'
        ? c.nota.mejor !== null
          ? 'Reintentar'
          : 'Continuar'
        : null
  const total = Math.max(c.avance.total, 1)
  return (
    <article
      className={cn(
        'flex w-full flex-col gap-3.5 rounded-ds-card bg-ds-surface p-6',
        c.soloConsulta && 'opacity-90',
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <Mosaico>
          <BookOpen />
        </Mosaico>
        {c.soloConsulta ? (
          <Pastilla icono={<Eye aria-hidden />}>Solo consulta</Pastilla>
        ) : (
          <EstadoPastilla estado={c.estado} />
        )}
      </div>
      <h3 className="break-words text-[17px] font-bold leading-6 tracking-[-0.01em] text-ds-text">
        {c.titulo}
      </h3>
      {c.recertificacion && (
        <p className="flex items-start gap-1.5 text-sm font-medium text-ds-warning">
          <RotateCcw className="mt-0.5 size-4 shrink-0" aria-hidden />
          <span>
            Recertificación: tu aprobación anterior venció el{' '}
            {fechaConAnio(c.recertificacion.vencioEn)}
          </span>
        </p>
      )}
      {c.examenVencido && (
        <p className="flex items-center gap-1.5 text-sm font-medium text-ds-danger">
          <Clock className="size-4" aria-hidden /> Tiempo de examen agotado
        </p>
      )}
      <p className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[13px] text-ds-text-secondary">
        <span className="flex items-center gap-1.5">
          <Layers className="size-4" aria-hidden />
          {c.avance.total} {c.avance.total === 1 ? 'módulo' : 'módulos'}
        </span>
        <span className="flex items-center gap-1.5">
          <Clock className="size-4" aria-hidden />
          {duracion(c.duracionMinutos)}
        </span>
        <span className="flex items-center gap-1.5">
          <Target className="size-4" aria-hidden />
          Intentos {c.nota.intentosUsados} de {c.nota.intentosMaximos}
        </span>
        {c.historial && <span>De un puesto anterior</span>}
      </p>
      {/* Avance por módulo (cápsula = módulo): hechos, actual y pendientes. */}
      <div
        className="flex gap-1"
        role="progressbar"
        aria-valuenow={c.avance.porcentaje}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Avance de ${c.titulo}: ${c.avance.completadas} de ${c.avance.total} módulos`}
      >
        {Array.from({ length: total }, (_, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 flex-1 rounded-full',
              i < c.avance.completadas
                ? aprobada
                  ? 'bg-ds-active'
                  : 'bg-primary'
                : i === c.avance.completadas && c.estado === 'EN_CURSO'
                  ? 'bg-highlight'
                  : 'bg-ds-secondary-hover',
            )}
          />
        ))}
      </div>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 text-[13px]">
        {sinIntentos ? (
          <span className="font-semibold text-ds-danger">
            {c.nota.mejor !== null && <>Mejor nota {nota(c.nota.mejor)} · </>}usaste los{' '}
            {c.nota.intentosMaximos} intentos
          </span>
        ) : aprobada ? (
          <span className="text-ds-text-secondary">
            Nota {c.nota.mejor === null ? '—' : nota(c.nota.mejor)}
            {c.aprobadoEn && <> · aprobada el {fechaCortaEnLima(c.aprobadoEn)}</>}
            {c.venceEn && <> · vence el {fechaConAnio(c.venceEn)}</>}
          </span>
        ) : fechaLimite ? (
          <PlazoCurso fecha={fechaLimite} />
        ) : (
          <span className="text-ds-text-secondary">
            {c.nota.mejor === null
              ? 'Sin nota aún'
              : `Nota ${nota(c.nota.mejor)} · mínima ${nota(c.nota.minima)}`}
            {c.completadoEn && ' · Completada'}
          </span>
        )}
        <span className="font-bold tabular-nums text-ds-text">{c.avance.porcentaje}%</span>
      </div>
      {!aprobada && c.nota.intentosUsados > 0 && !sinIntentos && (
        <p className="-mt-1.5 text-[12px] text-ds-text-secondary">
          {c.nota.intentosRestantes === 1
            ? 'Te queda 1 intento'
            : `Te quedan ${c.nota.intentosRestantes} intentos`}
        </p>
      )}
      {sinIntentos && !c.soloConsulta && (
        <p className="rounded-ds-control bg-ds-secondary px-3 py-2 text-[12px] text-ds-text-secondary">
          Consulta con tu supervisor para habilitar un nuevo intento.
        </p>
      )}
      {aprobada && !c.certificadoCodigo && (
        <p className="rounded-ds-control bg-ds-secondary px-3 py-2 text-[12px] text-ds-text-secondary">
          Certificado retenido hasta que se verifique tu identidad en{' '}
          <a href={`${RUTA_PERFIL}#seguridad`} className="font-semibold text-ds-accent underline">
            Mi perfil
          </a>
          .
        </p>
      )}
      {sinIntentos && fechaLimite && (
        <div className="text-[13px]">
          <PlazoCurso fecha={fechaLimite} />
        </div>
      )}
      {(c.certificadoCodigo || accion) && (
        <div className="flex flex-wrap gap-2">
          {c.certificadoCodigo && <AccionesCertificado codigo={c.certificadoCodigo} />}
          {accion && (
            <Button
              variante={c.estado === 'PENDIENTE' && !c.urgencia ? 'secondary' : 'primary'}
              className="h-11"
              onClick={() => abrir(c)}
            >
              {accion}
            </Button>
          )}
        </div>
      )}
    </article>
  )
}

function Vacio({
  icono,
  titulo,
  texto,
}: {
  icono: React.ReactNode
  titulo: string
  texto: string
}) {
  return (
    <div className="flex flex-col items-center rounded-ds-card bg-ds-surface px-6 py-10 text-center">
      <span
        className="flex size-14 items-center justify-center rounded-[18px] bg-ds-accent-subtle text-ds-accent [&_svg]:size-6"
        aria-hidden
      >
        {icono}
      </span>
      <p className="mt-3 text-[17px] font-semibold text-ds-text">{titulo}</p>
      <p className="mt-1 max-w-[22rem] text-sm text-ds-text-secondary">{texto}</p>
    </div>
  )
}

function Esqueleto() {
  return (
    <div
      role="status"
      aria-label="Cargando tus capacitaciones"
      className="flex animate-pulse flex-col gap-4"
    >
      <div className="h-8 w-48 rounded bg-ds-secondary" />
      <div className="h-24 rounded-ds-card bg-ds-secondary" />
      {[0, 1, 2].map((i) => (
        <div key={i} className="h-28 rounded-ds-card bg-ds-secondary" />
      ))}
    </div>
  )
}
