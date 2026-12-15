export type FormatoCertificado = 'PDF' | 'PNG'

export class ImagenCertificadoNoDisponible extends Error {}

async function capturarCertificado(documento: HTMLElement) {
  const { toBlob } = await import('html-to-image')
  await document.fonts.ready
  try {
    await Promise.all(Array.from(documento.querySelectorAll('img'), (imagen) => imagen.decode()))
  } catch {
    throw new ImagenCertificadoNoDisponible(
      'No se pudo cargar una firma o el código QR. Recarga el certificado e inténtalo de nuevo.',
    )
  }
  const copia = documento.cloneNode(true) as HTMLElement
  const soporte = document.createElement('div')
  soporte.setAttribute('aria-hidden', 'true')
  soporte.className = 'cert-captura'
  soporte.style.cssText = 'position:fixed;top:0;left:-2000px;width:1120px;pointer-events:none'
  copia.style.cssText = 'width:1120px;max-width:none;margin:0;padding:36px;box-shadow:none'
  soporte.append(copia)
  const contenedor = documento.parentElement ?? document.body
  contenedor.append(soporte)
  try {
    const imagen = await toBlob(copia, { pixelRatio: 2, backgroundColor: '#ffffff' })
    if (!imagen) throw new Error('No se pudo generar la imagen del certificado.')
    return imagen
  } finally {
    soporte.remove()
  }
}

export async function imprimirCertificado(documento: HTMLElement) {
  const imagen = await capturarCertificado(documento)
  const url = URL.createObjectURL(imagen)
  const marco = document.createElement('iframe')
  marco.title = 'Impresión del certificado'
  marco.tabIndex = -1
  marco.setAttribute('aria-hidden', 'true')
  marco.style.cssText = 'position:fixed;left:-2000px;top:0;width:297mm;height:210mm;border:0'
  document.body.append(marco)
  let limpieza: number | undefined
  function liberar() {
    window.clearTimeout(limpieza)
    marco.remove()
    URL.revokeObjectURL(url)
  }
  try {
    const vista = marco.contentDocument
    const ventana = marco.contentWindow
    if (!vista || !ventana) throw new Error('No se pudo abrir la vista de impresión.')
    const estilo = vista.createElement('style')
    estilo.textContent = `
      @page { size: A4 landscape; margin: 10mm }
      body { margin: 0 }
      img { display: block; width: 100%; height: 189mm; object-fit: contain; break-inside: avoid }
    `
    vista.head.append(estilo)
    const contenido = vista.createElement('img')
    contenido.alt = 'Certificado de aprobación'
    contenido.src = url
    vista.body.append(contenido)
    await contenido.decode()
    ventana.addEventListener('afterprint', liberar, { once: true })
    limpieza = window.setTimeout(liberar, 120_000)
    ventana.focus()
    ventana.print()
  } catch (error) {
    liberar()
    throw error
  }
}

export async function descargarCertificado(
  documento: HTMLElement,
  codigo: string,
  formato: FormatoCertificado,
) {
  const imagen = await capturarCertificado(documento)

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
