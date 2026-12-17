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
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import {
  CertificadoEnPreparacion,
  descargarCertificado,
  descargarCertificadoLocal,
  ImagenCertificadoNoDisponible,
  imprimirCertificado,
} from './descargarCertificado'
import { useCelebrarCertificado } from './useCelebrarCertificado'
import { CargaCertificado } from './CargaCertificado'

type Firma = { nombre: string; cargo?: string | null; imagenUrl?: string }
type Certificado = { nombre: string; curso: string; fecha: string }
type Verificacion = Certificado & { estado: string }
export type Documento = Certificado & {
  pdfServidor?: boolean
  urlVerificacion?: string
  nota: number | null
  estado?: 'Reemplazado'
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
    const solicitar = documento && obtenerUsuarioSesion() ? apiFetch : fetch
    void solicitar(`/api${base}${documento ? '/documento' : ''}`, { signal: controller.signal })
      .then(async (respuesta) => {
        if (respuesta.status === 404) return { error: 'no-encontrado' } as const
        if (documento && respuesta.status === 401) return { error: 'sesion' } as const
        if (!respuesta.ok) throw new Error('No se pudo consultar.')
        return { resultado: (await respuesta.json()) as Verificacion | Documento }
      })
      .then((datos) => {
        if (!controller.signal.aborted) setConsulta(datos)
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
    if (!urlQr) return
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
  }, [urlQr])

  async function preparar(accion: 'descargar' | 'imprimir') {
    if (!tarjeta.current || descargando) return
    setDescargando(true)
    setErrorDescarga('')
    try {
      if (accion === 'imprimir') await imprimirCertificado(tarjeta.current)
      else if (exportacionLocal) await descargarCertificadoLocal(tarjeta.current, codigo, 'PDF')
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
  if (certificado) {
    return (
      <main className="cert-app">
        {volver}
        {certificado.estado === 'Reemplazado' && (
          <p role="status" className="cert-acciones">
            Este certificado fue reemplazado. La versión vigente está disponible en Mis
            capacitaciones.
          </p>
        )}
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
