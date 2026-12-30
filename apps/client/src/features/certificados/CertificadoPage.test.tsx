// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { toDataURL } from 'qrcode'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { apiFetch, obtenerUsuarioSesion, seInicioRedireccionSesion } from '../../shared/lib/sesion'
import CertificadoPage from './CertificadoPage'
import { imprimirPdf } from './imprimirPdf'
import { useCelebrarCertificado } from './useCelebrarCertificado'

vi.mock('../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(),
  obtenerUsuarioSesion: vi.fn(),
  seInicioRedireccionSesion: vi.fn(),
}))
vi.mock('./useCelebrarCertificado', () => ({ useCelebrarCertificado: vi.fn() }))
vi.mock('qrcode', () => ({ toDataURL: vi.fn().mockResolvedValue('data:image/png;base64,AA==') }))
vi.mock('./imprimirPdf', () => ({ imprimirPdf: vi.fn() }))

const documentoPdf = vi.hoisted(() => ({
  getPage: vi.fn(async () => ({
    getViewport: () => ({ width: 842, height: 595 }),
    render: () => ({ promise: Promise.resolve(), cancel: vi.fn() }),
  })),
}))
const cargaPdf = vi.hoisted(() => ({
  promise: Promise.resolve(documentoPdf),
  destroy: vi.fn(async () => undefined),
}))
vi.mock('pdfjs-dist', () => ({
  GlobalWorkerOptions: {},
  getDocument: () => cargaPdf,
}))
vi.mock('pdfjs-dist/build/pdf.worker.min.mjs?url', () => ({ default: 'worker.js' }))

const trabajador = {
  id: 'qa',
  email: null,
  username: 'qa',
  role: 'TRABAJADOR' as const,
  tenantId: 'empresa',
  companySubdomain: null,
  debeCambiarPassword: false,
}

const datosCertificado = {
  nombre: 'Ana Núñez',
  curso: 'Bloqueo y etiquetado',
  fecha: '2026-12-14T15:00:00Z',
  nota: 17,
}

const respuestaJson = (cuerpo: unknown, status = 200) =>
  new Response(JSON.stringify(cuerpo), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

beforeEach(() => {
  vi.mocked(toDataURL).mockResolvedValue('data:image/png;base64,AA==')
})

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
  vi.resetAllMocks()
  vi.restoreAllMocks()
})

describe('DEF-238: certificado con una cuenta bloqueada o clave temporal', () => {
  const casos = [
    ['Tu usuario está desactivado.', true],
    ['Tu empresa está suspendida en la plataforma.', true],
    ['Debes cambiar tu contraseña temporal antes de continuar.', false],
  ] as const

  test.each(
    casos.flatMap(([message, login]) =>
      [true, false].flatMap((guardado) =>
        [true, false].map((alRenovar) => ({ message, login, guardado, alRenovar })),
      ),
    ),
  )(
    '$message usuario guardado $guardado, al renovar $alRenovar',
    async ({ message, login, guardado, alRenovar }) => {
      const sesion =
        await vi.importActual<typeof import('../../shared/lib/sesion')>('../../shared/lib/sesion')
      vi.mocked(apiFetch).mockImplementation(sesion.apiFetch)
      vi.mocked(seInicioRedireccionSesion).mockImplementation(sesion.seInicioRedireccionSesion)
      if (guardado) {
        sesion.guardarUsuarioSesion(trabajador)
        vi.mocked(obtenerUsuarioSesion).mockReturnValue(trabajador)
      }

      const red = vi.fn(async (url: string) => {
        if (url === '/api/auth/logout') return new Promise<Response>(() => {})
        if (alRenovar && url.endsWith('/documento'))
          return new Response(null, { status: 401, headers: { 'X-Auth-Refresh': 'required' } })
        return respuestaJson({ message }, 403)
      })
      vi.stubGlobal('fetch', red)
      render(<CertificadoPage codigo="demo" documento />)

      await waitFor(() => expect(seInicioRedireccionSesion).toHaveReturnedWith(true))
      expect(screen.getByRole('status').textContent).toContain('Cargando certificado')
      expect(screen.queryByText('No se pudo consultar el certificado.')).toBeNull()
      expect(sessionStorage.getItem('avisoLogin')).toBe(login ? message : null)
      expect(red.mock.calls.map(([url]) => url).includes('/api/auth/logout')).toBe(login)
    },
  )
})

