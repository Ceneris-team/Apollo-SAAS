import { useEffect, useState } from 'react'
import {
  BadgeCheck,
  Download,
  FileQuestion,
  Printer,
  ScanLine,
  Search,
  ShieldCheck,
} from 'lucide-react'
import { toDataURL } from 'qrcode'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import { CertificadoEnPreparacion, descargarCertificado } from './descargarCertificado'
import { useCelebrarCertificado } from './useCelebrarCertificado'
import './certificado.css'

type Firma = { nombre: string; cargo?: string | null }
type Certificado = { nombre: string; curso: string; fecha: string }
type Verificacion = Certificado & { estado: string }
type Documento = Certificado & {
  nota: number | null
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
            <div className="cert-firma-marca" />
            <strong>{firma.nombre}</strong>
            {firma.cargo && <span>{firma.cargo}</span>}
          </li>
        ))
      )}
    </ul>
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
  const [qr, setQr] = useState('')
  const [descargando, setDescargando] = useState(false)
  const [errorDescarga, setErrorDescarga] = useState('')
  const base = `/certificados/${encodeURIComponent(codigo)}`
  const url = new URL(base, window.location.origin).href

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
  }, [codigo, base, documento])

  const valido = consulta && 'resultado' in consulta ? consulta.resultado : undefined
  const certificado = documento && valido && 'nota' in valido ? valido : undefined
  useCelebrarCertificado(certificado ? codigo : undefined)
  useEffect(() => {
    if (!certificado) return
    let vigente = true
    void toDataURL(url, { width: 240, margin: 2 })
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
  }, [certificado, url])

  async function descargar() {
    if (descargando) return
    setDescargando(true)
    setErrorDescarga('')
    try {
      await descargarCertificado(codigo)
    } catch (e) {
      setErrorDescarga(
        e instanceof CertificadoEnPreparacion
          ? e.message
          : 'No se pudo descargar el certificado. Inténtalo de nuevo o usa Imprimir.',
      )
    } finally {
      setDescargando(false)
    }
  }

  const fecha =
    valido &&
    new Intl.DateTimeFormat('es-PE', { dateStyle: 'long', timeZone: 'America/Lima' }).format(
      new Date(valido.fecha),
    )
  if (certificado) {
    return (
      <main className="cert-app">
        <article className="cert-documento">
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
              {qr && (
                <img src={qr} width={90} height={90} alt="QR de verificación del certificado" />
              )}
              <p>Código de verificación</p>
              <code>{codigo}</code>
            </div>
            <FirmasCertificado firmas={certificado.firmas ?? []} empresa={certificado.empresa} />
          </footer>
        </article>
        <div className="cert-acciones">
          <div className="cert-descargas">
            <button type="button" disabled={descargando} onClick={() => void descargar()}>
              <Download size={17} aria-hidden /> {descargando ? 'Preparando…' : 'Descargar PDF'}
            </button>
          </div>
          <a className="cert-enlace-accion" href={base}>
            <ScanLine size={17} aria-hidden /> Verificar
          </a>
          <button
            className="cert-enlace-accion"
            type="button"
            disabled={!qr}
            onClick={() => window.print()}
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

  const error = consulta && 'error' in consulta ? consulta.error : undefined
  return (
    <main className="cert-app">
      <header className="cert-cabecera">
        <ScanLine size={24} aria-hidden /> Apollo · Verificación de certificados
      </header>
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
          <>
            <p className="cert-alerta">
              <FileQuestion size={20} aria-hidden /> Este certificado no pudo verificarse.
            </p>
            <h1>Certificado no disponible</h1>
            <p>Certificado no encontrado. Revisa el código o vuelve a escanear el QR.</p>
          </>
        ) : (
          <>
            <h1>Verificación de certificados</h1>
            {codigo && !consulta && <p role="status">Consultando el certificado…</p>}
            {error === 'conexion' && (
              <p role="alert">No se pudo consultar el certificado. Inténtalo de nuevo.</p>
            )}
          </>
        )}
        {valido && 'estado' in valido && (
          <dl className="cert-datos">
            <div>
              <dt>Estado</dt>
              <dd className="cert-vigente">
                <BadgeCheck size={18} aria-hidden />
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
