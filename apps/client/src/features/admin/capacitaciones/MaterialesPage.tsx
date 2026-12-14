import { useCallback, useEffect, useRef, useState } from 'react'
import {
  CheckCircle2,
  FileText,
  LoaderCircle,
  MonitorSmartphone,
  Pause,
  RefreshCw,
  UploadCloud,
} from 'lucide-react'
import type { MaterialDto, MaterialesDto } from '@apollo/shared/src/dtos/material.dto'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { hashesArchivo, materialApi, reintentar, subirPartes } from './subidaMaterial'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import { formatoTamano } from '../../../shared/lib/tamano'

const nombres = {
  INICIANDO: 'Preparando carga',
  SUBIENDO: 'Subida pendiente',
  COMPLETANDO: 'Finalizando subida',
  PROCESANDO: 'Procesando',
  LISTO: 'Listo',
  ERROR: 'Error',
  CANCELADO: 'Cancelado',
}
export function MaterialesPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'SUPERVISOR' || sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const base = `/api/capacitaciones/${cursoId}/materiales`
  const [data, setData] = useState<MaterialesDto | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [seleccionado, setSeleccionado] = useState<File | null>(null)
  const [reanudar, setReanudar] = useState<MaterialDto | null>(null)
  const [progreso, setProgreso] = useState({ porcentaje: 0, texto: '', bytes: 0 })
  const control = useRef<AbortController | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const montado = useRef(true)
  const clienteId = useRef<string>(crypto.randomUUID())
  const refrescar = useCallback(async () => {
    try {
      const r = await materialApi<MaterialesDto>(base)
      if (montado.current) setData(r)
    } catch (e) {
      if (montado.current)
        setError(e instanceof Error ? e.message : 'No se pudo consultar el material.')
    }
  }, [base])
  useEffect(() => {
    montado.current = true
    if (!permitido) return
    void refrescar()
    const timer = setInterval(() => {
      void refrescar()
    }, 5000)
    return () => {
      montado.current = false
      clearInterval(timer)
      control.current?.abort()
    }
  }, [permitido, refrescar])
  useEffect(() => {
    if (!ocupado) return
    const avisar = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', avisar)
    return () => window.removeEventListener('beforeunload', avisar)
  }, [ocupado])
  const editable = data && ['DRAFT', 'OBSERVED'].includes(data.capacitacion.estado)

  function elegir(file: File | undefined) {
    if (!file || !data || ocupado) return
    setError('')
    setAviso('')
    setSeleccionado(null)
    if (!/\.(pptx?|pdf|mp4|mov)$/i.test(file.name)) {
      setError('Selecciona un archivo PPT, PPTX, PDF, MP4 o MOV.')
      return
    }
    if (file.size === 0 || file.size > data.maxArchivoBytes) {
      setError(
        `El archivo debe tener contenido y no superar ${formatoTamano(data.maxArchivoBytes)} (${data.maxArchivoBytes.toLocaleString('es-PE')} bytes).`,
      )
      return
    }
    setSeleccionado(file)
    clienteId.current = reanudar?.clienteId ?? crypto.randomUUID()
  }
  async function subir() {
    if (!seleccionado || !data || control.current || !editable) return
    const abort = new AbortController()
    control.current = abort
    setOcupado(true)
    setError('')
    setAviso('')
    try {
      const hashes = await hashesArchivo(
        seleccionado,
        data.parteBytes,
        abort.signal,
        (porcentaje) =>
          setProgreso({
            porcentaje: 0,
            texto: `Verificación local: ${porcentaje} %. Todavía no se han enviado datos.`,
            bytes: 0,
          }),
      )
      if (
        reanudar &&
        (seleccionado.size !== reanudar.bytes ||
          seleccionado.name !== reanudar.nombre ||
          JSON.stringify(hashes) !== JSON.stringify(reanudar.hashes))
      )
        throw new Error(
          'El archivo no coincide con la carga pendiente. Selecciona el archivo original.',
        )
      const material = await reintentar(
        () =>
          materialApi<MaterialDto>(
            base,
            'POST',
            {
              clienteId: clienteId.current,
              nombre: seleccionado.name,
              bytes: seleccionado.size,
              hashes,
            },
            abort.signal,
          ),
        abort.signal,
        () => setProgreso((p) => ({ ...p, texto: 'Esperando conexión para iniciar' })),
      )
      if (montado.current) setReanudar(material)
      await subirPartes(
        base,
        material,
        seleccionado,
        data.parteBytes,
        abort.signal,
        (bytes, texto) => {
          if (montado.current)
            setProgreso({
              bytes,
              texto,
              porcentaje: Math.min(100, Math.floor((bytes / seleccionado.size) * 100)),
            })
        },
      )
      if (montado.current) {
        setAviso('Archivo recibido. El resultado de la verificación aparecerá en la lista.')
        setSeleccionado(null)
        setReanudar(null)
        clienteId.current = crypto.randomUUID()
      }
    } catch (e) {
      if (montado.current) {
        if (abort.signal.aborted)
          setAviso('Subida pausada. Las partes confirmadas se conservan; puedes reanudarla.')
        else setError(e instanceof Error ? e.message : 'No se pudo subir el archivo.')
      }
    } finally {
      control.current = null
      if (montado.current) {
        setOcupado(false)
        await refrescar()
      }
    }
  }
  async function accion(
    m: MaterialDto,
    accion: 'cancelar' | 'reintentar' | 'reintentar-render' | 'reintentar-transcripcion',
  ) {
    setError('')
    try {
      await materialApi(`${base}/${m.id}/${accion}`, 'POST')
      await refrescar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo completar la acción.')
    }
  }
  if (!permitido)
    return (
      <main className="ds-app p-8">
        <Alerta>No tienes permiso para gestionar materiales.</Alerta>
        <a href="/login">Iniciar sesión</a>
      </main>
    )
  return (
    <AdminLayout
      rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
      modulo="Material de capacitación"
    >
      <CabeceraCapacitacion
        rol={sesion.role as 'SUPERVISOR' | 'ADMINISTRADOR_EMPRESA'}
        cursoId={cursoId}
        actual="materiales"
        titulo={data?.capacitacion.titulo ?? 'Material de capacitación'}
        descripcion="Carga el material que servirá de base para tu capacitación. Un archivo listo no implica que el curso esté aprobado."
      />
      {error && <Alerta>{error}</Alerta>}
      {aviso && (
        <p
          role="status"
          className="rounded-ds-control bg-ds-accent-subtle p-4 text-sm text-ds-accent"
        >
          {aviso}
        </p>
      )}
      {!data ? (
        <Button
          variante="secondary"
          onClick={() => {
            setError('')
            void refrescar()
          }}
        >
          Cargar materiales
        </Button>
      ) : (
        <>
          <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,2fr)_minmax(260px,1fr)]">
            <section className="rounded-ds-card bg-ds-surface p-6">
              <h2 className="text-lg font-semibold text-ds-text">Material de capacitación</h2>
              {!editable ? (
                <p className="mt-4 text-sm text-ds-text-secondary">
                  El material está bloqueado mientras la capacitación está en revisión o aprobada.
                </p>
              ) : (
                <>
                  <input
                    ref={entrada}
                    type="file"
                    className="sr-only"
                    id="archivo-material"
                    accept=".ppt,.pptx,.pdf,.mp4,.mov"
                    disabled={ocupado}
                    onChange={(e) => {
                      elegir(e.target.files?.[0])
                      e.target.value = ''
                    }}
                  />
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      elegir(e.dataTransfer.files[0])
                    }}
                    className="mt-5 rounded-ds-card border-2 border-dashed border-ds-input-border bg-ds-bg px-5 py-8 text-center"
                  >
                    <UploadCloud aria-hidden className="mx-auto mb-3 size-9 text-ds-accent" />
                    <p className="font-medium text-ds-text">
                      {reanudar
                        ? `Selecciona el original: ${reanudar.nombre}`
                        : 'Arrastra tu material aquí'}
                    </p>
                    <p className="mt-2 text-sm text-ds-text-secondary">
                      PPT, PPTX, PDF, MP4 o MOV · Máximo {formatoTamano(data.maxArchivoBytes)}
                    </p>
                    <Button
                      variante="outline"
                      className="mt-4"
                      disabled={ocupado}
                      onClick={() => entrada.current?.click()}
                    >
                      Seleccionar archivo
                    </Button>
                  </div>
                  {seleccionado && (
                    <div className="mt-5">
                      <p className="break-all text-sm font-medium text-ds-text">
                        {seleccionado.name}{' '}
                        <span className="font-normal text-ds-text-secondary">
                          · {formatoTamano(seleccionado.size)}
                        </span>
                      </p>
                      {ocupado && (
                        <div className="mt-4" aria-live="polite">
                          <div className="mb-2 flex justify-between gap-3 text-sm text-ds-text-secondary">
                            <span>{progreso.texto}</span>
                            <span>{progreso.porcentaje}%</span>
                          </div>
                          <progress
                            className="h-2 w-full accent-ds-primary"
                            value={progreso.porcentaje}
                            max={100}
                            aria-label={progreso.texto}
                          />
                          <p className="mt-1 text-xs text-ds-text-secondary">
                            {formatoTamano(progreso.bytes)} de {formatoTamano(seleccionado.size)}
                          </p>
                        </div>
                      )}
                      <div className="mt-4 flex flex-wrap gap-3">
                        {ocupado ? (
                          <Button variante="secondary" onClick={() => control.current?.abort()}>
                            <Pause />
                            Pausar
                          </Button>
                        ) : (
                          <>
                            <Button onClick={() => void subir()}>
                              <UploadCloud />
                              {reanudar ? 'Reanudar subida' : 'Iniciar subida'}
                            </Button>
                            <Button
                              variante="ghost"
                              onClick={() => {
                                setSeleccionado(null)
                                setReanudar(null)
                              }}
                            >
                              Quitar selección
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </section>
            <aside className="rounded-ds-card bg-ds-surface p-6 text-sm">
              <h2 className="font-semibold text-ds-text">De archivo a material listo</h2>
              <ol className="mt-5 space-y-4 text-ds-text-secondary">
                <li>
                  <strong className="text-ds-text">1. Sube tu archivo.</strong> Verás el avance real
                  de la transferencia.
                </li>
                <li>
                  <strong className="text-ds-text">2. Verificamos el contenido.</strong> Comprobamos
                  el formato y extraemos sus datos básicos.
                </li>
                <li>
                  <strong className="text-ds-text">3. Consulta el resultado.</strong> Si existe un
                  problema, verás el motivo.
                </li>
              </ol>
              <p className="mt-6 rounded-ds-control bg-ds-accent-subtle p-3 text-ds-accent">
                Si se corta la conexión, las partes recibidas se conservan. Al cerrar esta página,
                selecciona el mismo archivo para reanudar.
              </p>
            </aside>
          </div>
          <section className="rounded-ds-card bg-ds-surface p-6">
            <div className="flex items-center justify-between gap-4">
              <h2 className="text-lg font-semibold text-ds-text">
                Archivos cargados{' '}
                <span className="text-sm font-normal text-ds-text-secondary">
                  ({data.materiales.length})
                </span>
              </h2>
              <Button
                variante="ghost"
                onClick={() => void refrescar()}
                aria-label="Actualizar materiales"
              >
                <RefreshCw />
              </Button>
            </div>
            {!data.materiales.length ? (
              <p className="py-8 text-center text-sm text-ds-text-secondary">
                Todavía no has cargado material para esta capacitación.
              </p>
            ) : (
              <ul className="mt-4 divide-y divide-ds-border">
                {data.materiales.map((m) => (
                  <li key={m.id} className="flex flex-wrap items-start gap-3 py-4">
                    {m.estado === 'LISTO' ? (
                      <CheckCircle2 aria-hidden className="mt-1 size-5 text-ds-accent" />
                    ) : (
                      <FileText aria-hidden className="mt-1 size-5 text-ds-text-secondary" />
                    )}
                    <div className="min-w-0 flex-1">
                      <p className="break-all text-sm font-medium text-ds-text">{m.nombre}</p>
                      <p className="mt-1 text-xs text-ds-text-secondary">
                        {formatoTamano(m.bytes)}
                        {m.metadatos?.paginas ? ` · ${m.metadatos.paginas} páginas` : ''}
                        {m.metadatos?.diapositivas
                          ? ` · ${m.metadatos.diapositivas} diapositivas`
                          : ''}
                        {m.metadatos?.duracionSegundos
                          ? ` · ${Math.ceil(Number(m.metadatos.duracionSegundos) / 60)} min`
                          : ''}
                      </p>
                      {m.motivo && <p className="mt-2 text-sm text-ds-danger">{m.motivo}</p>}
                      <EstadoRender m={m} />
                      <EstadoTranscripcion m={m} />
                      {m.renderEstado === 'ERROR' && !ocupado && (
                        <Button
                          variante="outline"
                          className="mt-2 h-8 px-3 text-[13px]"
                          onClick={() => void accion(m, 'reintentar-render')}
                        >
                          <RefreshCw />
                          Reintentar diapositivas
                        </Button>
                      )}
                      {m.transcripcionEstado === 'ERROR' &&
                        m.transcripcionReintentable &&
                        editable &&
                        !ocupado && (
                          <Button
                            variante="outline"
                            className="mt-2 h-8 px-3 text-[13px]"
                            onClick={() => void accion(m, 'reintentar-transcripcion')}
                          >
                            <RefreshCw />
                            Reintentar transcripción
                          </Button>
                        )}
                    </div>
                    <span
                      className={`rounded-ds-control px-2 py-1 text-xs ${m.estado === 'ERROR' ? 'bg-ds-danger-bg text-ds-danger' : 'bg-ds-accent-subtle text-ds-accent'}`}
                    >
                      {nombres[m.estado]}
                    </span>
                    {editable && !ocupado && (
                      <div className="flex gap-2">
                        {['INICIANDO', 'SUBIENDO'].includes(m.estado) && (
                          <Button
                            variante="outline"
                            onClick={() => {
                              setReanudar(m)
                              setSeleccionado(null)
                              entrada.current?.click()
                            }}
                          >
                            Reanudar
                          </Button>
                        )}
                        {m.estado === 'SUBIENDO' && (
                          <Button variante="ghost" onClick={() => void accion(m, 'cancelar')}>
                            Cancelar
                          </Button>
                        )}
                        {m.estado === 'ERROR' && (
                          <Button variante="outline" onClick={() => void accion(m, 'reintentar')}>
                            Reintentar verificación
                          </Button>
                        )}
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </AdminLayout>
  )
}

/** HU-20: estado de la conversión a imágenes por diapositiva (PDF, PPT y PPTX). */
function EstadoRender({ m }: { m: MaterialDto }) {
  if (m.estado !== 'LISTO' || m.renderEstado === 'NO_APLICA') return null
  if (m.renderEstado === 'LISTO')
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ds-active">
        <MonitorSmartphone className="size-3.5" aria-hidden />
        Diapositivas listas para celular y PC
      </p>
    )
  if (m.renderEstado === 'ERROR')
    return (
      <p className="mt-1.5 text-xs text-ds-danger">
        No se pudieron preparar las diapositivas: {m.renderMotivo}
      </p>
    )
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ds-text-secondary">
      <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
      Preparando las diapositivas para celular y PC…
    </p>
  )
}

/** HT-13: estado de la transcripción automática por Amazon Transcribe. */
function EstadoTranscripcion({ m }: { m: MaterialDto }) {
  if (
    m.estado !== 'LISTO' ||
    !['mp4', 'mov'].includes(m.extension.toLowerCase()) ||
    m.transcripcionEstado === 'NO_APLICA'
  )
    return null
  if (m.transcripcionEstado === 'LISTO')
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ds-active">
        <CheckCircle2 className="size-3.5" aria-hidden />
        Transcripción lista para generar cápsulas
      </p>
    )
  if (m.transcripcionEstado === 'ERROR')
    return (
      <p className="mt-1.5 text-xs text-ds-danger">
        No se pudo transcribir el video: {m.transcripcionMotivo}
      </p>
    )
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ds-text-secondary">
      <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
      Transcribiendo el video en español…
    </p>
  )
}
