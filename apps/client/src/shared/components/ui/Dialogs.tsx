import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Check, Copy } from 'lucide-react'
import { Button } from './Button'
import { Alerta } from './Field'
import { Modal } from './Modal'

/**
 * Confirmación explícita (§13.D): título a la izquierda, mensaje claro, Cancelar
 * y Confirmar de igual ancho; rojo solo si la acción es destructiva.
 */
export function ConfirmDialog({
  abierto,
  titulo,
  children,
  textoConfirmar,
  destructiva = false,
  cargando = false,
  error,
  onConfirmar,
  onCerrar,
}: {
  abierto: boolean
  titulo: string
  children: ReactNode
  textoConfirmar: string
  destructiva?: boolean
  cargando?: boolean
  error?: string | null
  onConfirmar: () => void
  onCerrar: () => void
}) {
  return (
    <Modal
      abierto={abierto}
      onCerrar={() => {
        if (!cargando) onCerrar()
      }}
      titulo={titulo}
      ancho={440}
      rol="alertdialog"
      cierreLigero={!cargando}
      footer={
        <>
          <Button variante="secondary" bloque onClick={onCerrar} disabled={cargando}>
            Cancelar
          </Button>
          <Button
            variante={destructiva ? 'danger' : 'primary'}
            bloque
            onClick={onConfirmar}
            cargando={cargando}
          >
            {textoConfirmar}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-4 text-[14px] text-ds-text-secondary">
        {children}
        {error && <Alerta>{error}</Alerta>}
      </div>
    </Modal>
  )
}

export interface DatosCredencial {
  /** «¡Usuario creado!», «Contraseña restablecida», etc. */
  titulo: string
  descripcion: string
  filas: { etiqueta: string; valor: string }[]
  password: string
  /** Avisos bajo el bloque de credenciales. */
  notas: string[]
}

/**
 * Respaldo para navegadores sin permiso de Clipboard API: copia desde un campo
 * temporal que se elimina en el acto (la contraseña no se guarda en ningún sitio).
 */
function copiarConRespaldo(texto: string) {
  const campo = document.createElement('textarea')
  campo.value = texto
  campo.setAttribute('readonly', '')
  campo.style.position = 'fixed'
  campo.style.opacity = '0'
  const dialogo = document.querySelector('[role="dialog"]') ?? document.body
  dialogo.appendChild(campo)
  const foco = document.activeElement as HTMLElement | null
  campo.select()
  let ok = false
  try {
    ok = document.execCommand('copy')
  } catch {
    ok = false
  }
  campo.remove()
  foco?.focus()
  return ok
}

/** Botón Copiar con feedback accesible (aria-live) de éxito o error. */
function BotonCopiar({ texto }: { texto: string }) {
  const [estado, setEstado] = useState<'idle' | 'ok' | 'error'>('idle')
  const temporizador = useRef<number | undefined>(undefined)
  useEffect(() => () => window.clearTimeout(temporizador.current), [])

  async function copiar() {
    window.clearTimeout(temporizador.current)
    try {
      await navigator.clipboard.writeText(texto)
      setEstado('ok')
    } catch {
      setEstado(copiarConRespaldo(texto) ? 'ok' : 'error')
    }
    temporizador.current = window.setTimeout(() => setEstado('idle'), 2500)
  }

  return (
    <>
      <Button variante="outline" onClick={copiar} className="h-9 px-3 text-[13px] [&_svg]:size-4">
        {estado === 'ok' ? <Check aria-hidden className="text-ds-active" /> : <Copy aria-hidden />}
        {estado === 'ok' ? 'Copiada' : 'Copiar'}
      </Button>
      <span role="status" aria-live="polite" className="sr-only">
        {estado === 'ok'
          ? 'Contraseña copiada al portapapeles'
          : estado === 'error'
            ? 'No se pudo copiar la contraseña'
            : ''}
      </span>
      {estado === 'error' && (
        <span className="basis-full text-[12px] text-ds-danger">
          No se pudo copiar. Selecciónala y cópiala manualmente.
        </span>
      )}
    </>
  )
}

/**
 * Credenciales temporales (§8 y §13.D). La contraseña solo vive en memoria
 * mientras el modal está abierto. No se cierra con Escape ni con clic fuera para
 * no perder una contraseña que solo se muestra una vez: el cierre es explícito.
 */
export function CredentialDialog({
  datos,
  onCerrar,
}: {
  datos: DatosCredencial | null
  onCerrar: () => void
}) {
  const boton = useRef<HTMLButtonElement>(null)
  return (
    <Modal
      abierto={!!datos}
      onCerrar={onCerrar}
      titulo={datos?.titulo}
      subtitulo={datos?.descripcion}
      ancho={440}
      cierreLigero={false}
      mostrarCerrar={false}
      focoInicial={boton}
      icono={
        <span className="flex size-12 items-center justify-center rounded-full bg-ds-active-bg text-ds-active">
          <Check aria-hidden className="size-6" strokeWidth={2} />
        </span>
      }
      footer={
        <Button ref={boton} bloque onClick={onCerrar}>
          Entendido
        </Button>
      }
    >
      {datos && (
        <div className="flex flex-col gap-3">
          <dl className="flex flex-col gap-3 rounded-ds-card bg-ds-input p-4">
            {datos.filas.map((f) => (
              <div key={f.etiqueta} className="min-w-0">
                <dt className="text-[12px] text-ds-text-secondary">{f.etiqueta}</dt>
                <dd className="break-words text-[14px] font-medium text-ds-text">{f.valor}</dd>
              </div>
            ))}
            <div className="border-t border-ds-border pt-3">
              <dt className="text-[12px] text-ds-text-secondary">Contraseña temporal</dt>
              <dd className="mt-1 flex flex-wrap items-center justify-between gap-2">
                <code className="select-all break-all font-mono text-[16px] font-medium tracking-wide text-ds-text">
                  {datos.password}
                </code>
                <BotonCopiar texto={datos.password} />
              </dd>
            </div>
          </dl>
          <div className="text-center text-[12px] leading-relaxed text-ds-text-secondary">
            {datos.notas.map((n) => (
              <p key={n}>{n}</p>
            ))}
          </div>
        </div>
      )}
    </Modal>
  )
}
