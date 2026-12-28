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
import { FileText, ImagePlus, Images, Upload } from 'lucide-react'
import type {
  RespuestaSoloTextoImagenJuegoDto,
  RespuestaSubidaImagenJuegoDto,
} from '@apollo/shared/src/dtos/capacitacion.dto'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { cn } from '../../../shared/lib/cn'
import { EditorRecorteImagen, type EstadoAjusteRecorte } from './EditorRecorteImagen'
import {
  ACCEPT_IMAGEN_JUEGO,
  AVISO_ROSTROS_IMAGEN,
  marcarEspacioSoloTextoApi,
  subirImagenEspacioApi,
  validarArchivoImagenJuego,
} from './imagenesJuegosApi'
import { calcularRecorteAjustado, estiloImagenEnMarco } from './recorteImagen'
import { SelectorBancoImagenes } from './SelectorBancoImagenes'
import { TarjetaSoloTexto } from './TarjetaSoloTexto'

export interface CargaImagenEspacioProps {
  cursoId: string
  juegoId: string
  espacioId: string
  descripcion: string
  completada: boolean
  imagenUrl?: string
  soloTexto?: boolean
  soloLecturaMotivo?: string
  onSubidaExitosa: (respuesta: RespuestaSubidaImagenJuegoDto) => void
  onMarcadoSoloTexto?: (respuesta: RespuestaSoloTextoImagenJuegoDto) => void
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

function mensajeErrorImagen(error: unknown, respaldo: string) {
  if (error instanceof TypeError) {
    return 'Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.'
  }
  return error instanceof Error ? error.message : respaldo
}

export function CargaImagenEspacio({
  cursoId,
  juegoId,
  espacioId,
  descripcion,
  completada,
  imagenUrl,
  soloTexto = false,
  soloLecturaMotivo,
  onSubidaExitosa,
  onMarcadoSoloTexto,
}: CargaImagenEspacioProps) {
  const inputId = useId()
  const inputRef = useRef<HTMLInputElement | null>(null)
  const [archivo, setArchivo] = useState<File | null>(null)
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null)
  const [dimensiones, setDimensiones] = useState<{ width: number; height: number } | null>(null)
  const [ajuste, setAjuste] = useState<EstadoAjusteRecorte>(AJUSTE_INICIAL)
  const [arrastrando, setArrastrando] = useState(false)
  const [subiendo, setSubiendo] = useState(false)
  const [marcandoSoloTexto, setMarcandoSoloTexto] = useState(false)
  const [asignandoDelBanco, setAsignandoDelBanco] = useState(false)
  const [bancoAbierto, setBancoAbierto] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ocupado = subiendo || marcandoSoloTexto || asignandoDelBanco
  const soloLectura = Boolean(soloLecturaMotivo)
  const deshabilitado = ocupado || soloLectura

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
    if (!candidato || soloLectura) return
    const problema = validarArchivoImagenJuego(candidato)
    if (problema) {
      setError(problema)
      setArchivo(null)
      return
    }
    setError(null)
    setBancoAbierto(false)
    setArchivo(candidato)
  }

  function alCambiarArchivo(evento: ChangeEvent<HTMLInputElement>) {
    procesarSeleccion(evento.target.files?.[0])
    evento.target.value = ''
  }

  function alArrastrarSobre(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    if (!deshabilitado) setArrastrando(true)
  }

  function alSalirArrastre(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    setArrastrando(false)
  }

  function alSoltar(evento: DragEvent<HTMLDivElement>) {
    evento.preventDefault()
    setArrastrando(false)
    if (deshabilitado) return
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
      setError(mensajeErrorImagen(e, 'No se pudo subir la imagen.'))
    } finally {
      setSubiendo(false)
    }
  }

  async function marcarSoloTexto() {
    if (ocupado || !onMarcadoSoloTexto) return
    setMarcandoSoloTexto(true)
    setError(null)
    try {
      const respuesta = await marcarEspacioSoloTextoApi({
        cursoId,
        juegoId,
        espacioId,
      })
      setArchivo(null)
      onMarcadoSoloTexto(respuesta)
    } catch (e) {
      setError(mensajeErrorImagen(e, 'No se pudo marcar el espacio como solo texto.'))
    } finally {
      setMarcandoSoloTexto(false)
    }
  }

  const urlMostrada = vistaPrevia ?? imagenUrl

  return (
    <div className="mt-3 grid grid-cols-1 gap-3 min-w-0">
      <div
        onDragOver={alArrastrarSobre}
        onDragLeave={alSalirArrastre}
        onDrop={alSoltar}
        className={cn(
          'flex min-w-0 flex-col gap-3 rounded-ds-control border border-dashed p-3 transition-colors sm:flex-row sm:items-center',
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
          ) : soloTexto ? (
            <TarjetaSoloTexto descripcion={descripcion} miniatura />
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
            disabled={deshabilitado}
            aria-label={`Seleccionar imagen para ${descripcion}`}
            className="sr-only"
          />

          {archivo ? (
            <div className="min-w-0 space-y-2">
              <p className="truncate text-sm font-medium text-ds-text" title={archivo.name}>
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
                <Button type="button" disabled={ocupado} onClick={() => void guardarImagen()}>
                  <Upload aria-hidden className="size-4" />
                  {subiendo ? 'Subiendo…' : 'Guardar imagen'}
                </Button>
                <Button
                  type="button"
                  variante="outline"
                  disabled={ocupado}
                  onClick={() => inputRef.current?.click()}
                >
                  Elegir otra
                </Button>
                <Button
                  type="button"
                  variante="ghost"
                  disabled={ocupado}
                  onClick={cancelarSeleccion}
                >
                  Cancelar
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              {soloLecturaMotivo ? (
                <p className="text-xs text-ds-text-secondary">{soloLecturaMotivo}</p>
              ) : soloTexto ? (
                <p className="text-xs text-ds-text-secondary">
                  Este espacio se mostrará con diseño de tarjeta solo texto. Puedes revertirlo en
                  cualquier momento subiendo una imagen.
                </p>
              ) : (
                <>
                  <p className="text-xs text-ds-text-secondary">
                    Arrastra una imagen aquí o selecciónala desde tu equipo. Formatos JPG, PNG o
                    WebP (máximo 10 MB).
                  </p>
                  <p className="text-xs text-ds-text-secondary">{AVISO_ROSTROS_IMAGEN}</p>
                </>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variante={completada ? 'outline' : 'primary'}
                  disabled={deshabilitado}
                  onClick={() => inputRef.current?.click()}
                >
                  <Upload aria-hidden className="size-4" />
                  {imagenUrl ? 'Cambiar imagen' : 'Subir imagen'}
                </Button>
                <Button
                  type="button"
                  variante="outline"
                  disabled={deshabilitado}
                  onClick={() => setBancoAbierto((abierto) => !abierto)}
                >
                  <Images aria-hidden className="size-4" />
                  Elegir del banco
                </Button>
                {!soloTexto && onMarcadoSoloTexto && (
                  <Button
                    type="button"
                    variante="outline"
                    disabled={deshabilitado}
                    onClick={() => void marcarSoloTexto()}
                  >
                    <FileText aria-hidden className="size-4" />
                    {marcandoSoloTexto ? 'Guardando…' : 'Solo texto'}
                  </Button>
                )}
              </div>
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

      {bancoAbierto && !archivo && (
        <SelectorBancoImagenes
          cursoId={cursoId}
          juegoId={juegoId}
          espacioId={espacioId}
          descripcion={descripcion}
          imagenActualUrl={imagenUrl}
          onSeleccionada={(respuesta) => {
            setBancoAbierto(false)
            onSubidaExitosa(respuesta)
          }}
          onCerrar={() => setBancoAbierto(false)}
          onAsignandoChange={setAsignandoDelBanco}
        />
      )}

      {error && <Alerta>{error}</Alerta>}
    </div>
  )
}
