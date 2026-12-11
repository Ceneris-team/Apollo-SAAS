export type FormatoCertificado = 'PDF' | 'PNG'

export async function descargarCertificado(
  documento: HTMLElement,
  codigo: string,
  formato: FormatoCertificado,
) {
  const { toBlob } = await import('html-to-image')
  await document.fonts.ready
  const imagen = await toBlob(documento, { pixelRatio: 2, backgroundColor: '#ffffff' })
  if (!imagen) throw new Error('No se pudo generar la imagen del certificado.')

  let archivo = imagen
  if (formato === 'PDF') {
    const { PDFDocument, PageSizes } = await import('pdf-lib')
    const pdf = await PDFDocument.create()
    const [alto, ancho] = PageSizes.A4
    const pagina = pdf.addPage([ancho, alto])
    const certificado = await pdf.embedPng(new Uint8Array(await imagen.arrayBuffer()))
    const margen = 20
    const medida = certificado.scaleToFit(ancho - 2 * margen, alto - 2 * margen)
    pagina.drawImage(certificado, {
      ...medida,
      x: (ancho - medida.width) / 2,
      y: (alto - medida.height) / 2,
    })
    archivo = new Blob([Uint8Array.from(await pdf.save())], { type: 'application/pdf' })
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
