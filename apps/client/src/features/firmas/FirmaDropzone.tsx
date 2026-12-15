import { useEffect, useId, useRef, useState } from 'react'
import { ImagePlus } from 'lucide-react'
import { Button } from '../../shared/components/ui/Button'
import { cn } from '../../shared/lib/cn'

const FORMATOS = ['image/png', 'image/jpeg']
const LIMITE_BYTES = 2 * 1024 * 1024

type CambioImagen = { archivo: File | null; error?: string }

interface FirmaDropzoneProps {
  archivo: File | null
  imagenActual?: string
  error?: string
  deshabilitado: boolean
  onCambio: (cambio: CambioImagen) => void
}

function VistaPreviaArchivo({ archivo }: { archivo: File }) {
  const imagen = useRef<HTMLImageElement>(null)

  useEffect(() => {
    const url = URL.createObjectURL(archivo)
    if (imagen.current) imagen.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [archivo])

  return (
    <img
      ref={imagen}
      alt="Vista previa de la firma"
      className="h-24 w-full bg-white object-contain p-2"
    />
  )
}

export function FirmaDropzone({
  archivo,
  imagenActual,
  error,
  deshabilitado,
  onCambio,
}: FirmaDropzoneProps) {
  const id = useId()
  const entrada = useRef<HTMLInputElement>(null)
  const [arrastrando, setArrastrando] = useState(false)

  function seleccionar(archivos: FileList | null) {
    const candidato = archivos?.[0]
    if (!archivos || !candidato || deshabilitado) return

    const formatoValido = candidato.type
      ? FORMATOS.includes(candidato.type)
      : /\.(png|jpe?g)$/i.test(candidato.name)

    if (archivos.length > 1) {
      onCambio({ archivo, error: 'Selecciona una sola imagen.' })
    } else if (!formatoValido) {
      onCambio({ archivo, error: 'Selecciona una imagen PNG o JPG.' })
    } else if (!candidato.size || candidato.size > LIMITE_BYTES) {
      onCambio({
        archivo,
        error: candidato.size ? 'La imagen no puede superar los 2 MB.' : 'La imagen está vacía.',
      })
    } else {
      onCambio({ archivo: candidato })
    }
  }

  const instrucciones = 'PNG o JPG · máximo 2 MB'
  const tieneVistaPrevia = Boolean(archivo || imagenActual)

  return (
    <div role="group" aria-labelledby={`${id}-etiqueta`}>
      <p id={`${id}-etiqueta`} className="mb-1.5 text-sm font-medium">
        Imagen de la firma{' '}
        {imagenActual && (
          <span className="font-normal text-ds-text-secondary">(reemplazo opcional)</span>
        )}
      </p>
      <div
        className={cn(
          'overflow-hidden rounded-ds-control border border-dashed bg-ds-secondary/40',
          error ? 'border-ds-danger' : 'border-ds-border',
          arrastrando && !deshabilitado && 'border-ds-accent bg-ds-accent-subtle',
        )}
        onDragOver={(evento) => {
          evento.preventDefault()
          evento.dataTransfer.dropEffect = deshabilitado ? 'none' : 'copy'
          if (!deshabilitado) setArrastrando(true)
        }}
        onDragLeave={(evento) => {
          if (
            !(evento.relatedTarget instanceof Node) ||
            !evento.currentTarget.contains(evento.relatedTarget)
          ) {
            setArrastrando(false)
          }
        }}
        onDrop={(evento) => {
          evento.preventDefault()
          setArrastrando(false)
          seleccionar(evento.dataTransfer.files)
        }}
      >
        <input
          ref={entrada}
          type="file"
          aria-label="Archivo de la firma"
          accept={FORMATOS.join(',')}
          disabled={deshabilitado}
          className="hidden"
          onChange={(evento) => {
            seleccionar(evento.currentTarget.files)
            evento.currentTarget.value = ''
          }}
        />
        {archivo ? (
          <VistaPreviaArchivo archivo={archivo} />
        ) : imagenActual ? (
          <img
            src={imagenActual}
            alt="Firma guardada"
            className="h-24 w-full bg-white object-contain p-2"
          />
        ) : null}
        <div className="grid justify-items-center gap-2 px-3 py-4 text-center">
          {archivo ? (
            <p className="max-w-full break-all text-sm font-medium" role="status">
              {archivo.name}{' '}
              <span className="font-normal text-ds-text-secondary">
                · {(archivo.size / 1024).toFixed(1)} KB
              </span>
            </p>
          ) : imagenActual ? (
            <p className="text-sm text-ds-text-secondary">Imagen guardada</p>
          ) : (
            <p className="text-sm">Arrastra la imagen aquí</p>
          )}
          <div className="flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              variante="outline"
              disabled={deshabilitado}
              aria-describedby={`${id}-ayuda${error ? ` ${id}-error` : ''}`}
              onClick={() => entrada.current?.click()}
            >
              <ImagePlus aria-hidden /> {tieneVistaPrevia ? 'Cambiar imagen' : 'Seleccionar imagen'}
            </Button>
            {(archivo || (imagenActual && error)) && (
              <Button
                type="button"
                variante="ghost"
                disabled={deshabilitado}
                onClick={() => onCambio({ archivo: null })}
              >
                {imagenActual ? 'Conservar imagen guardada' : 'Quitar archivo'}
              </Button>
            )}
          </div>
          <p id={`${id}-ayuda`} className="text-xs text-ds-text-secondary">
            {instrucciones}
          </p>
        </div>
      </div>
      {error && (
        <p id={`${id}-error`} role="alert" className="mt-1 text-xs text-ds-danger">
          {error}
        </p>
      )}
    </div>
  )
}
