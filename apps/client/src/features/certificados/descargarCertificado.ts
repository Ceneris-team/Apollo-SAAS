import { apiFetch } from '../../shared/lib/sesion'

/**
 * HU-57 (APO-261): descarga el PDF que generó el servidor al aprobar. Ya no
 * se arma en el navegador: el archivo es el mismo para todos y no cambia (CA2).
 *
 * Mientras el servidor lo genera responde 202; se reintenta cada `esperaMs`
 * hasta `intentos` veces (por defecto ~1 minuto, la meta del CA1).
 */
export class CertificadoEnPreparacion extends Error {
  readonly estado: 'PENDIENTE' | 'ERROR'
  constructor(estado: 'PENDIENTE' | 'ERROR') {
    super(
      estado === 'ERROR'
        ? 'No se pudo generar el PDF del certificado. El equipo ya fue avisado.'
        : 'Tu certificado aún se está generando. Inténtalo en unos segundos.',
    )
    this.estado = estado
  }
}

function esperar(ms: number, signal?: AbortSignal) {
  return new Promise<void>((listo, rechazar) => {
    if (signal?.aborted) return rechazar(errorAbortado())
    const cancelar = () => {
      clearTimeout(timer)
      rechazar(errorAbortado())
    }
    const timer = setTimeout(() => {
      signal?.removeEventListener('abort', cancelar)
      listo()
    }, ms)
    signal?.addEventListener('abort', cancelar, { once: true })
  })
}

export class ErrorSolicitudCertificado extends Error {
  readonly status: number
  constructor(status: number) {
    super('No se pudo consultar el certificado.')
    this.status = status
  }
}

function errorAbortado() {
  const error = new Error('Solicitud cancelada.')
  error.name = 'AbortError'
  return error
}

export type OpcionesPdf = {
  intentos?: number
  esperaMs?: number
  signal?: AbortSignal
}

/**
 * Obtiene el PDF real generado por el servidor (reintentando mientras responde
 * 202). Lo usan la descarga y la vista/impresión fiel en pantalla (DEF-93).
 */
export async function obtenerPdfCertificado(
  codigo: string,
  { intentos = 12, esperaMs = 5000, signal }: OpcionesPdf = {},
): Promise<Blob> {
  const url = `/api/certificados/${encodeURIComponent(codigo)}/pdf`
  for (let intento = 1; ; intento++) {
    if (signal?.aborted) throw errorAbortado()
    const respuesta = signal ? await apiFetch(url, { signal }) : await apiFetch(url)
    if (respuesta.status === 202) {
      const cuerpo: unknown = await respuesta.json()
      if (
        typeof cuerpo !== 'object' ||
        cuerpo === null ||
        !('estado' in cuerpo) ||
        (cuerpo.estado !== 'PENDIENTE' && cuerpo.estado !== 'ERROR')
      )
        throw new Error('El servidor devolvió un estado inválido al preparar el certificado.')
      const estado = cuerpo.estado
      if (estado === 'ERROR' || intento >= intentos)
        throw new CertificadoEnPreparacion(estado === 'ERROR' ? 'ERROR' : 'PENDIENTE')
      await esperar(esperaMs, signal)
      continue
    }
    if (!respuesta.ok) throw new ErrorSolicitudCertificado(respuesta.status)
    const archivo = await respuesta.blob()
    if (signal?.aborted) throw errorAbortado()
    return archivo
  }
}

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

export async function descargarCertificadoLocal(
  documento: HTMLElement,
  codigo: string,
  formato: FormatoCertificado,
  signal?: AbortSignal,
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

  if (signal?.aborted) throw errorAbortado()
  const url = URL.createObjectURL(archivo)
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = `certificado-${codigo}.${formato.toLowerCase()}`
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function guardarPdfCertificado(codigo: string, archivo: Blob) {
  const enlace = document.createElement('a')
  const objeto = URL.createObjectURL(archivo)
  enlace.href = objeto
  enlace.download = `certificado-${codigo}.pdf`
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  window.setTimeout(() => URL.revokeObjectURL(objeto), 1000)
}

export async function descargarCertificado(codigo: string, opciones: OpcionesPdf = {}) {
  const archivo = await obtenerPdfCertificado(codigo, opciones)
  if (opciones.signal?.aborted) throw errorAbortado()
  guardarPdfCertificado(codigo, archivo)
}
