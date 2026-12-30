// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { apiFetch } from '../../shared/lib/sesion'
import { CertificadoEnPreparacion, descargarCertificado } from './descargarCertificado'

vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

const nombres: string[] = []
const pdf = () =>
  new Response(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), {
    status: 200,
    headers: { 'Content-Type': 'application/pdf' },
  })
const pendiente = (estado = 'PENDIENTE') =>
  new Response(JSON.stringify({ estado }), {
    status: 202,
    headers: { 'Content-Type': 'application/json' },
  })

beforeEach(() => {
  nombres.length = 0
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:certificado') as typeof URL.createObjectURL
  globalThis.URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    nombres.push(this.download)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
  vi.mocked(apiFetch).mockReset()
})

test('descarga el PDF que genera el servidor', async () => {
  vi.mocked(apiFetch).mockResolvedValue(pdf())
  await descargarCertificado('abc')
  expect(apiFetch).toHaveBeenCalledWith('/api/certificados/abc/pdf')
  expect(nombres).toEqual(['certificado-abc.pdf'])
})

test('espera mientras el servidor lo genera y luego lo descarga', async () => {
  vi.mocked(apiFetch)
    .mockResolvedValueOnce(pendiente())
    .mockResolvedValueOnce(pendiente())
    .mockResolvedValueOnce(pdf())
  await descargarCertificado('abc', { esperaMs: 1 })
  expect(apiFetch).toHaveBeenCalledTimes(3)
  expect(nombres).toEqual(['certificado-abc.pdf'])
})

test('avisa si sigue pendiente tras los intentos o si la generación falló', async () => {
  vi.mocked(apiFetch).mockImplementation(async () => pendiente())
  await expect(descargarCertificado('abc', { intentos: 2, esperaMs: 1 })).rejects.toThrow(
    'aún se está generando',
  )
  vi.mocked(apiFetch).mockImplementation(async () => pendiente('ERROR'))
  await expect(descargarCertificado('abc', { esperaMs: 1 })).rejects.toBeInstanceOf(
    CertificadoEnPreparacion,
  )
  expect(nombres).toEqual([])
})

test('rechaza una respuesta 202 con un estado inválido', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    new Response(JSON.stringify({ estado: 'DESCONOCIDO' }), {
      status: 202,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  await expect(descargarCertificado('abc')).rejects.toThrow('estado inválido')
})

test('cancela la espera del 202 sin otra petición ni descarga', async () => {
  const controller = new AbortController()
  vi.mocked(apiFetch).mockImplementation(async () => pendiente())
  const resultado = descargarCertificado('abc', { signal: controller.signal, esperaMs: 60_000 })
  await new Promise((resolve) => setTimeout(resolve, 0))
  controller.abort()
  await expect(resultado).rejects.toMatchObject({ name: 'AbortError' })
  expect(apiFetch).toHaveBeenCalledTimes(1)
  expect(nombres).toEqual([])
})
