// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { Blob as BlobNode } from 'node:buffer'
import { toBlob } from 'html-to-image'
import { apiFetch } from '../../shared/lib/sesion'
import { descargarCertificado } from './descargarCertificado'

vi.mock('html-to-image', () => ({ toBlob: vi.fn() }))
vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

test('descarga la imagen PNG desde la vista previa y el PDF oficial desde la API', async () => {
  const png = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aAfkAAAAASUVORK5CYII=',
    'base64',
  )
  const imagen = new BlobNode([png], { type: 'image/png' })
  vi.stubGlobal('Blob', BlobNode)
  vi.mocked(toBlob).mockResolvedValue(imagen as unknown as Blob)
  vi.mocked(apiFetch).mockResolvedValue(
    new Response('%PDF oficial', {
      status: 200,
      headers: { 'Content-Type': 'application/pdf' },
    }),
  )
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
  expect(Buffer.from(await archivos[1].arrayBuffer())).toEqual(Buffer.from('%PDF oficial'))
  expect(apiFetch).toHaveBeenCalledWith('/api/certificados/prueba/pdf')
  await vi.runAllTimersAsync()
  expect(URL.revokeObjectURL).toHaveBeenCalledTimes(2)
})
