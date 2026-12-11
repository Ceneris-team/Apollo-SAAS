import type { ReactNode } from 'react'
import { CircleHelp, Eye, FileUp, Layers, Settings } from 'lucide-react'
import { TituloPagina } from '../../../shared/components/layout/TituloPagina'
import { cn } from '../../../shared/lib/cn'

export type SeccionCapacitacion = 'materiales' | 'capsulas' | 'preguntas' | 'recorrido' | 'revision'

const SECCIONES: { id: SeccionCapacitacion; etiqueta: string; icono: typeof FileUp }[] = [
  { id: 'materiales', etiqueta: 'Material', icono: FileUp },
  { id: 'capsulas', etiqueta: 'Cápsulas', icono: Layers },
  { id: 'preguntas', etiqueta: 'Preguntas', icono: CircleHelp },
  { id: 'recorrido', etiqueta: 'Recorrido', icono: Eye },
  { id: 'revision', etiqueta: 'Configuración', icono: Settings },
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
}: {
  rol: 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'
  cursoId: string
  actual: SeccionCapacitacion
  titulo: string
  descripcion: ReactNode
  acciones?: ReactNode
}) {
  const listado = rol === 'SUPERVISOR' ? '/supervisor/capacitaciones' : '/admin/capacitaciones'
  return (
    <header className="flex flex-col gap-4">
      <TituloPagina titulo={titulo} migas={[{ etiqueta: 'Capacitaciones', href: listado }]} />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav
          aria-label="Secciones de la capacitación"
          className="flex max-w-full gap-1 overflow-x-auto rounded-full bg-ds-surface p-1 [scrollbar-width:none]"
        >
          {SECCIONES.map(({ id, etiqueta, icono: Icono }) => (
            <a
              key={id}
              href={`${listado}/${cursoId}/${id}`}
              aria-current={actual === id ? 'page' : undefined}
              className={cn(
                'inline-flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-[14px] font-medium transition-colors',
                actual === id
                  ? 'bg-strong text-strong-foreground'
                  : 'text-ds-text-secondary hover:bg-ds-secondary hover:text-ds-text',
              )}
            >
              <Icono aria-hidden className="size-4" />
              {etiqueta}
            </a>
          ))}
        </nav>
        {acciones && <div className="flex flex-wrap items-center gap-2.5">{acciones}</div>}
      </div>
      <p className="max-w-3xl text-[14px] text-ds-text-secondary">{descripcion}</p>
    </header>
  )
}