test('permite volver a Mis capacitaciones desde un certificado reemplazado (tarjeta local)', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue(trabajador)
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({
      ...datosCertificado,
      nota: 18,
      // Los certificados anteriores no tienen PDF en el servidor: se arma en el navegador.
      pdfServidor: false,
      urlVerificacion: 'https://apollo.test/certificados/demo',
    }),
  )
  render(<CertificadoPage codigo="demo" documento />)

  expect(screen.getByRole('status').textContent).toContain('Cargando certificado')
  expect(await screen.findByRole('heading', { name: 'Certificado de aprobación' })).toBeTruthy()
  expect(
    await screen.findByRole('img', { name: 'QR de verificación del certificado' }),
  ).toBeTruthy()
  expect(toDataURL).toHaveBeenCalledWith(
    'https://apollo.test/certificados/demo',
    expect.any(Object),
  )
  expect(screen.getByRole('link', { name: 'Volver a mis capacitaciones' })).toHaveProperty(
    'pathname',
    '/trabajador/capacitaciones',
  )
})

test('DEF-93: muestra el PDF real del servidor y lo usa al imprimir', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue(trabajador)
  vi.mocked(apiFetch)
    .mockResolvedValueOnce(respuestaJson(datosCertificado))
    .mockResolvedValueOnce(
      new Response(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), {
        status: 200,
        headers: { 'Content-Type': 'application/pdf' },
      }),
    )
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:certificado-real')
  globalThis.URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  )

  render(<CertificadoPage codigo="abc" documento />)

  // El lienzo aparece tras encadenar fetch -> blob -> pdfjs; con la máquina
  // cargada eso pasa del segundo que espera findBy por omisión.
  const lienzo = await screen.findByRole(
    'img',
    { name: /Certificado de aprobación abc/ },
    { timeout: 5000 },
  )
  expect(lienzo.hasAttribute('hidden')).toBe(false)
  expect(useCelebrarCertificado).toHaveBeenCalledWith('abc')
  // La tarjeta HTML ya no se dibuja: lo que se ve es el archivo descargable.
  expect(screen.queryByRole('heading', { name: 'Certificado de aprobación' })).toBeNull()
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/certificados/abc/pdf',
    expect.objectContaining({ signal: expect.any(AbortSignal) }),
  )
  expect(vi.mocked(apiFetch).mock.calls[0][0]).toBe('/api/certificados/abc/documento')

  const imprimir = screen.getByRole('button', { name: 'Imprimir' })
  expect(imprimir.hasAttribute('disabled')).toBe(false)
  fireEvent.click(imprimir)
  expect(imprimirPdf).toHaveBeenCalledWith('blob:certificado-real')
  const descargar = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
  fireEvent.click(screen.getByRole('button', { name: 'Descargar certificado' }))
  await waitFor(() => expect(descargar).toHaveBeenCalledOnce())
  expect(apiFetch).toHaveBeenCalledTimes(2)
})

test('DEF-93: muestra el mensaje en español si el PDF todavía no está generado', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue(trabajador)
  vi.mocked(apiFetch)
    .mockResolvedValueOnce(respuestaJson(datosCertificado))
    .mockResolvedValueOnce(respuestaJson({ estado: 'ERROR' }, 202))

  render(<CertificadoPage codigo="abc" documento />)

  expect(await screen.findByText('No se pudo generar el certificado')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Imprimir' }).hasAttribute('disabled')).toBe(true)
  expect(screen.queryByRole('button', { name: 'Descargar certificado' })).toBeNull()
  expect(useCelebrarCertificado).not.toHaveBeenCalledWith('abc')
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
})

