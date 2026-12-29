import { useEffect, useRef, useState } from 'react'
import {
  ArrowLeft,
  BadgeCheck,
  Download,
  Printer,
  ScanLine,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { toDataURL } from 'qrcode'
import { GlobalWorkerOptions, getDocument, type RenderTask } from 'pdfjs-dist'
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { apiFetch, obtenerUsuarioSesion, seInicioRedireccionSesion } from '../../shared/lib/sesion'
import {
  CertificadoEnPreparacion,
  descargarCertificado,
  descargarCertificadoLocal,
  ImagenCertificadoNoDisponible,
  imprimirCertificado,
  obtenerPdfCertificado,
} from './descargarCertificado'
import { imprimirPdf } from './imprimirPdf'
import { useCelebrarCertificado } from './useCelebrarCertificado'
import { CargaCertificado } from './CargaCertificado'

GlobalWorkerOptions.workerSrc = workerUrl

type Firma = { nombre: string; cargo?: string | null; imagenUrl?: string }
type Certificado = { nombre: string; curso: string; fecha: string }
type Verificacion = Certificado & { estado: string }
export type Documento = Certificado & {
  pdfServidor?: boolean
  urlVerificacion?: string
  nota: number | null
  estado?: 'Reemplazado' | 'Vencido'
  firmas?: Firma[]
  tipoDocumento?: 'DNI' | 'CE' | null
  numeroDocumento?: string | null
  empresa?: string
}
type Consulta =
  | { resultado: Verificacion | Documento }
  | {
      error: 'no-encontrado' | 'conexion' | 'sesion'
    }
const notaLocal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })

/** D3: sin documento registrado se muestra «—», igual que en el PDF. */
function textoDocumento({ tipoDocumento, numeroDocumento }: Documento) {
  if (!numeroDocumento) return 'Documento: —'
  return `${tipoDocumento === 'CE' ? 'Carné de extranjería' : 'DNI'} ${numeroDocumento}`
}

function FirmasCertificado({ firmas, empresa }: { firmas: Firma[]; empresa?: string }) {
  return (
    <ul className="cert-firmas" aria-label="Firmas del certificado">
      {firmas.length === 0 ? (
        <li>
          <div className="cert-firma-marca">
            <ShieldCheck size={25} aria-hidden /> {empresa ?? 'Apollo'}
          </div>
          <span>Firma institucional</span>
        </li>
      ) : (
        firmas.map((firma, indice) => (
          <li key={`${firma.nombre}-${indice}`}>
            <div className="cert-firma-marca">
              {firma.imagenUrl && <img src={firma.imagenUrl} alt={`Firma de ${firma.nombre}`} />}
            </div>
            <strong>{firma.nombre}</strong>
            {firma.cargo && <span>{firma.cargo}</span>}
          </li>
        ))
      )}
    </ul>
  )
}

export function TarjetaCertificado({
  certificado,
  codigo,
  qr,
  tarjeta,
}: {
  certificado: Documento
  codigo: string
  qr: string
  tarjeta?: React.Ref<HTMLElement>
}) {
  const fecha = new Intl.DateTimeFormat('es-PE', {
    dateStyle: 'long',
    timeZone: 'America/Lima',
  }).format(new Date(certificado.fecha))
  return (
    <article ref={tarjeta} className="cert-documento">
      <p className="cert-marca">{certificado.empresa ?? 'Apollo'}</p>
      <BadgeCheck className="cert-sello" size={44} aria-hidden />
      <h1>Certificado de aprobación</h1>
      <p>Se otorga el presente certificado a</p>
      <h2>{certificado.nombre}</h2>
      <p>{textoDocumento(certificado)}</p>
      <p>por haber completado y aprobado la capacitación</p>
      <h3>{certificado.curso}</h3>
      <p className="cert-nota">
        Nota final{' '}
        <strong>
          {certificado.nota === null
            ? 'No registrada'
            : `${notaLocal.format(certificado.nota)} / 20`}
        </strong>
      </p>
      <p>Emitido el {fecha}</p>
      <footer>
        <div className="cert-codigo">
          {qr && <img src={qr} width={90} height={90} alt="QR de verificación del certificado" />}
          <p>Código de verificación</p>
          <code>{codigo}</code>
        </div>
        <FirmasCertificado firmas={certificado.firmas ?? []} empresa={certificado.empresa} />
      </footer>
    </article>
  )
}

