import { apiFetch } from '../../shared/lib/sesion'

export type FormatoCertificado = 'PDF' | 'PNG'

export async function descargarCertificado(
  documento: HTMLElement,
  codigo: string,
  formato: FormatoCertificado,
) {
  let archivo: Blob
  if (formato === 'PDF') {
    const respuesta = await apiFetch(`/api/certificados/${encodeURIComponent(codigo)}/pdf`)
    if (!respuesta.ok) throw new Error('No se pudo generar el PDF del certificado.')
    archivo = await respuesta.blob()
  } else {
    const { toBlob } = await import('html-to-image')
    await document.fonts.ready
    const imagen = await toBlob(documento, { pixelRatio: 2, backgroundColor: '#ffffff' })
    if (!imagen) throw new Error('No se pudo generar la imagen del certificado.')
    archivo = imagen
  }

  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `certificado-${codigo}.${formato.toLowerCase()}`
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}
