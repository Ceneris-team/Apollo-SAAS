// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { Blob as BlobNode } from 'node:buffer'
import { PDFDocument } from 'pdf-lib'
import { toBlob } from 'html-to-image'
import {
  descargarCertificadoLocal,
  ImagenCertificadoNoDisponible,
  imprimirCertificado,
} from './descargarCertificado'

vi.mock('html-to-image', () => ({ toBlob: vi.fn() }))

beforeEach(() => {
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
  })
})

afterEach(() => {
  vi.clearAllMocks()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('descarga el certificado en PNG y genera una página PDF horizontal con la misma imagen', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAfkAAAAASUVORK5CYII=',
    'base64',
  )
  const imagen = new BlobNode([png], { type: 'image/png' })
  vi.stubGlobal('Blob', BlobNode)
  let firmaLista = false
  vi.mocked(toBlob).mockImplementation(async () => {
    expect(firmaLista).toBe(true)
    firmaLista = false
    return imagen as unknown as Blob
  })
  const archivos: BlobNode[] = []
  const nombres: string[] = []
  globalThis.URL.createObjectURL = vi.fn((archivo: BlobNode) => {
    archivos.push(archivo)
    return 'blob:certificado'
  }) as typeof URL.createObjectURL
  globalThis.URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    nombres.push(this.download)
  })
  vi.useFakeTimers()

  const documento = document.createElement('article')
  const firma = document.createElement('img')
  firma.src = `data:image/png;base64,${png.toString('base64')}`
  firma.decode = async () => {
    await Promise.resolve()
    firmaLista = true
  }
  documento.append(firma)
  await descargarCertificadoLocal(documento, 'prueba', 'PNG')
  await descargarCertificadoLocal(documento, 'prueba', 'PDF')
  expect(nombres).toEqual(['certificado-prueba.png', 'certificado-prueba.pdf'])
  expect(archivos.map(({ type }) => type)).toEqual(['image/png', 'application/pdf'])
  expect(Buffer.from(await archivos[0].arrayBuffer())).toEqual(png)
  const pdf = await PDFDocument.load(new Uint8Array(await archivos[1].arrayBuffer()))
  const pagina = pdf.getPage(0)
  expect(pagina.getWidth()).toBeGreaterThan(pagina.getHeight())
  expect(pdf.getPageCount()).toBe(1)
  await vi.runAllTimersAsync()
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2)
})

test('detiene la descarga si una imagen del certificado no se puede decodificar', async () => {
  const documento = document.createElement('article')
  const firma = document.createElement('img')
  firma.decode = vi.fn().mockRejectedValue(new Error('Imagen inválida'))
  documento.append(firma)

  await expect(descargarCertificadoLocal(documento, 'prueba', 'PDF')).rejects.toBeInstanceOf(
    ImagenCertificadoNoDisponible,
  )
  expect(toBlob).not.toHaveBeenCalled()
})

test('imprime una imagen del certificado en un marco con su propia página A4', async () => {
  vi.mocked(toBlob).mockResolvedValue(new Blob(['prueba'], { type: 'image/png' }))
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:certificado-impreso')
  globalThis.URL.revokeObjectURL = vi.fn()
  const crear = document.createElement.bind(document)
  const cuadro = crear('iframe')
  const imprimir = vi.fn()
  const decodificar = vi.fn().mockResolvedValue(undefined)
  vi.spyOn(document, 'createElement').mockImplementation(((etiqueta: string) => {
    if (etiqueta !== 'iframe') return crear(etiqueta)
    queueMicrotask(() => {
      if (!cuadro.contentWindow || !cuadro.contentDocument) return
      cuadro.contentWindow.focus = vi.fn()
      cuadro.contentWindow.print = imprimir
    })
    return cuadro
  }) as typeof document.createElement)
  const getVista = Object.getOwnPropertyDescriptor(
    HTMLIFrameElement.prototype,
    'contentDocument',
  )!.get!
  vi.spyOn(cuadro, 'contentDocument', 'get').mockImplementation(() => {
    const vista = getVista.call(cuadro) as Document | null
    if (vista && !Object.hasOwn(vista, 'createElement')) {
      const crearEnVista = vista.createElement.bind(vista)
      vista.createElement = ((etiqueta: string) => {
        const elemento = crearEnVista(etiqueta)
        if (etiqueta === 'img') (elemento as HTMLImageElement).decode = decodificar
        return elemento
      }) as typeof vista.createElement
    }
    return vista
  })
  const documento = crear('article')
  await imprimirCertificado(documento)
  expect(cuadro.contentDocument?.body.children).toHaveLength(1)
  expect(cuadro.contentDocument?.querySelector('img')?.alt).toBe('Certificado de aprobación')
  expect(cuadro.contentDocument?.querySelector('style')?.textContent).toContain('A4 landscape')
  expect(imprimir).toHaveBeenCalledOnce()
  cuadro.contentWindow?.dispatchEvent(new Event('afterprint'))
  expect(cuadro.isConnected).toBe(false)
})
