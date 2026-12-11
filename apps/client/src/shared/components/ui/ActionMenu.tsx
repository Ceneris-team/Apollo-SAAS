import { useRef, type ReactNode } from 'react'
import { Ellipsis } from 'lucide-react'
import { DropdownMenu } from 'radix-ui'
import { cn } from '../../lib/cn'

export interface AccionMenu {
  etiqueta: string
  icono?: ReactNode
  onSeleccionar: () => void
  destructiva?: boolean
  /** Si está deshabilitada, motivo visible bajo la etiqueta. */
  deshabilitada?: string | false
}

/**
 * Menú de tres puntos: botón de 34 px con borde sutil y lista flotante, sobre el
 * DropdownMenu de Radix (shadcn/ui). Radix aporta el portal (no lo recorta el scroll
 * horizontal de la tabla), el reposicionamiento y la navegación con teclado
 * (flechas, Inicio/Fin, búsqueda por letra, Escape con devolución del foco).
 */
export function ActionMenu({ etiqueta, acciones }: { etiqueta: string; acciones: AccionMenu[] }) {
  const boton = useRef<HTMLButtonElement>(null)
  const eligioAccion = useRef(false)

  function seleccionar(accion: AccionMenu) {
    // El foco vuelve al botón antes de ejecutar la acción: si abre un modal, este lo
    // toma como origen y lo devuelve ahí al cerrarse.
    eligioAccion.current = true
    boton.current?.focus()
    accion.onSeleccionar()
  }

  return (
    <DropdownMenu.Root modal={false}>
      <DropdownMenu.Trigger
        ref={boton}
        aria-label={etiqueta}
        title={etiqueta}
        className={cn(
          'inline-flex size-9 items-center justify-center rounded-full bg-secondary',
          'text-muted-foreground transition-colors duration-150 hover:bg-secondary-hover hover:text-foreground',
          'data-[state=open]:bg-secondary-hover data-[state=open]:text-foreground',
        )}
      >
        <Ellipsis aria-hidden className="size-4" />
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          aria-label={etiqueta}
          align="end"
          sideOffset={6}
          collisionPadding={8}
          // Tras elegir una acción el foco ya está gestionado (o lo tiene un modal abierto).
          onCloseAutoFocus={(e) => {
            if (eligioAccion.current) {
              e.preventDefault()
              eligioAccion.current = false
            }
          }}
          className={cn(
            'ds-modal z-[55] w-[240px] rounded-ds-card bg-popover p-2 font-sans shadow-ds-menu',
            'data-[state=open]:animate-in data-[state=open]:fade-in-0 data-[state=open]:zoom-in-95',
          )}
        >
          {acciones.map((a) => (
            <DropdownMenu.Item
              key={a.etiqueta}
              disabled={Boolean(a.deshabilitada)}
              onSelect={() => seleccionar(a)}
              className={cn(
                'flex w-full cursor-default items-start gap-2.5 rounded-[10px] px-3 py-2.5 text-left text-[14px] outline-none transition-colors duration-150',
                'data-[disabled]:cursor-not-allowed data-[disabled]:text-muted-foreground/70',
                a.destructiva
                  ? 'text-destructive data-[highlighted]:bg-destructive-subtle'
                  : 'text-foreground data-[highlighted]:bg-secondary',
              )}
            >
              {a.icono && (
                <span aria-hidden className="mt-px shrink-0 [&_svg]:size-4">
                  {a.icono}
                </span>
              )}
              <span className="flex flex-col">
                <span className="font-semibold">{a.etiqueta}</span>
                {a.deshabilitada && <span className="text-[12px]">{a.deshabilitada}</span>}
              </span>
            </DropdownMenu.Item>
          ))}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
