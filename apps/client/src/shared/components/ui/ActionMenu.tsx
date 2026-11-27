import { useEffect, useId, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Ellipsis } from 'lucide-react'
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
 * Menú de tres puntos: botón de 34 px con borde sutil y lista flotante navegable
 * con teclado (flechas, Inicio/Fin, Escape, Tab). Se renderiza en un portal para
 * no quedar recortado por el scroll horizontal de la tabla.
 */
export function ActionMenu({ etiqueta, acciones }: { etiqueta: string; acciones: AccionMenu[] }) {
  const [abierto, setAbierto] = useState(false)
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null)
  const boton = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const idMenu = useId()

  const items = () => Array.from(menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([aria-disabled="true"])') ?? [])

  function cerrar(devolverFoco = true) {
    setAbierto(false)
    setPos(null)
    if (devolverFoco) boton.current?.focus()
  }

  useLayoutEffect(() => {
    if (!abierto || !boton.current) return
    const r = boton.current.getBoundingClientRect()
    const ancho = 232
    const alto = menu.current?.offsetHeight ?? 0
    const abajo = r.bottom + 6 + alto <= window.innerHeight - 8
    setPos({
      top: abajo ? r.bottom + 6 : Math.max(8, r.top - 6 - alto),
      left: Math.min(Math.max(8, r.right - ancho), window.innerWidth - ancho - 8),
    })
  }, [abierto])

  const posicionado = pos !== null
  useEffect(() => {
    if (abierto && posicionado) items()[0]?.focus()
  }, [abierto, posicionado])

  useEffect(() => {
    if (!abierto) return
    const fuera = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node) && !boton.current?.contains(e.target as Node)) cerrar(false)
    }
    const reubicar = () => cerrar(false)
    document.addEventListener('pointerdown', fuera)
    window.addEventListener('resize', reubicar)
    window.addEventListener('scroll', reubicar, true)
    return () => {
      document.removeEventListener('pointerdown', fuera)
      window.removeEventListener('resize', reubicar)
      window.removeEventListener('scroll', reubicar, true)
    }
  }, [abierto])

  function teclado(e: React.KeyboardEvent) {
    const lista = items()
    const i = lista.indexOf(document.activeElement as HTMLButtonElement)
    if (e.key === 'ArrowDown') { e.preventDefault(); lista[(i + 1) % lista.length]?.focus() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); lista[(i - 1 + lista.length) % lista.length]?.focus() }
    else if (e.key === 'Home') { e.preventDefault(); lista[0]?.focus() }
    else if (e.key === 'End') { e.preventDefault(); lista[lista.length - 1]?.focus() }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); cerrar() }
    else if (e.key === 'Tab') cerrar(false)
  }

  return (
    <>
      <button
        ref={boton}
        type='button'
        aria-label={etiqueta}
        title={etiqueta}
        aria-haspopup='menu'
        aria-expanded={abierto}
        aria-controls={abierto ? idMenu : undefined}
        onClick={() => (abierto ? cerrar() : setAbierto(true))}
        onKeyDown={(e) => { if (e.key === 'ArrowDown' && !abierto) { e.preventDefault(); setAbierto(true) } }}
        className={cn(
          'inline-flex size-[34px] items-center justify-center rounded-ds-control border border-ds-input-border bg-ds-surface',
          'text-ds-text-secondary transition-colors duration-150 hover:bg-ds-input hover:text-ds-text',
          abierto && 'bg-ds-input text-ds-text',
        )}
      >
        <Ellipsis aria-hidden className='size-4' />
      </button>
      {abierto && createPortal(
        <div
          ref={menu}
          id={idMenu}
          role='menu'
          aria-label={etiqueta}
          onKeyDown={teclado}
          style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: 232 }}
          className='ds-modal fixed z-[55] rounded-ds-card border border-ds-border bg-ds-surface p-1.5 font-sans shadow-ds-menu'
        >
          {acciones.map((a) => (
            <button
              key={a.etiqueta}
              type='button'
              role='menuitem'
              tabIndex={-1}
              aria-disabled={a.deshabilitada ? true : undefined}
              onClick={() => { if (a.deshabilitada) return; cerrar(); a.onSeleccionar() }}
              className={cn(
                'flex w-full items-start gap-2.5 rounded-ds-control px-2.5 py-2 text-left text-[13px] transition-colors duration-150',
                'focus:outline-none focus-visible:outline-none focus:bg-ds-input',
                a.deshabilitada ? 'cursor-not-allowed text-ds-text-secondary/70'
                  : a.destructiva ? 'text-ds-danger hover:bg-ds-danger-bg focus:bg-ds-danger-bg'
                    : 'text-ds-text hover:bg-ds-input',
              )}
            >
              {a.icono && <span aria-hidden className='mt-px shrink-0 [&_svg]:size-4'>{a.icono}</span>}
              <span className='flex flex-col'>
                <span className='font-medium'>{a.etiqueta}</span>
                {a.deshabilitada && <span className='text-[12px]'>{a.deshabilitada}</span>}
              </span>
            </button>
          ))}
        </div>,
        document.body,
      )}
    </>
  )
}
