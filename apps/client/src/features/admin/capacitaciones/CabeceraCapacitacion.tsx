import type { ReactNode } from 'react'
import { useQueryClient } from '@tanstack/react-query'
import {
  BarChart3,
  CircleHelp,
  Coins,
  Eye,
  FileUp,
  Image,
  Layers,
  Lock,
  Percent,
  Settings,
} from 'lucide-react'
import { TituloPagina } from '../../../shared/components/layout/TituloPagina'
import { cn } from '../../../shared/lib/cn'
import { abrirEnAplicacion } from '../../../shared/lib/navegacion'
import { resultadosCursoConsulta, revisionCursoConsulta } from './revisionCursoConsultas'
import {
  ESTADO_CAPACITACION,
  EstadoCapacitacionBadge,
  type EstadoCapacitacion,
} from '../../../shared/components/ui/DataDisplay'

export function motivoEdicionCurso(estado: string, rol: string) {
  const nombre = ESTADO_CAPACITACION[estado as EstadoCapacitacion]?.etiqueta ?? estado
  const accion =
    rol === 'SUPERVISOR'
      ? 'Solicita al administrador que devuelva la capacitación a Borrador.'
      : 'Desde Configuración, devuelve la capacitación a Borrador para modificar su contenido.'
  return `Modo lectura: la capacitación está en estado ${nombre}. ${accion}`
}

export type SeccionCapacitacion =
  | 'materiales'
  | 'capsulas'
  | 'imagenes'
  | 'preguntas'
  | 'nota'
  | 'recorrido'
  | 'resultados'
  | 'revision'
  | 'consumo'
const clasePestana =
  'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors'

const SECCIONES: { id: SeccionCapacitacion; etiqueta: string; icono: typeof FileUp }[] = [
  { id: 'materiales', etiqueta: 'Material', icono: FileUp },
  { id: 'capsulas', etiqueta: 'Cápsulas', icono: Layers },
  { id: 'imagenes', etiqueta: 'Imágenes', icono: Image },
  { id: 'preguntas', etiqueta: 'Preguntas', icono: CircleHelp },
  { id: 'nota', etiqueta: 'Nota', icono: Percent },
  { id: 'recorrido', etiqueta: 'Recorrido', icono: Eye },
  { id: 'resultados', etiqueta: 'Resultados', icono: BarChart3 },
  { id: 'revision', etiqueta: 'Configuración', icono: Settings },
  { id: 'consumo', etiqueta: 'Consumo de IA', icono: Coins },
]

/**
 * v2 (prototipo): cabecera común del detalle de una capacitación. El título va a la barra
 * superior con la miga «Capacitaciones»; debajo, las secciones en pestañas de pastilla
 * (la activa en marino), las acciones a la derecha y una línea de descripción.
 */
export function CabeceraCapacitacion({
  rol,
  cursoId,
  actual,
  titulo,
  descripcion,
  acciones,
  estado,
  editable,
}: {
  rol: 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'
  cursoId: string
  actual: SeccionCapacitacion
  titulo: string
  descripcion: ReactNode
  acciones?: ReactNode
  estado?: string
  editable?: boolean
}) {
  const listado = rol === 'SUPERVISOR' ? '/supervisor/capacitaciones' : '/admin/capacitaciones'
  const administrador = rol === 'ADMINISTRADOR_EMPRESA'
  const consultas = useQueryClient()

  function anticipar(id: SeccionCapacitacion) {
    if (id !== 'revision' && id !== 'resultados') return
    void consultas
      .fetchQuery(revisionCursoConsulta(cursoId))
      .then(({ curso }) => {
        if (id === 'resultados' && curso.estado === 'PUBLISHED')
          return consultas.prefetchQuery(resultadosCursoConsulta(cursoId, 1))
      })
      .catch(() => undefined)
  }
  return (
    <header className="flex flex-col gap-4">
      <TituloPagina
        titulo={titulo}
        migas={[{ etiqueta: 'Capacitaciones', href: listado, interna: true }]}
      />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Secciones de la capacitación"
          className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-ds-surface p-1 [scrollbar-width:none]"
        >
          {SECCIONES.filter(({ id }) => id !== 'resultados' || administrador).map(
            ({ id, etiqueta, icono: Icono }) => (
              <a
                key={id}
                href={`${listado}/${cursoId}/${id}`}
                onPointerEnter={() => anticipar(id)}
                onFocus={() => anticipar(id)}
                onClick={abrirEnAplicacion}
                aria-current={actual === id ? 'page' : undefined}
                className={cn(
                  clasePestana,
                  actual === id
                    ? 'bg-strong text-strong-foreground'
                    : 'text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text',
                )}
              >
                <Icono aria-hidden className="size-4" />
                {etiqueta}
              </a>
            ),
          )}
        </nav>
        {acciones && <div className="flex flex-wrap items-center gap-2.5">{acciones}</div>}
      </div>
      <p className="max-w-3xl text-[14px] text-ds-text-secondary">{descripcion}</p>
      {estado && ESTADO_CAPACITACION[estado as EstadoCapacitacion] && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-ds-text-secondary">Estado de la capacitación</span>
          <EstadoCapacitacionBadge estado={estado as EstadoCapacitacion} />
          {editable === true && <span className="text-ds-text-secondary">Edición habilitada</span>}
        </div>
      )}
      {estado && editable === false && (
        <p className="flex items-center gap-2 rounded-ds-control bg-ds-secondary px-4 py-3 text-sm text-ds-text-secondary">
          <Lock className="size-4 shrink-0" aria-hidden />
          {motivoEdicionCurso(estado, rol)}
        </p>
      )}
    </header>
  )
}
