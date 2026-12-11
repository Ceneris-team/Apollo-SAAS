// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { Blob as BlobNode } from 'node:buffer'
import { PDFDocument } from 'pdf-lib'
import { toBlob } from 'html-to-image'
import { descargarCertificado } from './descargarCertificado'

vi.mock('html-to-image', () => ({ toBlob: vi.fn() }))

afterEach(() => {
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
  vi.mocked(toBlob).mockResolvedValue(imagen as unknown as Blob)
  Object.defineProperty(document, 'fonts', {
    configurable: true,
    value: { ready: Promise.resolve() },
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
  await descargarCertificado(documento, 'prueba', 'PNG')
  await descargarCertificado(documento, 'prueba', 'PDF')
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
