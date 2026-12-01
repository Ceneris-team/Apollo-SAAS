import { useEffect, useRef, useState } from 'react'
import { CloudUpload, File as FileIcon, Pause, Upload } from 'lucide-react'
import { MAX_UPLOAD_BYTES } from '@apollo/shared/src/dtos/upload.dto'
import { AdminLayout } from '../../shared/components/layout/AdminLayout'
import { Button } from '../../shared/components/ui/Button'
import { Alerta } from '../../shared/components/ui/Field'
import { PageHeader } from '../../shared/components/ui/DataDisplay'
import { subirArchivoResumible, type ProgresoSubida } from './uploadResumible'

type Estado = 'inactivo' | 'subiendo' | 'pausado' | 'error' | 'completado'

const formatoBytes = (bytes: number) => {
  if (bytes < 1024) return `${bytes} B`
  const unidades = ['KB', 'MB', 'GB', 'TB']
  let valor = bytes / 1024
  let indice = 0
  while (valor >= 1024 && indice < unidades.length - 1) {
    valor /= 1024
    indice += 1
  }
  return `${valor.toFixed(1)} ${unidades[indice]}`
}

export function UploadsPage() {
  const [archivo, setArchivo] = useState<File | null>(null)
  const [estado, setEstado] = useState<Estado>('inactivo')
  const [progreso, setProgreso] = useState<ProgresoSubida | null>(null)
  const [mensaje, setMensaje] = useState<string | null>(null)
  const controlador = useRef<AbortController | null>(null)

  useEffect(() => () => controlador.current?.abort(), [])

  async function iniciar() {
    if (!archivo) return
    const nuevoControlador = new AbortController()
    controlador.current = nuevoControlador
    setEstado('subiendo')
    setMensaje(null)
    try {
      const resultado = await subirArchivoResumible(
        archivo,
        nuevoControlador.signal,
        setProgreso,
        setMensaje,
      )
      setEstado('completado')
      setMensaje(
        resultado.yaEstabaCompleta
          ? 'Este archivo ya se había cargado correctamente.'
          : 'El archivo se guardó en S3.',
      )
    } catch (error) {
      if (
        nuevoControlador.signal.aborted ||
        (error instanceof DOMException && error.name === 'AbortError')
      ) {
        setEstado('pausado')
        setMensaje('Carga pausada. Selecciona el mismo archivo y pulsa “Reanudar” para continuar.')
      } else {
        setEstado('error')
        setMensaje(error instanceof Error ? error.message : 'No se pudo completar la carga.')
      }
    } finally {
      if (controlador.current === nuevoControlador) controlador.current = null
    }
  }

  const porcentaje =
    progreso && progreso.bytesTotales > 0
      ? Math.floor((progreso.bytesSubidos / progreso.bytesTotales) * 100)
      : 0

  return (
    <AdminLayout rol="ADMINISTRADOR_EMPRESA" modulo="Archivos">
      <PageHeader
        titulo="Carga de archivos"
        descripcion="Sube archivos grandes directamente a almacenamiento, con reanudación si se interrumpe la conexión."
      />

      <section
        className="flex max-w-3xl flex-col gap-5 rounded-ds-card border border-ds-border bg-ds-surface p-5 shadow-ds-card sm:p-7"
        aria-labelledby="subida-titulo"
      >
        <div className="flex items-start gap-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-ds-control bg-ds-accent-subtle text-ds-accent">
            <CloudUpload aria-hidden />
          </span>
          <div>
            <h2 id="subida-titulo" className="font-semibold text-ds-text">
              Selecciona un archivo
            </h2>
            <p className="mt-1 text-[13px] leading-relaxed text-ds-text-secondary">
              Máximo 10 GiB. La carga va directamente del navegador a S3 en partes de 64 MiB. Si
              cierras o recargas esta página, vuelve a elegir el mismo archivo para reanudarla.
            </p>
          </div>
        </div>

        <label htmlFor="archivo-s3" className="sr-only">
          Archivo para subir
        </label>
        <input
          id="archivo-s3"
          type="file"
          disabled={estado === 'subiendo'}
          onChange={(evento) => {
            setArchivo(evento.target.files?.[0] ?? null)
            setEstado('inactivo')
            setProgreso(null)
            setMensaje(null)
          }}
          className="block w-full cursor-pointer rounded-ds-control border border-ds-border bg-ds-surface px-3 py-2 text-[13px] text-ds-text file:mr-3 file:rounded-ds-control file:border-0 file:bg-ds-accent-subtle file:px-3 file:py-2 file:font-medium file:text-ds-accent"
        />

        {archivo && (
          <div className="flex min-w-0 items-center gap-3 rounded-ds-control bg-ds-input p-3">
            <FileIcon aria-hidden className="size-5 shrink-0 text-ds-text-secondary" />
            <span
              className="min-w-0 flex-1 truncate text-[13px] font-medium text-ds-text"
              title={archivo.name}
            >
              {archivo.name}
            </span>
            <span className="shrink-0 text-[12px] text-ds-text-secondary">
              {formatoBytes(archivo.size)}
            </span>
          </div>
        )}

        {progreso && (
          <div className="flex flex-col gap-2">
            <div className="flex justify-between gap-3 text-[12px] text-ds-text-secondary">
              <span>
                {formatoBytes(progreso.bytesSubidos)} de {formatoBytes(progreso.bytesTotales)}
              </span>
              <span>
                {progreso.partesCompletadas}/{progreso.cantidadPartes} partes · {porcentaje}%
              </span>
            </div>
            <progress
              aria-label="Progreso de carga"
              value={progreso.bytesSubidos}
              max={progreso.bytesTotales}
              className="h-2 w-full accent-ds-accent"
            />
          </div>
        )}

        {mensaje &&
          (estado === 'error' ? (
            <Alerta>{mensaje}</Alerta>
          ) : (
            <p role="status" className="text-[13px] text-ds-text-secondary">
              {mensaje}
            </p>
          ))}

        <div className="flex flex-wrap gap-3">
          {estado === 'subiendo' ? (
            <Button variante="outline" onClick={() => controlador.current?.abort()}>
              <Pause aria-hidden />
              Pausar
            </Button>
          ) : (
            <Button
              onClick={() => void iniciar()}
              disabled={!archivo || archivo.size > MAX_UPLOAD_BYTES || estado === 'completado'}
            >
              {estado === 'pausado' || estado === 'error' ? (
                <Upload aria-hidden />
              ) : (
                <CloudUpload aria-hidden />
              )}
              {estado === 'pausado'
                ? 'Reanudar'
                : estado === 'error'
                  ? 'Reintentar'
                  : 'Subir archivo'}
            </Button>
          )}
        </div>

        {archivo && archivo.size > MAX_UPLOAD_BYTES && (
          <Alerta>El archivo supera el límite de 10 GiB.</Alerta>
        )}
      </section>
    </AdminLayout>
  )
}
