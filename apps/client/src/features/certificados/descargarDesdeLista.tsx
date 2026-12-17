import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { toDataURL } from 'qrcode'
import { apiFetch } from '../../shared/lib/sesion'
import { descargarCertificado, descargarCertificadoLocal } from './descargarCertificado'
import { TarjetaCertificado, type Documento } from './CertificadoPage'

export async function descargarDesdeLista(codigo: string) {
  const respuesta = await apiFetch(`/api/certificados/${encodeURIComponent(codigo)}/documento`)
  if (!respuesta.ok) throw new Error('No se pudo consultar el certificado.')
  const certificado: Documento = await respuesta.json()
  if (certificado.pdfServidor !== false) return descargarCertificado(codigo)

  if (!certificado.urlVerificacion)
    throw new Error('El QR requiere una dirección pública de verificación.')
  const qr = await toDataURL(certificado.urlVerificacion, { width: 240, margin: 2 })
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
    await descargarCertificadoLocal(tarjeta, codigo, 'PDF')
  } finally {
    raiz.unmount()
    soporte.remove()
  }
}