test('permite recuperar el documento después de un 202 ERROR sin refetch de metadatos', async () => {
  vi.mocked(obtenerUsuarioSesion).mockReturnValue(trabajador)
  vi.mocked(apiFetch)
    .mockResolvedValueOnce(respuestaJson(datosCertificado))
    .mockResolvedValueOnce(respuestaJson({ estado: 'ERROR' }, 202))
    .mockResolvedValueOnce(
      new Response(new Blob(['%PDF-1.7'], { type: 'application/pdf' }), { status: 200 }),
    )
  globalThis.URL.createObjectURL = vi.fn(() => 'blob:recuperado')
  globalThis.URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    {} as CanvasRenderingContext2D,
  )
  render(<CertificadoPage codigo="abc" documento />)
  expect(await screen.findByRole('alert')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByRole('button', { name: 'Descargar certificado' })).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(vi.mocked(apiFetch).mock.calls.map(([url]) => url)).toEqual([
    '/api/certificados/abc/documento',
    '/api/certificados/abc/pdf',
    '/api/certificados/abc/pdf',
  ])
})

test('muestra un único mensaje si el certificado no existe', async () => {
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 404 })))
  render(<CertificadoPage codigo="inexistente" documento={false} />)
  expect(await screen.findByRole('heading', { name: 'Certificado no encontrado' })).toBeTruthy()
  expect(screen.getAllByText('Certificado no encontrado')).toHaveLength(1)
  expect(screen.queryByText('Este certificado no pudo verificarse.')).toBeNull()
  expect(screen.queryByRole('heading', { name: 'Certificado no disponible' })).toBeNull()
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each([true, false])(
  'DEF-236: certificado sin datos de sesión y renovación válida %s',
  async (valida) => {
    const sesion =
      await vi.importActual<typeof import('../../shared/lib/sesion')>('../../shared/lib/sesion')
    vi.mocked(apiFetch).mockImplementation(sesion.apiFetch)
    const documento = '/api/certificados/demo/documento'
    let renovada = false
    const red = vi.fn(async (url: string) => {
      if (url === '/api/auth/refresh') {
        renovada = valida
        return respuestaJson({}, valida ? 200 : 401)
      }
      if (url === '/api/auth/logout') return new Promise<Response>(() => {})
      if (url === documento && renovada)
        return respuestaJson({ ...datosCertificado, pdfServidor: false })
      return new Response(null, { status: 401, headers: { 'X-Auth-Refresh': 'required' } })
    })
    vi.stubGlobal('fetch', red)
    render(<CertificadoPage codigo="demo" documento />)

    if (valida) {
      expect(await screen.findByRole('heading', { name: 'Certificado de aprobación' })).toBeTruthy()
    } else {
      expect(await screen.findByText(/Inicia sesión para ver tu certificado/)).toBeTruthy()
    }
    expect(red.mock.calls.map(([url]) => url)).toEqual(
      valida ? [documento, '/api/auth/refresh', documento] : [documento, '/api/auth/refresh'],
    )
  },
)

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
  expect(consultar.mock.calls).toEqual([
    ['/api/certificados/demo', expect.objectContaining({ signal: expect.any(AbortSignal) })],
    ['/api/certificados/demo', expect.objectContaining({ signal: expect.any(AbortSignal) })],
  ])
  expect(apiFetch).not.toHaveBeenCalled()
})

test('HU-77: la verificación pública y el documento avisan que el certificado venció', async () => {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(respuestaJson({ ...datosCertificado, estado: 'Vencido' })),
  )
  const { unmount } = render(<CertificadoPage codigo="demo" documento={false} />)
  const estado = await screen.findByText('Vencido')
  expect(estado.className).not.toContain('cert-vigente')
  unmount()

  vi.mocked(apiFetch).mockResolvedValue(
    respuestaJson({ ...datosCertificado, pdfServidor: false, estado: 'Vencido' }),
  )
  render(<CertificadoPage codigo="demo" documento />)
  expect(await screen.findByText(/Este certificado venció/)).toBeTruthy()
  expect(screen.queryByText(/fue reemplazado/)).toBeNull()
})
