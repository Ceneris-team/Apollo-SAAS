import { useEffect, useRef, useState } from 'react'
import { Check, CircleHelp, Lightbulb, RotateCcw, X } from 'lucide-react'
import type {
  PreguntaVideoTrabajadorDto,
  ResultadoPreguntaVideoDto,
} from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { Button } from '../../../shared/components/ui/Button'
import { cn } from '../../../shared/lib/cn'
import { apiFetch } from '../../../shared/lib/sesion'
import { alternarOpcion, nuevaClave } from './preguntasVideo'

export const MSJ_SIN_CONEXION =
  'No se pudo enviar tu respuesta. Revisa tu conexión e inténtalo de nuevo.'

/**
 * HU-46: pregunta dentro del video. El servidor corrige y devuelve la
 * explicación (CA2); cada envío queda registrado como evento (CA3). Si falla,
 * no se revela la correcta (D2): puede reintentar o volver a ver el fragmento.
 */
export function TarjetaPreguntaVideo({
  pregunta,
  rutaRespuesta,
  alAcertar,
  alRepasar,
  className,
}: {
  pregunta: PreguntaVideoTrabajadorDto
  rutaRespuesta: string
  alAcertar: () => void
  alRepasar: () => void
  className?: string
}) {
  const multiple = pregunta.tipo === 'OPCION_MULTIPLE'
  const [elegidas, setElegidas] = useState<string[]>([])
  const [enviando, setEnviando] = useState(false)
  const [resultado, setResultado] = useState<ResultadoPreguntaVideoDto | null>(null)
  const [error, setError] = useState('')
  // Se conserva si el envío falla por la red: el reintento no duplica el evento.
  const clave = useRef(nuevaClave())
  const caja = useRef<HTMLDivElement>(null)

  // Al aparecer: a la vista (si va debajo del video) y con el foco en la primera opción.
  useEffect(() => {
    const el = caja.current
    el?.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' })
    el?.querySelector<HTMLButtonElement>('[role=radio], [role=checkbox]')?.focus({
      preventScroll: true,
    })
  }, [])

  async function enviar() {
    if (!elegidas.length || enviando) return
    setEnviando(true)
    setError('')
    try {
      const r = await apiFetch(rutaRespuesta, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clave: clave.current, opciones: elegidas }),
      })
      const cuerpo = await r.json().catch(() => null)
      if (r.ok && cuerpo && typeof cuerpo.correcta === 'boolean') {
        setResultado(cuerpo as ResultadoPreguntaVideoDto)
        clave.current = nuevaClave()
      } else if (r.status >= 400 && r.status < 500) {
        setError(cuerpo?.message || 'No se pudo registrar tu respuesta.')
        clave.current = nuevaClave()
      } else {
        setError(MSJ_SIN_CONEXION)
      }
    } catch {
      setError(MSJ_SIN_CONEXION)
    } finally {
      setEnviando(false)
    }
  }

  function reintentar() {
    setResultado(null)
    setElegidas([])
    setError('')
  }

  const fallo = resultado && !resultado.correcta
  const bloqueada = !!resultado || enviando

  return (
    <div
      ref={caja}
      role="dialog"
      aria-modal="false"
      aria-labelledby={`pregunta-${pregunta.id}`}
      className={cn('rounded-ds-card bg-ds-surface p-4 text-ds-text', className)}
    >
      <p className="flex items-center gap-1.5 text-[12px] font-semibold text-ds-accent">
        <CircleHelp className="size-3.5" aria-hidden />
        {pregunta.tipo === 'VERDADERO_FALSO'
          ? 'Verdadero o falso'
          : multiple
            ? 'Marca todas las correctas'
            : 'Elige una respuesta'}
      </p>
      <p
        id={`pregunta-${pregunta.id}`}
        className="mt-2 whitespace-pre-line break-words font-medium"
      >
        {pregunta.enunciado}
      </p>
      <ul
        className={cn(
          'mt-3 gap-2',
          pregunta.tipo === 'VERDADERO_FALSO' ? 'grid grid-cols-2' : 'flex flex-col',
        )}
        role={multiple ? 'group' : 'radiogroup'}
        aria-labelledby={`pregunta-${pregunta.id}`}
      >
        {pregunta.opciones.map((o) => {
          const marcada = elegidas.includes(o.id)
          // Solo se marca lo que eligió: nunca cuál era la correcta (D2).
          const bien = marcada && resultado?.correcta === true
          const mal = marcada && fallo
          return (
            <li key={o.id}>
              <button
                type="button"
                disabled={bloqueada}
                onClick={() => setElegidas((e) => alternarOpcion(e, o.id, multiple))}
                role={multiple ? 'checkbox' : 'radio'}
                aria-checked={marcada}
                className={cn(
                  'flex w-full items-center gap-2.5 rounded-ds-control border px-3 py-2.5 text-left text-sm transition-colors disabled:cursor-default',
                  // Colores del reproductor del curso (claro u oscuro); fuera de él, los del sistema.
                  bien
                    ? 'border-[var(--curso-correcta-borde,var(--ds-active))] bg-[var(--curso-correcta-fondo,var(--ds-active-bg))] text-[var(--curso-correcta,var(--ds-text))]'
                    : mal
                      ? 'border-[var(--curso-incorrecta-borde,var(--ds-danger))] bg-[var(--curso-incorrecta-fondo,var(--ds-danger-bg))] text-[var(--curso-incorrecta,var(--ds-text))]'
                      : marcada
                        ? 'border-[var(--curso-acento,var(--ds-accent))] bg-[var(--curso-activo,var(--ds-accent-subtle))]'
                        : 'border-ds-border enabled:hover:border-[var(--curso-acento,var(--ds-input-border))] enabled:hover:bg-[var(--curso-activo,var(--ds-bg))]',
                )}
              >
                <span
                  aria-hidden
                  className={cn(
                    'flex size-5 shrink-0 items-center justify-center border text-white [&_svg]:size-3.5',
                    multiple ? 'rounded' : 'rounded-full',
                    bien
                      ? 'border-ds-active bg-ds-active'
                      : mal
                        ? 'border-ds-danger bg-ds-danger'
                        : marcada
                          ? 'border-ds-accent bg-ds-accent'
                          : 'border-ds-input-border bg-ds-surface',
                  )}
                >
                  {mal ? <X /> : marcada ? <Check /> : null}
                </span>
                <span className="min-w-0 flex-1 break-words">{o.texto}</span>
              </button>
            </li>
          )
        })}
      </ul>

      {resultado && (
        <p
          role="status"
          className={cn(
            'mt-3 text-sm font-medium',
            resultado.correcta
              ? 'text-[var(--curso-correcta,var(--ds-active))]'
              : 'text-[var(--curso-incorrecta,var(--ds-danger))]',
          )}
        >
          {resultado.correcta
            ? '¡Correcto!'
            : multiple
              ? 'No es del todo correcto. Lee la explicación y vuelve a intentarlo.'
              : 'No es correcto. Lee la explicación y vuelve a intentarlo.'}
        </p>
      )}
      {resultado && resultado.explicacion.trim() && (
        <div className="mt-3 flex gap-2 rounded-ds-control border border-ds-border bg-[var(--curso-activo,var(--ds-secondary))] px-3 py-2.5 text-[13px] text-ds-text">
          <Lightbulb
            className="mt-0.5 size-4 shrink-0 text-[var(--curso-acento,var(--ds-accent))]"
            aria-hidden
          />
          <p className="min-w-0 whitespace-pre-line break-words">{resultado.explicacion}</p>
        </div>
      )}
      {error && (
        <p role="alert" className="mt-3 text-sm text-[var(--curso-incorrecta,var(--ds-danger))]">
          {error}
        </p>
      )}

      <div className="mt-4 flex flex-wrap justify-end gap-2">
        {!resultado ? (
          <Button onClick={() => void enviar()} disabled={!elegidas.length || enviando}>
            {enviando ? 'Enviando…' : 'Responder'}
          </Button>
        ) : resultado.correcta ? (
          <Button onClick={alAcertar} data-autofocus>
            Continuar el video
          </Button>
        ) : (
          <>
            <Button variante="ghost" onClick={alRepasar}>
              <RotateCcw />
              Volver a ver el fragmento
            </Button>
            <Button onClick={reintentar} data-autofocus>
              Reintentar
            </Button>
          </>
        )}
      </div>
    </div>
  )
}
