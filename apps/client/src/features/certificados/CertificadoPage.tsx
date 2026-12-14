import { useEffect, useRef, useState } from 'react'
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
import { descargarCertificado, type FormatoCertificado } from './descargarCertificado'
import { useCelebrarCertificado } from './useCelebrarCertificado'
import './certificado.css'

type Firma = { nombre: string; cargo?: string; imagenUrl?: string }
type Certificado = { nombre: string; curso: string; fecha: string }
type Verificacion = Certificado & { estado: string }
type Documento = Certificado & { nota: number | null; firmas?: Firma[] }
type Consulta =
  | { resultado: Verificacion | Documento }
  | {
      error: 'no-encontrado' | 'conexion' | 'sesion'
    }
const formatos: FormatoCertificado[] = ['PDF', 'PNG']
const notaLocal = new Intl.NumberFormat('es-PE', { maximumFractionDigits: 2 })

function FirmasCertificado({ firmas }: { firmas: Firma[] }) {
  return (
    <ul className="cert-firmas" aria-label="Firmas del certificado">
      {firmas.length === 0 ? (
        <li>
          <div className="cert-firma-marca">
            <ShieldCheck size={25} aria-hidden /> Apollo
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
  const [formato, setFormato] = useState<FormatoCertificado>('PDF')
  const [descargando, setDescargando] = useState(false)
  const [errorDescarga, setErrorDescarga] = useState('')
  const tarjeta = useRef<HTMLElement>(null)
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
    if (!tarjeta.current || descargando) return
    setDescargando(true)
    setErrorDescarga('')
    try {
      await descargarCertificado(tarjeta.current, codigo, formato)
    } catch {
      setErrorDescarga('No se pudo descargar el certificado. Inténtalo de nuevo o usa Imprimir.')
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
        <article ref={tarjeta} className="cert-documento">
          <p className="cert-marca">Apollo</p>
          <BadgeCheck className="cert-sello" size={44} aria-hidden />
          <h1>Certificado de aprobación</h1>
          <p>Se otorga el presente certificado a</p>
          <h2>{certificado.nombre}</h2>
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
            <FirmasCertificado firmas={certificado.firmas ?? []} />
          </footer>
        </article>
        <div className="cert-acciones">
          <div className="cert-descargas">
            <button type="button" disabled={!qr || descargando} onClick={() => void descargar()}>
              <Download size={17} aria-hidden />{' '}
              {descargando ? 'Preparando…' : 'Descargar certificado'}
            </button>
            <fieldset className="cert-formatos" disabled={descargando}>
              <legend className="sr-only">Formato de descarga</legend>
              {formatos.map((opcion) => (
                <label key={opcion}>
                  <input
                    type="radio"
                    name="formato-certificado"
                    value={opcion}
                    checked={formato === opcion}
                    onChange={() => setFormato(opcion)}
                  />
                  <span>{opcion}</span>
                </label>
              ))}
            </fieldset>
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
