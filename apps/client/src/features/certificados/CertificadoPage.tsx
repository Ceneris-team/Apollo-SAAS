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
import { descargarCertificadoLocal, imprimirCertificado } from './descargarCertificado'
import { imprimirPdf } from './imprimirPdf'
import { useCelebrarCertificado } from './useCelebrarCertificado'
import { CargaCertificado } from './CargaCertificado'
import { EstadoCertificado } from './EstadoCertificado'
import { useDescargarCertificado } from './useDescargarCertificado'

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
      <EstadoCertificado
        aviso={{
          tipo: 'error',
          detalle: 'No se pudo mostrar el certificado. Descárgalo para verlo completo.',
        }}
      />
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
  const [errorQr, setErrorQr] = useState('')
  const [pdfUrl, setPdfUrl] = useState('')
  const descarga = useDescargarCertificado(codigo)
  const { archivo, cargarPdf, ocupado: descargando } = descarga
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
  useCelebrarCertificado(certificado && (exportacionLocal ? qr : archivo) ? codigo : undefined)
  useEffect(() => {
    setQr('')
    setErrorQr('')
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
          setErrorQr('No se pudo generar el QR. Recarga la página para volver a intentar.')
      })
    return () => {
      vigente = false
    }
  }, [urlQr, exportacionLocal])

  // DEF-93: con el PDF del servidor disponible, la pantalla muestra ese archivo.
  const vistaPdf = Boolean(certificado) && !exportacionLocal
  useEffect(() => {
    if (vistaPdf) void cargarPdf()
  }, [vistaPdf, cargarPdf])

  useEffect(() => {
    setPdfUrl('')
    if (!archivo || !vistaPdf) return
    const objeto = URL.createObjectURL(archivo)
    setPdfUrl(objeto)
    return () => URL.revokeObjectURL(objeto)
  }, [archivo, vistaPdf])

  function preparar(accion: 'descargar' | 'imprimir') {
    if (descargando || (!tarjeta.current && !archivo)) return
    if (accion === 'imprimir' && tarjeta.current) {
      const elemento = tarjeta.current
      void descarga.ejecutar(async () => imprimirCertificado(elemento))
    } else if (exportacionLocal && tarjeta.current) {
      const elemento = tarjeta.current
      void descarga.descargar(async (signal) =>
        descargarCertificadoLocal(elemento, codigo, 'PDF', signal),
      )
    } else {
      void descarga.descargar()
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
          {!archivo && (
            <div className="cert-pdf-estado mx-auto max-w-[34rem]">
              <EstadoCertificado
                aviso={descarga.aviso ?? { tipo: 'procesando' }}
                reintentar={() => void cargarPdf()}
              />
            </div>
          )}
          {pdfUrl && <VisorPdf url={pdfUrl} codigo={codigo} />}
        </article>
        <div className="cert-acciones">
          {archivo && (
            <div className="cert-descargas">
              <button type="button" disabled={descargando} onClick={() => preparar('descargar')}>
                <Download size={17} aria-hidden /> Descargar certificado
              </button>
            </div>
          )}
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
          {archivo && descarga.aviso && (
            <EstadoCertificado aviso={descarga.aviso} reintentar={() => preparar('descargar')} />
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
            <EstadoCertificado
              aviso={{
                tipo: 'error',
                detalle:
                  'El QR requiere una dirección pública de verificación. Comunícate con el administrador.',
              }}
            />
          )}
          {errorQr && <EstadoCertificado aviso={{ tipo: 'error', detalle: errorQr }} />}
          {descarga.aviso && (
            <EstadoCertificado aviso={descarga.aviso} reintentar={() => preparar('descargar')} />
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
              <EstadoCertificado
                aviso={{ tipo: 'error', detalle: 'No se pudo consultar el certificado.' }}
                reintentar={() => {
                  setConsulta(undefined)
                  setReintento((actual) => actual + 1)
                }}
              />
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
