// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch } from '../../shared/lib/sesion'
import { descargarDesdeLista } from './descargarDesdeLista'
import { descargarCertificado, descargarCertificadoLocal } from './descargarCertificado'

vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))
vi.mock('./descargarCertificado', () => ({
  descargarCertificado: vi.fn(),
  descargarCertificadoLocal: vi.fn(),
}))
vi.mock('qrcode', () => ({ toDataURL: vi.fn(async () => 'data:image/png;base64,AA==') }))

afterEach(() => vi.clearAllMocks())

const certificado = {
  nombre: 'Ana Pérez',
  curso: 'SST',
  nota: 20,
  fecha: '2026-12-15T18:00:00Z',
  tipoDocumento: 'CE',
  numeroDocumento: '001234567',
  urlVerificacion: 'https://ejemplo.test/certificados/codigo',
}

test('descarga directamente el PDF guardado en el servidor', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(Response.json(certificado))
  await descargarDesdeLista('codigo')
  expect(descargarCertificado).toHaveBeenCalledExactlyOnceWith('codigo')
  expect(descargarCertificadoLocal).not.toHaveBeenCalled()
})

test('descarga el documento histórico con el mismo contenido de la vista', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(Response.json({ ...certificado, pdfServidor: false }))
  vi.mocked(descargarCertificadoLocal).mockImplementationOnce(async (tarjeta, codigo, formato) => {
    expect(tarjeta.textContent).toContain('Carné de extranjería 001234567')
    expect(tarjeta.querySelector('img')?.alt).toContain('QR')
    expect(codigo).toBe('codigo')
    expect(formato).toBe('PDF')
  })
  await descargarDesdeLista('codigo')
  expect(descargarCertificadoLocal).toHaveBeenCalledOnce()
  expect(document.querySelector('.cert-app')).toBeNull()
})
