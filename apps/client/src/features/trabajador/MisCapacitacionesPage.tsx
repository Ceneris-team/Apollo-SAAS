import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import {
  AlertTriangle,
  BookOpenCheck,
  CalendarClock,
  CalendarX2,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  PartyPopper,
  Play,
  RotateCcw,
  UserRoundX,
} from 'lucide-react'
import type {
  EstadoMiCapacitacion,
  MiCapacitacionDto,
  MisCapacitacionesDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { TrabajadorLayout } from '../../shared/components/layout/TrabajadorLayout'
import { CapsulasCapacitacionModal } from './CapsulasCapacitacionModal'
import { Button } from '../../shared/components/ui/Button'
import { cn } from '../../shared/lib/cn'
import { obtenerUsuarioSesion } from '../../shared/lib/sesion'
import {
  cargarMisCapacitaciones,
  duracion,
  fechaCorta,
  fechaCortaEnLima,
  nota,
  textoVencimiento,
} from './misCapacitaciones'

const GRUPOS: { estado: EstadoMiCapacitacion; titulo: string; vacio?: string }[] = [
  { estado: 'PENDIENTE', titulo: 'Pendientes' },
  { estado: 'EN_CURSO', titulo: 'En curso' },
  { estado: 'SIN_INTENTOS', titulo: 'Sin intentos disponibles' },
  { estado: 'APROBADA', titulo: 'Aprobadas' },
]

/** CA2: color y texto según la urgencia; siempre con ícono y texto, no solo color. */
const URGENCIA = {
  VENCIDA: {
    borde: 'border-l-ds-danger',
    chip: 'bg-ds-danger-bg text-ds-danger',
    icono: CalendarX2,
  },
  HOY: {
    borde: 'border-l-ds-danger',
    chip: 'bg-ds-danger-bg text-ds-danger',
    icono: AlertTriangle,
  },
  PRONTO: {
    borde: 'border-l-ds-warning',
    chip: 'bg-ds-warning-bg text-ds-warning',
    icono: CalendarClock,
  },
} as const

/**
 * DEF-16: mientras no exista la ejecución del curso (otra HU), el botón abre su
 * recorrido para ver las diapositivas.
 */
const AbrirCapacitacion = createContext<(c: MiCapacitacionDto) => void>(() => undefined)

/** HU-44: «Mis capacitaciones» del trabajador según su puesto. */
type Vista = 'inicio' | 'cursos' | 'progreso'

export function MisCapacitacionesPage({ vista = 'cursos' }: { vista?: Vista }) {
  const sesion = obtenerUsuarioSesion()
  const [data, setData] = useState<MisCapacitacionesDto | null>(null)
  const [error, setError] = useState('')
  const [verAprobadas, setVerAprobadas] = useState(vista === 'progreso')
  const [verConsulta, setVerConsulta] = useState(false)
  const [abierta, setAbierta] = useState<MiCapacitacionDto | null>(null)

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
        <div
          role="alert"
          className="rounded-ds-card border border-ds-border bg-ds-surface p-6 text-center"
        >
          <p className="text-sm text-ds-text">{error}</p>
          <Button variante="outline" className="mt-4" onClick={() => void cargar()}>
            <RotateCcw />
            Reintentar
          </Button>
        </div>
      ) : !data ? (
        <Esqueleto />
      ) : (
        <AbrirCapacitacion.Provider value={setAbierta}>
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
      <CapsulasCapacitacionModal capacitacion={abierta} onCerrar={() => setAbierta(null)} />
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
  const continuar = data.capacitaciones.find((c) => c.id === data.continuarId)
  const porAprobar = resumen.total - resumen.aprobadas
  const grupos = GRUPOS.filter(({ estado }) => vista !== 'progreso' || estado !== 'PENDIENTE')
  return (
    <div className="flex flex-col gap-6">
      <header>
        <h1 className="text-2xl font-semibold text-ds-text">
          {vista === 'inicio'
            ? `Hola, ${data.trabajador.nombres}`
            : vista === 'progreso'
              ? 'Mi progreso y constancias'
              : 'Mis capacitaciones'}
        </h1>
        <p className="mt-1 text-sm text-ds-text-secondary">
          {vista === 'progreso'
            ? 'Consulta tu avance y descarga constancias de muestra de tus cursos aprobados.'
            : data.trabajador.puesto
              ? `Capacitaciones para tu puesto: ${data.trabajador.puesto}`
              : 'Mis capacitaciones'}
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
      ) : (
        <>
          {/* Sin puesto solo quedan las aprobadas de antes (historial): no hace falta el resumen. */}
          {/* En PC, el resumen y «Continúa donde lo dejaste» van lado a lado. */}
          {!data.sinPuesto && (
            <div className={cn('grid gap-4', continuar && 'lg:grid-cols-2')}>
              <Resumen data={data} />
              {continuar && <Continuar c={continuar} />}
            </div>
          )}
          {!porAprobar && !data.sinPuesto && (
            <Vacio
              icono={<PartyPopper />}
              titulo="¡Estás al día!"
              texto="Aprobaste todas las capacitaciones de tu puesto."
            />
          )}
          {vista !== 'inicio' &&
            grupos.map((g) => {
              const items = data.capacitaciones.filter(
                (c) => c.estado === g.estado && !c.soloConsulta,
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
          {vista === 'inicio' && (
            <Button asChild className="self-start">
              <a href="/trabajador/capacitaciones">Ver mis capacitaciones</a>
            </Button>
          )}
          {vista === 'progreso' && resumen.total === resumen.pendientes && (
            <p className="text-sm text-ds-text-secondary">
              Tu progreso aparecerá cuando comiences una capacitación.
            </p>
          )}
        </>
      )}
      {vista !== 'inicio' && consulta.length > 0 && (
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

function Grupo({
  id,
  titulo,
  descripcion,
  items,
  plegable,
  abierto,
  onAlternar,
}: {
  id: string
  titulo: string
  descripcion?: string
  items: MiCapacitacionDto[]
  plegable: boolean
  abierto: boolean
  onAlternar: () => void
}) {
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className="mb-2.5">
        {plegable ? (
          <button
            type="button"
            onClick={onAlternar}
            aria-expanded={abierto}
            className="flex min-h-11 w-full items-center justify-between rounded-ds-control py-1 text-left text-[13px] font-semibold uppercase tracking-wider text-ds-text-secondary hover:text-ds-text"
          >
            <span>
              {titulo} ({items.length})
            </span>
            <span className="flex items-center gap-1 text-[12px] font-medium normal-case tracking-normal">
              {abierto ? 'Ocultar' : 'Ver'}
              <ChevronDown
                className={cn('size-4 transition-transform', abierto && 'rotate-180')}
                aria-hidden
              />
            </span>
          </button>
        ) : (
          <span className="text-[13px] font-semibold uppercase tracking-wider text-ds-text-secondary">
            {titulo} ({items.length})
          </span>
        )}
      </h2>
      {descripcion && abierto && (
        <p className="-mt-1 mb-2.5 text-[13px] text-ds-text-secondary">{descripcion}</p>
      )}
      {/* Una columna en el celular; dos en PC. */}
      {abierto && (
        <ul className="grid gap-2.5 lg:grid-cols-2 lg:gap-3">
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

function Resumen({ data }: { data: MisCapacitacionesDto }) {
  const { resumen } = data
  const pct = resumen.total ? resumen.aprobadas / resumen.total : 0
  const prox = resumen.proximoVencimiento
  const proxCap = prox ? data.capacitaciones.find((c) => c.id === prox.id) : undefined
  const r = 26,
    largo = 2 * Math.PI * r
  return (
    <section
      aria-label="Resumen"
      className="flex flex-col justify-center rounded-ds-card border border-ds-border bg-ds-surface p-4"
    >
      <div className="flex items-center gap-4">
        <svg viewBox="0 0 64 64" className="size-16 shrink-0 -rotate-90" aria-hidden>
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            strokeWidth="7"
            className="stroke-ds-secondary"
          />
          <circle
            cx="32"
            cy="32"
            r={r}
            fill="none"
            strokeWidth="7"
            strokeLinecap="round"
            className="stroke-ds-active transition-[stroke-dashoffset] duration-700"
            strokeDasharray={largo}
            strokeDashoffset={largo * (1 - pct)}
          />
        </svg>
        <div className="min-w-0">
          <p className="text-lg font-semibold text-ds-text">
            {resumen.aprobadas} de {resumen.total} aprobadas
          </p>
          <p className="mt-0.5 text-[13px] text-ds-text-secondary">
            {[
              resumen.pendientes &&
                `${resumen.pendientes} pendiente${resumen.pendientes > 1 ? 's' : ''}`,
              resumen.enCurso && `${resumen.enCurso} en curso`,
              resumen.sinIntentos && `${resumen.sinIntentos} sin intentos`,
            ]
              .filter(Boolean)
              .join(' · ') || 'Todo completado'}
          </p>
        </div>
      </div>
      {prox && proxCap?.urgencia && (
        <p
          className={cn(
            'mt-3 flex items-center gap-2 rounded-ds-control px-3 py-2 text-[13px] font-medium',
            URGENCIA[proxCap.urgencia].chip,
          )}
        >
          <AlertTriangle className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0">
            {textoVencimiento(proxCap)}: <span className="font-normal">{proxCap.titulo}</span>
          </span>
        </p>
      )}
    </section>
  )
}

function Continuar({ c }: { c: MiCapacitacionDto }) {
  const abrir = useContext(AbrirCapacitacion)
  return (
    <section
      aria-labelledby="continuar"
      className="rounded-ds-card bg-primary p-4 text-primary-foreground shadow-sm"
    >
      <p id="continuar" className="text-[12px] font-semibold uppercase tracking-wider opacity-75">
        Continúa donde lo dejaste
      </p>
      <p className="mt-1.5 break-words text-lg font-semibold">{c.titulo}</p>
      <div className="mt-3 flex items-center gap-3">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-primary-foreground/20"
          role="progressbar"
          aria-valuenow={c.avance.porcentaje}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label="Avance"
        >
          <div
            className="h-full rounded-full bg-primary-foreground"
            style={{ width: `${c.avance.porcentaje}%` }}
          />
        </div>
        <span className="text-sm font-semibold tabular-nums">{c.avance.porcentaje}%</span>
      </div>
      <button
        type="button"
        onClick={() => abrir(c)}
        className="mt-4 flex h-11 w-full items-center justify-center gap-2 rounded-ds-control bg-card text-[15px] font-semibold text-primary transition-colors hover:bg-field sm:w-auto sm:px-6"
      >
        <Play className="size-[18px]" aria-hidden />
        {c.nota.mejor !== null ? 'Reintentar la evaluación' : 'Continuar'}
      </button>
    </section>
  )
}

function descargarConstancia(curso: MiCapacitacionDto) {
  const persona = obtenerUsuarioSesion()?.username ?? 'Participante'
  const lineas = [
    'Constancia de muestra — sin validez oficial',
    `Participante: ${persona}`,
    `Capacitación: ${curso.titulo}`,
  ]
  if (curso.aprobadoEn) lineas.push(`Aprobación: ${fechaCorta(curso.aprobadoEn)}`)
  const url = URL.createObjectURL(
    new Blob([lineas.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
  )
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `constancia-demo-${curso.id}.txt`
  enlace.click()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function Tarjeta({ c }: { c: MiCapacitacionDto }) {
  const abrir = useContext(AbrirCapacitacion)
  const u = c.urgencia ? URGENCIA[c.urgencia] : null
  const IconoU = u?.icono
  const aprobada = c.estado === 'APROBADA'
  const sinIntentos = c.estado === 'SIN_INTENTOS'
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
  return (
    <article
      className={cn(
        'flex w-full flex-col rounded-ds-card border border-ds-border bg-ds-surface p-4',
        u && `border-l-4 ${u.borde}`,
        c.soloConsulta && 'bg-ds-bg',
      )}
    >
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="break-words font-medium text-ds-text">{c.titulo}</h3>
          <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[12px] text-ds-text-secondary">
            <span>{c.categoria}</span>
            <span aria-hidden>·</span>
            <span className="flex items-center gap-1">
              <Clock className="size-3" aria-hidden />
              {duracion(c.duracionMinutos)}
            </span>
            {c.historial && (
              <>
                <span aria-hidden>·</span>
                <span>De un puesto anterior</span>
              </>
            )}
          </p>
        </div>
        {u && IconoU && (
          <span
            className={cn(
              'flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold',
              u.chip,
            )}
          >
            <IconoU className="size-3.5" aria-hidden />
            {textoVencimiento(c)}
          </span>
        )}
        {c.soloConsulta && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-ds-secondary px-2 py-1 text-[12px] font-semibold text-ds-text-secondary">
            <Eye className="size-3.5" aria-hidden />
            Solo consulta
          </span>
        )}
        {aprobada && (
          <span className="flex shrink-0 items-center gap-1 rounded-full bg-ds-active-bg px-2 py-1 text-[12px] font-semibold text-ds-active">
            <CheckCircle2 className="size-3.5" aria-hidden />
            Aprobada
          </span>
        )}
      </div>

      <div className="mt-3 flex items-center gap-3">
        <div
          className="h-2 flex-1 overflow-hidden rounded-full bg-ds-secondary"
          role="progressbar"
          aria-valuenow={c.avance.porcentaje}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={`Avance de ${c.titulo}`}
        >
          <div
            className={cn('h-full rounded-full', aprobada ? 'bg-ds-active' : 'bg-ds-accent')}
            style={{ width: `${c.avance.porcentaje}%` }}
          />
        </div>
        <span className="w-10 text-right text-[13px] font-semibold tabular-nums text-ds-text">
          {c.avance.porcentaje}%
        </span>
      </div>

      <div className="mt-auto flex flex-wrap items-center justify-between gap-2 pt-3">
        <p className="text-[13px] text-ds-text-secondary">
          {c.nota.mejor === null ? (
            'Sin nota aún'
          ) : (
            <>
              Nota{' '}
              <strong
                className={cn(
                  'tabular-nums',
                  c.nota.mejor >= c.nota.minima ? 'text-ds-active' : 'text-ds-danger',
                )}
              >
                {nota(c.nota.mejor)}/20
              </strong>{' '}
              · mínima {nota(c.nota.minima)}
            </>
          )}
          {!aprobada && c.nota.intentosUsados > 0 && !sinIntentos && (
            <>
              {' '}
              · te{' '}
              {c.nota.intentosRestantes === 1
                ? 'queda 1 intento'
                : `quedan ${c.nota.intentosRestantes} intentos`}
            </>
          )}
          {sinIntentos && <> · usaste los {c.nota.intentosMaximos} intentos</>}
          {c.soloConsulta && <> · ya no es obligatoria</>}
          {aprobada && c.aprobadoEn && <> · aprobada el {fechaCortaEnLima(c.aprobadoEn)}</>}
          {!aprobada && c.fechaLimite && !u && <> · hasta el {fechaCorta(c.fechaLimite)}</>}
        </p>
        {aprobada && (
          <Button variante="outline" onClick={() => descargarConstancia(c)}>
            Constancia de muestra
          </Button>
        )}
        {/* En el celular, objetivos táctiles de 44 px. */}
        {accion && (
          <Button
            variante={c.estado === 'PENDIENTE' && u ? 'primary' : 'outline'}
            className="h-11"
            onClick={() => abrir(c)}
          >
            {accion}
          </Button>
        )}
      </div>
      {sinIntentos && !c.soloConsulta && (
        <p className="mt-2 rounded-ds-control bg-ds-secondary px-3 py-2 text-[12px] text-ds-text-secondary">
          Consulta con tu supervisor para habilitar un nuevo intento.
        </p>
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
    <div className="flex flex-col items-center rounded-ds-card border border-ds-border bg-ds-surface px-6 py-10 text-center">
      <span
        className="flex size-12 items-center justify-center rounded-full bg-ds-accent-subtle text-ds-accent [&_svg]:size-6"
        aria-hidden
      >
        {icono}
      </span>
      <p className="mt-3 font-medium text-ds-text">{titulo}</p>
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
