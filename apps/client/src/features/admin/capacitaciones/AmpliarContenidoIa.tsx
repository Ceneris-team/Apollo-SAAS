import { useEffect, useState } from 'react'
import { LoaderCircle, Sparkles } from 'lucide-react'
import { Button } from '../../../shared/components/ui/Button'
import { materialApi } from './subidaMaterial'

type Estado = {
  id?: string
  estado: 'NO_INICIADA' | 'PENDIENTE' | 'PROCESANDO' | 'COMPLETADO' | 'REVISION_MANUAL' | 'ERROR'
  motivo?: string | null
}
const activo = (estado?: Estado) =>
  estado?.estado === 'PENDIENTE' || estado?.estado === 'PROCESANDO'

export function AmpliarContenidoIa({
  cursoId,
  modo,
  onCompletado,
  disabled = false,
}: {
  cursoId: string
  modo: 'PREGUNTAS' | 'CAPSULAS'
  onCompletado: () => void | Promise<void>
  disabled?: boolean
}) {
  const endpoint = `/api/capacitaciones/${cursoId}/paquete-ia`
  const [estado, setEstado] = useState<Estado>()
  const [ocupado, setOcupado] = useState(false)
  const [error, setError] = useState('')
  const [seguido, setSeguido] = useState(false)
  useEffect(() => {
    const control = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    const consultar = async () => {
      try {
        const actual = await materialApi<Estado>(endpoint, 'GET', undefined, control.signal)
        if (control.signal.aborted) return
        setEstado(actual)
        if (activo(actual)) {
          setSeguido(true)
          timer = setTimeout(consultar, 3000)
        } else if (seguido) {
          if (actual.estado === 'COMPLETADO') void onCompletado()
        }
      } catch (e) {
        if (!control.signal.aborted && seguido) {
          setError(e instanceof Error ? e.message : 'No se pudo consultar la generación.')
          timer = setTimeout(consultar, 5000)
        }
      }
    }
    void consultar()
    return () => {
      control.abort()
      clearTimeout(timer)
    }
  }, [endpoint, seguido, onCompletado])

  async function iniciar() {
    if (ocupado || activo(estado) || disabled) return
    setOcupado(true)
    setError('')
    setSeguido(false)
    try {
      setEstado(await materialApi<Estado>(`${endpoint}/ampliar`, 'POST', { modo }))
      setSeguido(true)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar la generación.')
    } finally {
      setOcupado(false)
    }
  }
  const nombre = modo === 'PREGUNTAS' ? 'preguntas' : 'cápsulas'
  const generando = ocupado || activo(estado)
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-ds-card border border-ds-border bg-ds-surface p-4">
      <div className="min-w-0 flex-1">
        <h2 className="font-semibold text-ds-text">Ampliar {nombre} con IA</h2>
        <p className="text-sm text-ds-text-secondary">
          Usa los materiales procesados para agregar contenido sin reemplazar el existente.
        </p>
        {generando && (
          <div role="status" className="mt-2 grid gap-1 text-sm text-ds-text-secondary">
            <span>
              {estado?.estado === 'PROCESANDO'
                ? 'Generando y validando contenido…'
                : 'Esperando procesamiento…'}
            </span>
            <progress aria-label="Avance de generación" className="h-2 w-full max-w-xs" />
          </div>
        )}
        {seguido && estado?.estado === 'COMPLETADO' && (
          <p role="status" className="mt-2 text-sm text-ds-text">
            Contenido añadido al borrador. Revísalo antes de publicar.
          </p>
        )}
        {seguido && ['ERROR', 'REVISION_MANUAL'].includes(estado?.estado ?? '') && (
          <p role="alert" className="mt-2 text-sm text-ds-danger">
            {estado?.motivo || 'No se pudo generar contenido válido.'}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-ds-danger">
            {error}
          </p>
        )}
      </div>
      <Button
        variante="outline"
        className="min-h-11"
        disabled={generando || disabled}
        onClick={() => void iniciar()}
      >
        {generando ? <LoaderCircle className="animate-spin" /> : <Sparkles />} Añadir {nombre} con
        IA
      </Button>
    </section>
  )
}