function formularioCodigo(codigo: string) {
  return (
    <form className="cert-form" action="/certificados">
      <label htmlFor="cert-codigo">Código del certificado</label>
      <div>
        <input
          id="cert-codigo"
          name="codigo"
          defaultValue={codigo}
          required
          maxLength={100}
          autoComplete="off"
        />
        <button type="submit">
          <Search size={17} aria-hidden /> Verificar
        </button>
      </div>
    </form>
  )
}

/**
 * DEF-93: muestra el PDF real que generó el servidor (logo, colores, firmas y
 * QR incluidos) en vez de una reconstrucción HTML que no coincidía con el
 * archivo descargado y que se imprimía distinta.
 */
function VisorPdf({ url, codigo }: { url: string; codigo: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [estado, setEstado] = useState<'cargando' | 'listo' | 'error'>('cargando')

  useEffect(() => {
    let activo = true
    let tarea: RenderTask | undefined
    const carga = getDocument({ url, isEvalSupported: false })
    setEstado('cargando')
    void carga.promise
      .then(async (pdf) => {
        if (!activo) return
        const pagina = await pdf.getPage(1)
        if (!activo) return
        const canvas = canvasRef.current
        const contexto = canvas?.getContext('2d')
        if (!canvas || !contexto) throw new Error('No se pudo preparar el lienzo del certificado.')
        const base = pagina.getViewport({ scale: 1 })
        const viewport = pagina.getViewport({
          scale: Math.min(2, 1600 / Math.max(base.width, base.height)),
        })
        canvas.width = Math.ceil(viewport.width)
        canvas.height = Math.ceil(viewport.height)
        tarea = pagina.render({ canvasContext: contexto, viewport })
        await tarea.promise
        if (activo) setEstado('listo')
      })
      .catch((error: unknown) => {
        if (!activo) return
        if ((error as { name?: string })?.name !== 'RenderingCancelledException') setEstado('error')
      })
    return () => {
      activo = false
      tarea?.cancel()
      void carga.destroy().catch(() => {})
    }
  }, [url])

  if (estado === 'error')
    return (
      <p role="alert" className="cert-pdf-estado">
        No se pudo mostrar el certificado. Descárgalo para verlo completo.
      </p>
    )
  return (
    <>
      {estado === 'cargando' && (
        <p role="status" className="cert-pdf-estado">
          Cargando certificado…
        </p>
      )}
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Certificado de aprobación ${codigo}`}
        hidden={estado !== 'listo'}
        className="cert-pdf-lienzo"
      />
    </>
  )
}

function AvisoEstado({ estado }: { estado: Documento['estado'] }) {
  if (!estado) return null
  return (
    <p role="status" className="cert-acciones">
      {estado === 'Vencido'
        ? 'Este certificado venció. Se conserva como constancia de la aprobación anterior.'
        : 'Este certificado fue reemplazado. La versión vigente está disponible en Mis capacitaciones.'}
    </p>
  )
}

export default function CertificadoPage({
  codigo,
  documento,
}: {
  codigo: string
  documento: boolean
}) {
  const [consulta, setConsulta] = useState<Consulta>()
  const [reintento, setReintento] = useState(0)
  const [qr, setQr] = useState('')
  const [descargando, setDescargando] = useState(false)
  const [errorDescarga, setErrorDescarga] = useState('')
  const [pdfUrl, setPdfUrl] = useState('')
  const [estadoPdf, setEstadoPdf] = useState<'cargando' | 'listo' | 'error'>('cargando')
  const [errorPdf, setErrorPdf] = useState('')
  const [intentoPdf, setIntentoPdf] = useState(0)
  const tarjeta = useRef<HTMLElement>(null)
  const base = `/certificados/${encodeURIComponent(codigo)}`
  const volver = obtenerUsuarioSesion()?.role === 'TRABAJADOR' && (
    <nav aria-label="Navegación del trabajador" className="cert-acciones cert-volver">
      <a className="cert-enlace-accion" href="/trabajador/capacitaciones">
        <ArrowLeft size={17} aria-hidden /> Volver a mis capacitaciones
      </a>
    </nav>
  )

  useEffect(() => {
    if (!codigo) return
    const controller = new AbortController()
    const opciones = { signal: controller.signal }
    const consulta = documento
      ? apiFetch(`/api${base}/documento`, opciones, { redirigirSesion: false })
      : fetch(`/api${base}`, opciones)
    void consulta
      .then(async (respuesta) => {
        if (documento && seInicioRedireccionSesion(respuesta)) return
        if (respuesta.status === 404) return { error: 'no-encontrado' } as const
        if (documento && respuesta.status === 401) return { error: 'sesion' } as const
        if (!respuesta.ok) throw new Error('No se pudo consultar.')
        return { resultado: (await respuesta.json()) as Verificacion | Documento }
      })
      .then((datos) => {
        if (datos && !controller.signal.aborted) setConsulta(datos)
      })
      .catch(() => {
        if (!controller.signal.aborted) setConsulta({ error: 'conexion' })
      })
    return () => controller.abort()
  }, [codigo, base, documento, reintento])

  const valido = consulta && 'resultado' in consulta ? consulta.resultado : undefined
  const certificado = documento && valido && 'nota' in valido ? valido : undefined
  const urlQr = certificado?.urlVerificacion
  const exportacionLocal = certificado?.pdfServidor === false
  useCelebrarCertificado(certificado ? codigo : undefined)
  useEffect(() => {
    setQr('')
    // El QR solo hace falta para la tarjeta HTML de respaldo: el PDF del
    // servidor ya lo trae dibujado (DEF-93).
    if (!urlQr || !exportacionLocal) return
    let vigente = true
    void toDataURL(urlQr, { width: 240, margin: 2 })
      .then((imagen) => {
        if (vigente) setQr(imagen)
      })
      .catch(() => {
        if (vigente)
          setErrorDescarga('No se pudo generar el QR. Recarga la página para volver a intentar.')
      })
    return () => {
      vigente = false
    }
  }, [urlQr, exportacionLocal])

  // DEF-93: con el PDF del servidor disponible, la pantalla muestra ese archivo.
  const vistaPdf = Boolean(certificado) && !exportacionLocal
  useEffect(() => {
    if (!vistaPdf) return
    const controller = new AbortController()
    let objeto: string | undefined
    setPdfUrl('')
    setEstadoPdf('cargando')
    setErrorPdf('')
    void obtenerPdfCertificado(codigo, { signal: controller.signal })
      .then((archivo) => {
        if (controller.signal.aborted) return
        objeto = URL.createObjectURL(archivo)
        setPdfUrl(objeto)
        setEstadoPdf('listo')
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted || (error as { name?: string })?.name === 'AbortError') return
        setEstadoPdf('error')
        setErrorPdf(
          error instanceof CertificadoEnPreparacion
            ? error.message
            : 'No se pudo mostrar el certificado. Inténtalo de nuevo.',
        )
      })
    return () => {
      controller.abort()
      if (objeto) URL.revokeObjectURL(objeto)
    }
  }, [vistaPdf, codigo, intentoPdf])

  async function preparar(accion: 'descargar' | 'imprimir') {
    // En la vista del PDF del servidor no hay tarjeta que capturar (DEF-93).
    if (descargando || (!tarjeta.current && !vistaPdf)) return
    setDescargando(true)
    setErrorDescarga('')
    try {
      if (accion === 'imprimir' && tarjeta.current) await imprimirCertificado(tarjeta.current)
      else if (exportacionLocal && tarjeta.current)
        await descargarCertificadoLocal(tarjeta.current, codigo, 'PDF')
      else await descargarCertificado(codigo)
    } catch (error) {
      setErrorDescarga(
        error instanceof ImagenCertificadoNoDisponible || error instanceof CertificadoEnPreparacion
          ? error.message
          : accion === 'imprimir'
            ? 'No se pudo abrir la impresión. Descarga el PDF para imprimirlo.'
            : 'No se pudo descargar el certificado. Inténtalo de nuevo o usa Imprimir.',
      )
    } finally {
      setDescargando(false)
    }
  }

  if (codigo && !consulta) return <CargaCertificado documento={documento} navegacion={volver} />

  const fecha =
    valido &&
    new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' }).format(
      new Date(valido.fecha),
    )
  if (certificado && vistaPdf) {
    return (
      <main className="cert-app">
        {volver}
        <AvisoEstado estado={certificado.estado} />
        <article
          className="cert-documento cert-documento-pdf"
          aria-label="Certificado de aprobación"
        >
          {estadoPdf === 'cargando' && (
            <p role="status" className="cert-pdf-estado">
              Preparando tu certificado…
            </p>
          )}
          {estadoPdf === 'error' && (
            <div role="alert" className="cert-pdf-estado">
              <p>{errorPdf}</p>
              <button type="button" onClick={() => setIntentoPdf((intento) => intento + 1)}>
                Reintentar
              </button>
            </div>
          )}
          {pdfUrl && <VisorPdf url={pdfUrl} codigo={codigo} />}
        </article>
        <div className="cert-acciones">
          <div className="cert-descargas">
            <button type="button" disabled={descargando} onClick={() => void preparar('descargar')}>
              <Download size={17} aria-hidden />{' '}
              {descargando ? 'Preparando…' : 'Descargar certificado'}
            </button>
          </div>
          <a className="cert-enlace-accion" href={base}>
            <ScanLine size={17} aria-hidden /> Verificar
          </a>
          <button
            className="cert-enlace-accion"
            type="button"
            disabled={!pdfUrl || descargando}
            onClick={() => imprimirPdf(pdfUrl)}
          >
            <Printer size={17} aria-hidden /> Imprimir
          </button>
          {errorDescarga && (
            <p className="cert-alerta cert-descarga-error" role="alert">
              {errorDescarga}
            </p>
          )}
        </div>
      </main>
    )
  }

  if (certificado) {
    return (
      <main className="cert-app">
        {volver}
        <AvisoEstado estado={certificado.estado} />
        <TarjetaCertificado certificado={certificado} codigo={codigo} qr={qr} tarjeta={tarjeta} />
        <div className="cert-acciones">
          <div className="cert-descargas">
            <button
              type="button"
              disabled={(exportacionLocal && !qr) || descargando}
              onClick={() => void preparar('descargar')}
            >
              <Download size={17} aria-hidden />{' '}
              {descargando ? 'Preparando…' : 'Descargar certificado'}
            </button>
          </div>
          <a className="cert-enlace-accion" href={base}>
            <ScanLine size={17} aria-hidden /> Verificar
          </a>
          <button
            className="cert-enlace-accion"
            type="button"
            disabled={!qr || descargando}
            onClick={() => void preparar('imprimir')}
          >
            <Printer size={17} aria-hidden /> Imprimir
          </button>
          {!urlQr && (
            <p className="cert-alerta" role="status">
              El QR requiere una dirección pública de verificación. Comunícate con el administrador.
            </p>
          )}
          {errorDescarga && (
            <p className="cert-alerta cert-descarga-error" role="alert">
              {errorDescarga}
            </p>
          )}
        </div>
      </main>
    )
  }

  const error = consulta && 'error' in consulta ? consulta.error : undefined
  return (
    <main className="cert-app">
      <header className="cert-cabecera">
        <ScanLine size={24} aria-hidden /> Apollo · Verificación de certificados
      </header>
      {volver}
      <article className="cert-verificacion">
        {error === 'sesion' ? (
          <>
            <h1>Inicia sesión para ver tu certificado</h1>
            <p>El documento incluye la nota de la evaluación.</p>
            <p>
              <a href="/login">Iniciar sesión</a> · <a href={base}>Verificación pública</a>
            </p>
          </>
        ) : error === 'no-encontrado' ? (
          <h1>Certificado no encontrado</h1>
        ) : (
          <>
            <h1>Verificación de certificados</h1>
            {error === 'conexion' && (
              <div className="cert-alerta">
                <p role="alert">No se pudo consultar el certificado.</p>
                <button
                  type="button"
                  onClick={() => {
                    setConsulta(undefined)
                    setReintento((actual) => actual + 1)
                  }}
                >
                  Reintentar
                </button>
              </div>
            )}
          </>
        )}
        {valido && 'estado' in valido && (
          <dl className="cert-datos">
            <div>
              <dt>Estado</dt>
              <dd className={valido.estado === 'Vigente' ? 'cert-vigente' : undefined}>
                {valido.estado === 'Vigente' && <BadgeCheck size={18} aria-hidden />}
                {valido.estado}
              </dd>
            </div>
            <div>
              <dt>Nombre</dt>
              <dd>{valido.nombre}</dd>
            </div>
            <div>
              <dt>Capacitación</dt>
              <dd>{valido.curso}</dd>
            </div>
            <div>
              <dt>Fecha</dt>
              <dd>{fecha}</dd>
            </div>
          </dl>
        )}
        {formularioCodigo(codigo)}
      </article>
    </main>
  )
}
