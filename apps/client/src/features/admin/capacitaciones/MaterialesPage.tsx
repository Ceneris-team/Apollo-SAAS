import { useCallback, useEffect, useRef, useState } from 'react'
import { notify } from '../../../shared/lib/toast'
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
import type { PaqueteCapacitacionIa } from '@apollo/schemas'
import { AdminLayout } from '../../../shared/components/layout/AdminLayout'
import { Button } from '../../../shared/components/ui/Button'
import { Alerta } from '../../../shared/components/ui/Field'
import { obtenerUsuarioSesion } from '../../../shared/lib/sesion'
import { mensajeDeFallo } from '../../../shared/lib/respuestaApi'
import { hashesArchivo, materialApi, reintentar, subirPartes } from './subidaMaterial'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import { cantidad, formatoTamano } from '../../../shared/lib/tamano'
import { cn } from '../../../shared/lib/cn'

const nombres = {
  INICIANDO: 'Preparando carga',
  SUBIENDO: 'Subida pendiente',
  COMPLETANDO: 'Finalizando subida',
  PROCESANDO: 'Procesando',
  LISTO: 'Listo',
  ERROR: 'Error',
  CANCELADO: 'Cancelado',
}
type EstadoPaqueteIa = {
  id?: string
  modo?: 'PREGUNTAS' | 'CAPSULAS'
  estado: 'NO_INICIADA' | 'PENDIENTE' | 'PROCESANDO' | 'COMPLETADO' | 'REVISION_MANUAL' | 'ERROR'
  motivo?: string | null
  resultado?: PaqueteCapacitacionIa
}
export function MaterialesPage({ cursoId }: { cursoId: string }) {
  const sesion = obtenerUsuarioSesion()
  const permitido = sesion?.role === 'SUPERVISOR' || sesion?.role === 'ADMINISTRADOR_EMPRESA'
  const base = `/api/capacitaciones/${cursoId}/materiales`
  const [data, setData] = useState<MaterialesDto | null>(null)
  const [paqueteIa, setPaqueteIa] = useState<EstadoPaqueteIa>({ estado: 'NO_INICIADA' })
  const [error, setError] = useState('')
  const [falloConsulta, setFalloConsulta] = useState<{ mensaje: string; deRed: boolean } | null>(
    null,
  )
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [iniciandoPaquete, setIniciandoPaquete] = useState(false)
  const [seleccionado, setSeleccionado] = useState<File | null>(null)
  const [reanudar, setReanudar] = useState<MaterialDto | null>(null)
  const [progreso, setProgreso] = useState({ porcentaje: 0, texto: '', bytes: 0 })
  const control = useRef<AbortController | null>(null)
  const entrada = useRef<HTMLInputElement>(null)
  const montado = useRef(true)
  const clienteId = useRef<string>(crypto.randomUUID())
  const consultas = useRef({ iniciada: 0, aplicada: 0 })
  const refrescar = useCallback(async () => {
    const estado = consultas.current
    const consulta = ++estado.iniciada
    function aplicarResultado() {
      if (!montado.current || consulta <= estado.aplicada) return false
      estado.aplicada = consulta
      return true
    }

    try {
      const [r, paquete] = await Promise.all([
        materialApi<MaterialesDto>(base),
        materialApi<EstadoPaqueteIa>(`/api/capacitaciones/${cursoId}/paquete-ia`),
      ])
      if (aplicarResultado()) {
        setData(r)
        setPaqueteIa(paquete)
        setFalloConsulta((actual) => (actual?.deRed ? null : actual))
      }
    } catch (e) {
      if (aplicarResultado())
        setFalloConsulta({
          mensaje: mensajeDeFallo(e, 'No se pudo consultar el material.'),
          deRed: e instanceof TypeError,
        })
    }
  }, [base, cursoId])
  useEffect(() => {
    montado.current = true
    if (!permitido) return
    const estado = consultas.current
    void refrescar()
    const timer = setInterval(() => {
      void refrescar()
    }, 5000)
    return () => {
      montado.current = false
      estado.aplicada = estado.iniciada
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
  const materialesListos =
    !!data?.materiales.length &&
    data.materiales.every(
      (m) =>
        m.estado === 'LISTO' &&
        (['pdf', 'ppt', 'pptx'].includes(m.extension.toLowerCase())
          ? m.renderEstado === 'LISTO'
          : m.transcripcionEstado === 'LISTO'),
    )
  const generacionActiva = ['PENDIENTE', 'PROCESANDO'].includes(paqueteIa.estado)

  async function generarPaquete() {
    if (iniciandoPaquete || generacionActiva) return
    setError('')
    setIniciandoPaquete(true)
    try {
      const estado = await materialApi<EstadoPaqueteIa>(
        `/api/capacitaciones/${cursoId}/paquete-ia`,
        'POST',
      )
      setPaqueteIa(estado)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo iniciar la generación.')
    } finally {
      setIniciandoPaquete(false)
    }
  }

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
        notify.success('Archivo recibido', 'El resultado de la verificación aparecerá en la lista.')
        setSeleccionado(null)
        setReanudar(null)
        clienteId.current = crypto.randomUUID()
      }
    } catch (e) {
      if (montado.current) {
        if (abort.signal.aborted)
          setAviso('Subida pausada. Las partes confirmadas se conservan; puedes reanudarla.')
        else {
          const detalle = e instanceof Error ? e.message : 'No se pudo subir el archivo.'
          setError(detalle)
          notify.error('No se pudo subir el archivo', { message: detalle })
        }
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
    accion:
      | 'cancelar'
      | 'reintentar'
      | 'reintentar-render'
      | 'reintentar-transcripcion'
      | 'reintentar-video',
  ) {
    setError('')
    try {
      await materialApi(`${base}/${m.id}/${accion}`, 'POST')
      await refrescar()
      notify.success(accion === 'cancelar' ? 'Carga cancelada' : 'Procesamiento solicitado')
    } catch (e) {
      const detalle = e instanceof Error ? e.message : 'No se pudo completar la acción.'
      setError(detalle)
      notify.error('No se pudo actualizar el material', { message: detalle })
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
        estado={data?.capacitacion.estado}
        editable={data ? Boolean(editable) : undefined}
        titulo={data?.capacitacion.titulo ?? 'Material de capacitación'}
        descripcion="Carga el material que servirá de base para tu capacitación. Un archivo listo no implica que el curso esté aprobado."
      />
      {error && <Alerta>{error}</Alerta>}
      {falloConsulta && <Alerta>{falloConsulta.mensaje}</Alerta>}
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
                  Puedes consultar los archivos existentes.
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
                        {m.metadatos?.paginas
                          ? ` · ${cantidad(Number(m.metadatos.paginas), 'página')}`
                          : ''}
                        {m.metadatos?.diapositivas
                          ? ` · ${cantidad(Number(m.metadatos.diapositivas), 'diapositiva')}`
                          : ''}
                        {m.metadatos?.duracionSegundos
                          ? ` · ${Math.ceil(Number(m.metadatos.duracionSegundos) / 60)} min`
                          : ''}
                      </p>
                      {m.motivo && <p className="mt-2 text-sm text-ds-danger">{m.motivo}</p>}
                      <EstadoRender m={m} />
                      <EstadoTranscripcion m={m} />
                      <EstadoVideo m={m} />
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
                      {/* DEF-184: render anterior a 5120 px; sin él no se puede ampliar en pantallas densas. */}
                      {m.renderReprocesable && !ocupado && (
                        <Button
                          variante="outline"
                          className="mt-2 h-8 px-3 text-[13px]"
                          onClick={() => void accion(m, 'reintentar-render')}
                        >
                          <RefreshCw />
                          Volver a generar en alta resolución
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
                      {m.videoEstado === 'ERROR' && editable && !ocupado && (
                        <Button
                          variante="outline"
                          className="mt-2 h-8 px-3 text-[13px]"
                          onClick={() => void accion(m, 'reintentar-video')}
                        >
                          <RefreshCw />
                          Reintentar video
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
          <section
            className="rounded-ds-card border border-ds-border bg-ds-surface p-6"
            aria-labelledby="paquete-ia-heading"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 id="paquete-ia-heading" className="text-lg font-semibold text-ds-text">
                  Paquete de capacitación con IA
                </h2>
                <p className="mt-1 text-sm text-ds-text-secondary">
                  Genera un borrador con resumen, cápsulas, preguntas, escenarios y juegos sugeridos
                  a partir del texto de tus materiales.
                </p>
              </div>
              {editable &&
                !paqueteIa.modo &&
                paqueteIa.estado !== 'COMPLETADO' &&
                paqueteIa.estado !== 'REVISION_MANUAL' && (
                  <Button
                    disabled={!materialesListos || ocupado || generacionActiva || iniciandoPaquete}
                    onClick={() => void generarPaquete()}
                  >
                    {generacionActiva || iniciandoPaquete ? (
                      <>
                        <LoaderCircle className="animate-spin" />
                        Generando…
                      </>
                    ) : (
                      'Generar con IA'
                    )}
                  </Button>
                )}
            </div>
            {editable && (
              <div className="mt-3 flex flex-wrap gap-3 text-sm">
                <a
                  className="text-ds-accent underline"
                  href={`/${sesion?.role === 'SUPERVISOR' ? 'supervisor' : 'admin'}/capacitaciones/${cursoId}/preguntas`}
                >
                  Añadir preguntas con IA
                </a>
                <a
                  className="text-ds-accent underline"
                  href={`/${sesion?.role === 'SUPERVISOR' ? 'supervisor' : 'admin'}/capacitaciones/${cursoId}/capsulas`}
                >
                  Añadir cápsulas con IA
                </a>
              </div>
            )}
            {paqueteIa.estado === 'NO_INICIADA' && (
              <p className="mt-4 text-sm text-ds-text-secondary">
                {materialesListos
                  ? 'El material está listo. Puedes iniciar la generación.'
                  : 'Completa el procesamiento de todos los archivos antes de generar.'}
              </p>
            )}
            {paqueteIa.estado === 'PENDIENTE' && (
              <p role="status" className="mt-4 text-sm text-ds-text-secondary">
                Generación en cola. El contenido aparecerá aquí cuando esté listo.
              </p>
            )}
            {paqueteIa.estado === 'PROCESANDO' && (
              <p
                role="status"
                className="mt-4 flex items-center gap-2 text-sm text-ds-text-secondary"
              >
                <LoaderCircle className="size-4 animate-spin" aria-hidden />
                Generando el borrador en segundo plano…
              </p>
            )}
            {paqueteIa.estado === 'ERROR' && (
              <div className="mt-4">
                <Alerta>
                  {paqueteIa.motivo ?? 'La generación falló. Puedes volver a intentarlo.'}
                </Alerta>
                {editable && !paqueteIa.modo && (
                  <Button
                    className="mt-3"
                    variante="outline"
                    disabled={!materialesListos || ocupado}
                    onClick={() => void generarPaquete()}
                  >
                    <RefreshCw />
                    Reintentar generación
                  </Button>
                )}
              </div>
            )}
            {paqueteIa.estado === 'REVISION_MANUAL' && (
              <div className="mt-4">
                <Alerta>
                  La IA devolvió un formato inválido después de un reintento. Se requiere revisión
                  manual. {paqueteIa.motivo}
                </Alerta>
                {editable && (
                  <Button
                    className="mt-3"
                    variante="outline"
                    disabled={!materialesListos || ocupado}
                    onClick={() => void generarPaquete()}
                  >
                    <RefreshCw />
                    Reintentar generación
                  </Button>
                )}
              </div>
            )}
            {paqueteIa.estado === 'COMPLETADO' && paqueteIa.resultado && (
              <div className="mt-5 space-y-4">
                <p
                  role="status"
                  className="rounded-ds-control bg-ds-accent-subtle p-3 text-sm text-ds-accent"
                >
                  Borrador listo para revisión; todavía no está publicado.
                </p>
                <p className="text-sm text-ds-text">{paqueteIa.resultado.resumen}</p>
                <section>
                  <h3 className="font-semibold text-ds-text">
                    {paqueteIa.modo === 'PREGUNTAS'
                      ? 'Preguntas nuevas agrupadas por material fuente'
                      : `Cápsulas y preguntas (${paqueteIa.resultado.capsulas.length})`}
                  </h3>
                  <div className="mt-3 space-y-3">
                    {paqueteIa.resultado.capsulas.map((capsula) => (
                      <article
                        key={`${capsula.materialId}-${capsula.titulo}`}
                        className="rounded-ds-control border border-ds-border p-4"
                      >
                        <h4 className="font-medium text-ds-text">{capsula.titulo}</h4>
                        <p className="mt-1 text-sm text-ds-text-secondary">{capsula.resumen}</p>
                        <p className="mt-1 text-xs text-ds-text-secondary">
                          Material:{' '}
                          {data.materiales.find((m) => m.id === capsula.materialId)?.nombre ??
                            capsula.materialId}
                          {capsula.video &&
                            ` · Video ${capsula.video.inicioSeg}s–${capsula.video.finSeg}s`}
                          {capsula.diapositivas &&
                            ` · Diapositivas ${capsula.diapositivas.desde}–${capsula.diapositivas.hasta}`}
                        </p>
                        <ul className="mt-3 space-y-3">
                          {capsula.preguntas.map((pregunta) => (
                            <li key={pregunta.id} className="text-sm text-ds-text">
                              <p className="font-medium">
                                {pregunta.questionText}
                                {pregunta.videoSecond !== undefined &&
                                  ` (${pregunta.videoSecond}s)`}
                              </p>
                              <ul className="mt-1 list-inside list-disc text-ds-text-secondary">
                                {pregunta.options.map((opcion) => (
                                  <li key={opcion.id}>
                                    {opcion.text}
                                    {pregunta.correctOptionIds.includes(opcion.id) &&
                                      ' (respuesta correcta)'}
                                  </li>
                                ))}
                              </ul>
                              <p className="mt-1 text-ds-text-secondary">
                                Explicación: {pregunta.explanation}
                              </p>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                </section>
                <section>
                  <h3 className="font-semibold text-ds-text">
                    Escenarios ({paqueteIa.resultado.escenarios.length})
                  </h3>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {paqueteIa.resultado.escenarios.map((escenario, index) => (
                      <article
                        key={`${index}-${escenario.situacion}`}
                        className="rounded-ds-control border border-ds-border p-4"
                      >
                        <h4 className="font-medium text-ds-text">{escenario.situacion}</h4>
                        <ul className="mt-2 space-y-2 text-sm text-ds-text-secondary">
                          {escenario.opciones.map((opcion, opcionIndex) => (
                            <li key={`${opcionIndex}-${opcion.eleccion}`}>
                              <strong className="text-ds-text">{opcion.eleccion}</strong>
                              <span> — {opcion.consecuencia}</span>
                            </li>
                          ))}
                        </ul>
                      </article>
                    ))}
                  </div>
                </section>
                <section>
                  <h3 className="font-semibold text-ds-text">
                    Juegos sugeridos ({paqueteIa.resultado.juegos.length})
                  </h3>
                  <div className="mt-3 grid gap-3 md:grid-cols-2">
                    {paqueteIa.resultado.juegos.map((juego, index) => (
                      <article
                        key={`${index}-${juego.titulo}`}
                        className="rounded-ds-control border border-ds-border p-4"
                      >
                        <h4 className="font-medium text-ds-text">{juego.titulo}</h4>
                        <p className="mt-1 text-sm text-ds-text-secondary">{juego.descripcion}</p>
                        <ol className="mt-2 list-inside list-decimal space-y-1 text-sm text-ds-text-secondary">
                          {juego.pasos.map((paso, pasoIndex) => (
                            <li key={`${pasoIndex}-${paso.texto}`}>
                              {paso.texto} — {paso.explicacion}
                            </li>
                          ))}
                        </ol>
                      </article>
                    ))}
                  </div>
                </section>
              </div>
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
      <p
        className={cn(
          'mt-1.5 flex items-center gap-1.5 text-xs',
          m.renderReprocesable ? 'text-ds-text-secondary' : 'text-ds-active',
        )}
      >
        <MonitorSmartphone className="size-3.5" aria-hidden />
        {m.renderReprocesable
          ? 'Diapositivas listas; se generaron antes de la alta resolución y en pantallas de alta densidad no se pueden ampliar.'
          : 'Diapositivas listas para celular y PC'}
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

/** HT-12: estado de la conversión HLS con MediaConvert. */
function EstadoVideo({ m }: { m: MaterialDto }) {
  if (
    m.estado !== 'LISTO' ||
    !['mp4', 'mov'].includes(m.extension.toLowerCase()) ||
    m.videoEstado === 'NO_APLICA'
  )
    return null
  if (m.videoEstado === 'LISTO')
    return (
      <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ds-active">
        <CheckCircle2 className="size-3.5" aria-hidden />
        Video HLS listo en tres calidades
      </p>
    )
  if (m.videoEstado === 'ERROR')
    return (
      <p className="mt-1.5 text-xs text-ds-danger">
        No se pudo convertir el video: {m.videoMotivo}
      </p>
    )
  return (
    <p className="mt-1.5 flex items-center gap-1.5 text-xs text-ds-text-secondary">
      <LoaderCircle className="size-3.5 animate-spin" aria-hidden />
      Preparando el video HLS…
    </p>
  )
}
