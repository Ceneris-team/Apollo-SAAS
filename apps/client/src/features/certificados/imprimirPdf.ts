/**
 * DEF-93: imprime el PDF real del certificado (no una reconstrucción HTML).
 * Se usa un iframe oculto con el visor nativo del navegador para conservar
 * logo, colores, firmas y QR tal como están en el archivo.
 */
export function imprimirPdf(url: string) {
  const marco = document.createElement('iframe')
  marco.title = 'Certificado para imprimir'
  marco.setAttribute('aria-hidden', 'true')
  marco.tabIndex = -1
  marco.style.position = 'fixed'
  marco.style.right = '0'
  marco.style.bottom = '0'
  marco.style.width = '0'
  marco.style.height = '0'
  marco.style.border = '0'
  marco.src = url
  marco.onload = () => {
    try {
      marco.contentWindow?.focus()
      marco.contentWindow?.print()
    } catch {
      // Si el navegador bloquea la impresión embebida, el usuario aún puede
      // abrir el PDF descargado e imprimirlo.
    }
    window.setTimeout(() => marco.remove(), 60_000)
  }
  document.body.append(marco)
}
