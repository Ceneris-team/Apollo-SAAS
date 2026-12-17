import { useEffect, useRef, type ReactNode, type RefObject } from 'react'
import { X } from 'lucide-react'
import { Dialog as DialogPrimitive } from 'radix-ui'
import { cn } from '../../lib/cn'
import { IconButton } from './Button'

/** Anchos aprobados (§3.2): alta de usuario 520, empresa 480, confirmación/credenciales 440. */
export type AnchoModal = 440 | 480 | 520 | 720 | 960 | 1200 | 1440

const FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Origen del foco del último modal cerrado: si otro modal lo sustituye en el mismo
// gesto (confirmación → credenciales), hereda ese origen para devolver el foco.
let origenHeredado: HTMLElement | null = null

export interface ModalProps {
  abierto: boolean
  /** Petición de cierre (X, Escape, clic fuera). El padre decide si cierra. */
  onCerrar: () => void
  titulo: ReactNode
  subtitulo?: ReactNode
  ancho?: AnchoModal
  children: ReactNode
  footer?: ReactNode
  /** Permite cerrar con Escape y clic en el fondo (desactivar si se perderían datos). */
  cierreLigero?: boolean
  /** Muestra la X del encabezado. */
  mostrarCerrar?: boolean
  /** Elemento que recibe el foco al abrir; por defecto, el primer control del cuerpo. */
  focoInicial?: RefObject<HTMLElement | null>
  rol?: 'dialog' | 'alertdialog'
  /** Encabezado centrado con icono (credenciales); por defecto alineado a la izquierda. */
  icono?: ReactNode
  className?: string
}

/**
 * Modal centrado del design system, construido sobre Dialog de Radix (shadcn/ui):
 * Radix aporta el portal, el confinamiento del foco, el bloqueo del scroll, el fondo
 * inerte y la pila de capas (solo el modal superior responde a Escape). Aquí se añade
 * el aspecto del design system (overlay al 42 %, radio 12 px, encabezado y footer fijos)
 * y la política de foco propia: foco inicial en el primer control del cuerpo y devolución
 * del foco al control que abrió el modal, aunque otro modal lo sustituya.
 */
