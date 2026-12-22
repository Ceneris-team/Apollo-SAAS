import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type SyntheticEvent,
} from 'react'
import { ImagePlus, Upload } from 'lucide-react'
import type { RespuestaSubidaImagenJuegoDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { cn } from '../../../shared/lib/cn'
import { EditorRecorteImagen, type EstadoAjusteRecorte } from './EditorRecorteImagen'
import {
  ACCEPT_IMAGEN_JUEGO,
  AVISO_ROSTROS_IMAGEN,
  subirImagenEspacioApi,
  validarArchivoImagenJuego,
} from './imagenesJuegosApi'
import { calcularRecorteAjustado, estiloImagenEnMarco } from './recorteImagen'

export interface CargaImagenEspacioProps {
  cursoId: string
  juegoId: string
  espacioId: string
  descripcion: string
  completada: boolean
  imagenUrl?: string
  onSubidaExitosa: (respuesta: RespuestaSubidaImagenJuegoDto) => void
}

const AJUSTE_INICIAL: EstadoAjusteRecorte = {
  zoom: 1,
  desplazamientoX: 0.5,
  desplazamientoY: 0.5,
}

function formatearPeso(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}

export function CargaImagenEspacio({
  cursoId,
  juegoId,
  espacioId,
  descripcion,
  completada,
  imagenUrl,
  onSubidaExitosa,
}: CargaImagenEspacioProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null)
  const [dimensiones, setDimensiones] = useState<{ width: number; height: number } | null>(null)
  const [ajuste, setAjuste] = useState<EstadoAjusteRecorte>(AJUSTE_INICIAL)
  const [arrastrando, setArrastrando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!archivo) {
      setVistaPrevia(null)
      setDimensiones(null)
      setAjuste(AJUSTE_INICIAL)
      return
    }
    const url = URL.createObjectURL(archivo)
    setVistaPrevia(url)
    setDimensiones(null)
    setAjuste(AJUSTE_INICIAL)
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  const recorte = useMemo(() => {
    if (!dimensiones) return undefined
    return calcularRecorteAjustado(
      dimensiones.width,
      dimensiones.height,
      ajuste.zoom,
      ajuste.desplazamientoX,
      ajuste.desplazamientoY,
    )
  }, [dimensiones, ajuste])

  function procesarSeleccion(candidato: File | null | undefined) {
    if (!candidato) return
    const problema = validarArchivoImagenJuego(candidato)
    if (problema) {
      setError(problema)
      setArchivo(null)
      return
    }
    setError(null)
    setArchivo(candidato)
  }

  function alCambiarArchivo(evento: ChangeEvent<HTMLInputElement>) {
    procesarSeleccion(evento.target.files?.[0])
    evento.target.value = ''
  }

  function alArrastrarSobre(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    if (!subiendo) setArrastrando(true)
  }

  function alSalirArrastre(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    setArrastrando(false)
  }

  function alSoltar(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    setArrastrando(false)
    if (subiendo) return
    procesarSeleccion(evento.dataTransfer.files?.[0])
  }

  function alCargarVistaPrevia(evento: SyntheticEvent<HTMLImageElement>) {
    if (!vistaPrevia) return
    const img = evento.currentTarget
    if (img.naturalWidth > 0 && img.naturalHeight > 0) {
      setDimensiones({ width: img.naturalWidth, height: img.naturalHeight })
    }
  }

  function cancelarSeleccion() {
    setArchivo(null)
    setError(null)
  }

  async function guardarImagen() {
    if (!archivo || subiendo) return
    setSubiendo(true)
    setError(null)
    try {
      const respuesta = await subirImagenEspacioApi({
        cursoId,
        juegoId,
        espacioId,
        archivo,
        ...(recorte ? { recorte } : {}),
      })
      setArchivo(null)
      onSubidaExitosa(respuesta)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo subir la imagen.')
    } finally {
      setSubiendo(false)
    }
  }

  const urlMostrada = vistaPrevia ?? imagenUrl

  return (
    <div className="mt-3 grid gap-3">
      <div
        onDragOver={alArrastrarSobre}
        onDragLeave={alSalirArrastre}
        onDrop={alSoltar}
        className={cn(
          'flex flex-col gap-3 rounded-ds-control border border-dashed p-3 transition-colors sm:flex-row sm:items-center',
          arrastrando
            ? 'border-ds-accent bg-ds-accent/5'
            : 'border-ds-border bg-ds-surface-subtle/40',
        )}
      >
        <div className="relative aspect-[4/3] w-full shrink-0 overflow-hidden rounded-ds-control border border-ds-border bg-ds-surface sm:w-40">
          {urlMostrada ? (
            <img
              src={urlMostrada}
              alt={descripcion}
              onLoad={alCargarVistaPrevia}
              style={vistaPrevia && recorte ? estiloImagenEnMarco(recorte) : undefined}
              className={vistaPrevia && recorte ? 'absolute max-w-none' : 'size-full object-cover'}
            />
          ) : (
            <div className="flex size-full flex-col items-center justify-center gap-1 text-ds-text-secondary">
              <ImagePlus aria-hidden className="size-5" />
              <span className="text-xs">Sin imagen</span>
            </div>
          )}
        </div>

        <div className="min-w-0 flex-1 space-y-2">
          <input
            ref={inputRef}
            id={inputId}
            type="file"
            accept={ACCEPT_IMAGEN_JUEGO}
            onChange={alCambiarArchivo}
            disabled={subiendo}
            aria-label={`Seleccionar imagen para ${descripcion}`}
            className="sr-only"
          />

          {archivo ? (
            <div className="space-y-2">
              <p className="truncate text-sm font-medium text-ds-text">
                {archivo.name}{' '}
                <span className="font-normal text-ds-text-secondary">
                  ({formatearPeso(archivo.size)})
                </span>
              </p>
              <p className="text-xs text-ds-text-secondary">
                Se recortará a proporción 4:3 y se guardará optimizada en WebP en el banco de la
                empresa.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button type="button" disabled={subiendo} onClick={() => void guardarImagen()}>
                  <Upload aria-hidden className="size-4" />
                  {subiendo ? 'Subiendo…' : 'Guardar imagen'}
                </Button>
                <Button
                  type="button"
                  variante="outline"
                  disabled={subiendo}
                  onClick={() => inputRef.current?.click()}
                >
                  Elegir otra
                </Button>
                <Button
                  type="button"
                  variante="ghost"
                  disabled={subiendo}
                  onClick={cancelarSeleccion}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <p className="text-xs text-ds-text-secondary">
                Arrastra una imagen aquí o selecciónala desde tu equipo. Formatos JPG, PNG o WebP
                (máximo 10 MB).
              </p>
              <p className="text-xs text-ds-text-secondary">{AVISO_ROSTROS_IMAGEN}</p>
              <Button
                type="button"
                variante={completada ? 'outline' : 'primary'}
                disabled={subiendo}
                onClick={() => inputRef.current?.click()}
              >
                <Upload aria-hidden className="size-4" />
                {completada ? 'Cambiar imagen' : 'Subir imagen'}
              </Button>
            </div>
          )}
        </div>
      </div>

      {archivo && vistaPrevia && dimensiones && recorte && (
        <EditorRecorteImagen
          src={vistaPrevia}
          alt={`Recorte de ${descripcion}`}
          dimensiones={dimensiones}
          recorte={recorte}
          ajuste={ajuste}
          deshabilitado={subiendo}
          onChange={setAjuste}
          onRestablecer={() => setAjuste(AJUSTE_INICIAL)}
        />
      )}

      {error && <Alerta>{error}</Alerta>}
    </div>
  )
}
