// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch, obtenerUsuarioSesion } from '../../shared/lib/sesion'
import CertificadoPage from './CertificadoPage'

vi.mock('../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(),
  obtenerUsuarioSesion: vi.fn(),
}))
vi.mock('./useCelebrarCertificado', () => ({ useCelebrarCertificado: vi.fn() }))
vi.mock('qrcode', () => ({ toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AA==') }))

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
})

test('permite volver a Mis capacitaciones desde un certificado abierto directamente', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue({
    id: 'qa',
    email: null,
    username: 'qa',
    role: 'TRABAJADOR',
    tenantId: 'empresa',
    companySubdomain: null,
    debeCambiarPassword: false,
  })
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({ nombre: 'Ana', curso: 'Demo', fecha: '2026-12-14T12:00:00Z', nota: 18 }),
  )
  render(<CertificadoPage codigo="demo" documento />)

  expect(screen.getByRole('status').textContent).toContain('Cargando certificado')
  expect(await screen.findByRole('heading', { name: 'Certificado de aprobación' })).toBeTruthy()
  expect(
    await screen.findByRole('img', { name: 'QR de verificación del certificado' }),
  ).toBeTruthy()
  expect(screen.getByRole('link', { name: 'Volver a mis capacitaciones' })).toHaveProperty(
    'pathname',
    '/trabajador/capacitaciones',
  )
})

test('muestra el esqueleto al consultar un código y permite reintentar si falla la red', async () => {
  const consultar = vi
    .fn()
    .mockRejectedValueOnce(new Error('Sin conexión'))
    .mockResolvedValueOnce(
      Response.json({
        nombre: 'Ana',
        curso: 'Demo',
        fecha: '2026-12-14T12:00:00Z',
        estado: 'Vigente',
      }),
    )
  vi.stubGlobal('fetch', consultar)

  render(<CertificadoPage codigo="demo" documento={false} />)

  expect(screen.getByRole('status').textContent).toContain('Cargando verificación')
  expect((await screen.findByRole('alert')).textContent).toContain('No se pudo consultar')
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(screen.getByRole('status').textContent).toContain('Cargando verificación')
  expect(await screen.findByText('Vigente')).toBeTruthy()
  expect(consultar).toHaveBeenCalledTimes(2)
})
