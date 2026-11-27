import { useEffect, useId, useRef, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { cn } from '../../lib/cn'
import { IconButton } from './Button'

/** Anchos aprobados (§3.2): alta de usuario 520, empresa 480, confirmación/credenciales 440. */
export type AnchoModal = 440 | 480 | 520

const FOCUSABLES =
  'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'

// Pila de modales abiertos: solo el superior responde a Escape y confina el foco.
const pila: symbol[] = []
// Origen del foco del último modal cerrado: si otro modal lo sustituye en el mismo
// gesto (confirmación → credenciales), hereda ese origen para devolver el foco.
let origenHeredado: HTMLElement | null = null

function marcarFondoInerte(inerte: boolean) {
  const raiz = document.getElementById('root')
  if (!raiz) return
  if (inerte) raiz.setAttribute('inert', '')
  else raiz.removeAttribute('inert')
}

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
}

/**
 * Modal centrado del design system: overlay oscuro al 42 %, superficie blanca de
 * radio 12 px, padding 24 px, encabezado y footer fijos con scroll interno.
 * Gestiona foco inicial, confinamiento del foco, devolución del foco y Escape.
 */
export function Modal({
  abierto, onCerrar, titulo, subtitulo, ancho = 520, children, footer, cierreLigero = true,
  mostrarCerrar = true, focoInicial, rol = 'dialog', icono,
}: ModalProps) {
  const idTitulo = useId()
  const idSubtitulo = useId()
  const dialogo = useRef<HTMLDivElement>(null)
  const onCerrarRef = useRef(onCerrar)
  const cierreLigeroRef = useRef(cierreLigero)
  useEffect(() => {
    onCerrarRef.current = onCerrar
    cierreLigeroRef.current = cierreLigero
  })

  useEffect(() => {
    if (!abierto) return
    const yo = Symbol('modal')
    pila.push(yo)
    const activo = document.activeElement as HTMLElement | null
    const anterior = activo && activo !== document.body && document.contains(activo) ? activo : origenHeredado
    const overflowPrevio = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    marcarFondoInerte(true)

    const nodo = dialogo.current
    const enfocar = () => {
      const destino = focoInicial?.current
        ?? nodo?.querySelector<HTMLElement>('[data-autofocus]')
        ?? nodo?.querySelector<HTMLElement>(`[data-modal-cuerpo] :is(${FOCUSABLES})`)
        // Sin controles en el cuerpo (confirmaciones): la primera acción del pie, p. ej. Cancelar.
        ?? nodo?.querySelector<HTMLElement>(`[data-modal-pie] :is(${FOCUSABLES})`)
        ?? nodo?.querySelector<HTMLElement>(FOCUSABLES)
        ?? nodo
      destino?.focus()
    }
    const temporizador = window.setTimeout(enfocar, 0)

    const alPresionar = (e: KeyboardEvent) => {
      if (pila[pila.length - 1] !== yo || !nodo) return
      if (e.key === 'Escape') {
        // Controles con su propio Escape (p. ej. el alta rápida de catálogo) lo gestionan ellos.
        if ((e.target as HTMLElement | null)?.closest?.('[data-escape-local]')) return
        e.stopPropagation()
        if (cierreLigeroRef.current) onCerrarRef.current()
        return
      }
      if (e.key !== 'Tab') return
      const elementos = Array.from(nodo.querySelectorAll<HTMLElement>(FOCUSABLES)).filter((el) => el.offsetParent !== null)
      if (elementos.length === 0) { e.preventDefault(); nodo.focus(); return }
      const primero = elementos[0]
      const ultimo = elementos[elementos.length - 1]
      const activo = document.activeElement
      if (e.shiftKey && (activo === primero || !nodo.contains(activo))) { e.preventDefault(); ultimo.focus() }
      else if (!e.shiftKey && (activo === ultimo || !nodo.contains(activo))) { e.preventDefault(); primero.focus() }
    }
    document.addEventListener('keydown', alPresionar, true)

    return () => {
      window.clearTimeout(temporizador)
      document.removeEventListener('keydown', alPresionar, true)
      pila.splice(pila.indexOf(yo), 1)
      if (pila.length === 0) {
        document.body.style.overflow = overflowPrevio
        marcarFondoInerte(false)
      }
      // Devuelve el foco al control que abrió el modal, si sigue en el documento.
      origenHeredado = anterior
      if (anterior && document.contains(anterior)) {
        window.setTimeout(() => {
          anterior.focus()
          if (origenHeredado === anterior) origenHeredado = null
        }, 0)
      }
    }
    // focoInicial es una ref estable: solo importa al abrir.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abierto])

  if (!abierto) return null

  return createPortal(
    <div
      className='ds-modal ds-overlay-anim fixed inset-0 z-[60] flex items-center justify-center bg-ds-overlay p-4 font-sans text-ds-text'
      onMouseDown={(e) => { if (e.target === e.currentTarget && cierreLigero) onCerrar() }}
    >
      <div
        ref={dialogo}
        role={rol}
        aria-modal='true'
        aria-labelledby={idTitulo}
        aria-describedby={subtitulo ? idSubtitulo : undefined}
        tabIndex={-1}
        style={{ width: ancho }}
        className={cn(
          'ds-dialog-anim flex max-h-[calc(100dvh-32px)] max-w-[calc(100vw-32px)] flex-col overflow-hidden',
          'rounded-ds-modal bg-ds-surface text-[14px] leading-normal shadow-ds-modal focus:outline-none',
        )}
      >
        {icono ? (
          <div className='flex flex-col items-center px-6 pb-4 pt-7 text-center'>
            {icono}
            <h2 id={idTitulo} className='mt-4 text-[19px] font-semibold leading-snug tracking-[-0.2px] text-ds-text'>{titulo}</h2>
            {subtitulo && <p id={idSubtitulo} className='mt-1 text-[13px] text-ds-text-secondary'>{subtitulo}</p>}
          </div>
        ) : (
          <div className='flex items-start gap-3 px-6 pb-4 pt-6'>
            <div className='min-w-0 flex-1'>
              <h2 id={idTitulo} className='text-[19px] font-semibold leading-snug tracking-[-0.2px] text-ds-text'>{titulo}</h2>
              {subtitulo && <p id={idSubtitulo} className='mt-1 text-[13px] text-ds-text-secondary'>{subtitulo}</p>}
            </div>
            {mostrarCerrar && (
              <IconButton etiqueta='Cerrar' tamano='sm' onClick={onCerrar} className='-mr-1.5 -mt-1'>
                <X aria-hidden />
              </IconButton>
            )}
          </div>
        )}
        <div data-modal-cuerpo className='min-h-0 flex-1 overflow-y-auto px-6 pb-1'>{children}</div>
        {footer && <div data-modal-pie className='flex gap-3 px-6 pb-6 pt-5'>{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}
