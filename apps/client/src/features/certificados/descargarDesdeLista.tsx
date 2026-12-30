import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { toDataURL } from 'qrcode'
import { apiFetch } from '../../shared/lib/sesion'
import {
  descargarCertificado,
  descargarCertificadoLocal,
  ErrorSolicitudCertificado,
} from './descargarCertificado'
import { TarjetaCertificado, type Documento } from './CertificadoPage'

export async function descargarDesdeLista(codigo: string, signal?: AbortSignal) {
  const url = `/api/certificados/${encodeURIComponent(codigo)}/documento`
  const respuesta = signal ? await apiFetch(url, { signal }) : await apiFetch(url)
  if (!respuesta.ok) throw new ErrorSolicitudCertificado(respuesta.status)
  const certificado: Documento = await respuesta.json()
  if (certificado.pdfServidor !== false)
    return signal ? descargarCertificado(codigo, { signal }) : descargarCertificado(codigo)
  if (signal?.aborted) return

  if (!certificado.urlVerificacion)
    throw new Error('El QR requiere una dirección pública de verificación.')
  const qr = await toDataURL(certificado.urlVerificacion, { width: 240, margin: 2 })
  if (signal?.aborted) return
  const soporte = document.createElement('div')
  soporte.className = 'cert-app'
  soporte.setAttribute('aria-hidden', 'true')
  soporte.style.cssText = 'position:fixed;left:-3000px;top:0;width:1120px;pointer-events:none'
  document.body.append(soporte)
  const raiz = createRoot(soporte)
  try {
    flushSync(() =>
      raiz.render(<TarjetaCertificado certificado={certificado} codigo={codigo} qr={qr} />),
    )
    const tarjeta = soporte.querySelector('article')
    if (!tarjeta) throw new Error('No se pudo preparar el certificado.')
    if (signal) await descargarCertificadoLocal(tarjeta, codigo, 'PDF', signal)
    else await descargarCertificadoLocal(tarjeta, codigo, 'PDF')
  } finally {
    raiz.unmount()
    soporte.remove()
  }
}