export function Modal({
  abierto,
  onCerrar,
  titulo,
  subtitulo,
  ancho = 520,
  children,
  footer,
  cierreLigero = true,
  mostrarCerrar = true,
  focoInicial,
  rol = 'dialog',
  icono,
  className,
}: ModalProps) {
  const dialogo = useRef<HTMLDivElement>(null)
  const origen = useRef<HTMLElement | null>(null)

  // Recuerda el control de origen al abrir y le devuelve el foco al cerrar. Se hace en un
  // efecto (no en onCloseAutoFocus de Radix, que llega en un setTimeout) para que, si un
  // modal sustituye a otro en el mismo render, el nuevo ya vea el origen heredado.
  useEffect(() => {
    if (!abierto) return
    return () => {
      const anterior = origen.current
      origenHeredado = anterior
      if (!anterior) return
      window.setTimeout(() => {
        const capas = document.querySelectorAll('[data-apollo-modal][data-state="open"]')
        const superior = capas.item(capas.length - 1)
        // Al cerrar una ampliación, el origen está dentro del modal de revisión.
        if (anterior.isConnected && (!superior || superior.contains(anterior))) anterior.focus()
        if (origenHeredado === anterior) origenHeredado = null
      }, 0)
    }
  }, [abierto])

  function enfocarInicial(e: Event) {
    e.preventDefault()
    const nodo = dialogo.current
    const activo = document.activeElement
    const modalCerrado = activo?.closest('[data-apollo-modal][data-state="closed"]')
    origen.current =
      activo instanceof HTMLElement &&
      activo !== document.body &&
      activo.isConnected &&
      !nodo?.contains(activo) &&
      !modalCerrado
        ? activo
        : origenHeredado
    const destino =
      focoInicial?.current ??
      nodo?.querySelector<HTMLElement>('[data-autofocus]') ??
      nodo?.querySelector<HTMLElement>(`[data-modal-cuerpo] :is(${FOCUSABLES})`) ??
      // Sin controles en el cuerpo (confirmaciones): la primera acción del pie, p. ej. Cancelar.
      nodo?.querySelector<HTMLElement>(`[data-modal-pie] :is(${FOCUSABLES})`) ??
      nodo?.querySelector<HTMLElement>(FOCUSABLES) ??
      nodo
    destino?.focus()
  }

  function alEscape(e: KeyboardEvent) {
    // Controles con su propio Escape (p. ej. el alta rápida de catálogo) lo gestionan ellos.
    if ((e.target as HTMLElement | null)?.closest?.('[data-escape-local]')) {
      e.preventDefault()
      return
    }
    if (!cierreLigero) e.preventDefault()
  }

  const encabezado = icono ? (
    <div className="flex flex-col items-center px-6 pb-4 pt-7 text-center">
      {icono}
      <DialogPrimitive.Title className="mt-4 text-[20px] font-bold leading-7 tracking-[-0.02em] text-foreground">
        {titulo}
      </DialogPrimitive.Title>
      {subtitulo && (
        <DialogPrimitive.Description className="mt-1 text-[13px] text-muted-foreground">
          {subtitulo}
        </DialogPrimitive.Description>
      )}
    </div>
  ) : (
    <div className="flex items-start gap-3 px-6 pb-4 pt-6">
      <div className="min-w-0 flex-1">
        <DialogPrimitive.Title className="text-[20px] font-bold leading-7 tracking-[-0.02em] text-foreground">
          {titulo}
        </DialogPrimitive.Title>
        {subtitulo && (
          <DialogPrimitive.Description className="mt-1 text-[13px] text-muted-foreground">
            {subtitulo}
          </DialogPrimitive.Description>
        )}
      </div>
      {mostrarCerrar && (
        <IconButton
          etiqueta="Cerrar"
          data-modal-cerrar
          tamano="sm"
          onClick={onCerrar}
          // DEF-23: en celular y tablet el área táctil llega a 44 × 44 px.
          className="-mr-1 -mt-1 bg-secondary hover:bg-secondary-hover max-lg:size-11"
        >
          <X aria-hidden />
        </IconButton>
      )}
    </div>
  )

  return (
    <DialogPrimitive.Root
      open={abierto}
      onOpenChange={(abrir) => {
        if (!abrir) onCerrar()
      }}
    >
      <DialogPrimitive.Portal>
        {/* Sin animación de salida: Radix mantendría el foco atrapado durante la animación
            y no se podría devolver el foco en el mismo gesto. */}
        <DialogPrimitive.Overlay className="ds-modal ds-overlay-anim fixed inset-0 z-[60] flex items-center justify-center bg-overlay p-4 font-sans text-foreground">
          <DialogPrimitive.Content
            data-apollo-modal
            ref={dialogo}
            role={rol}
            // Sin subtítulo no hay descripción: se omite para que Radix no avise.
            {...(subtitulo ? {} : { 'aria-describedby': undefined })}
            onOpenAutoFocus={enfocarInicial}
            onCloseAutoFocus={(e) => e.preventDefault()}
            onEscapeKeyDown={alEscape}
            onInteractOutside={(e) => {
              if (!cierreLigero) e.preventDefault()
            }}
            style={{ width: ancho }}
            className={cn(
              'ds-dialog-anim flex max-h-[calc(100dvh-32px)] max-w-[calc(100vw-32px)] flex-col overflow-hidden',
              'rounded-ds-modal bg-card text-[14px] leading-normal shadow-ds-modal focus:outline-none',
              className,
            )}
          >
            {encabezado}
            <div data-modal-cuerpo className="min-h-0 flex-1 overflow-y-auto px-6 pb-1">
              {children}
            </div>
            {footer && (
              <div data-modal-pie className="flex gap-3 px-6 pb-6 pt-5">
                {footer}
              </div>
            )}
          </DialogPrimitive.Content>
        </DialogPrimitive.Overlay>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  )
}
