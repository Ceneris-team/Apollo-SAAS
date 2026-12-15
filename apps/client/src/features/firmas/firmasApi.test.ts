// @vitest-environment jsdom

import { afterEach, expect, test, vi } from 'vitest'
import { firmasConsulta, reintentarFirmas } from './firmasApi'

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }))
vi.mock('../../shared/lib/sesion', () => ({
  apiFetch,
  obtenerUsuarioSesion: () => ({ id: 'admin', tenantId: 'empresa-propia' }),
}))

afterEach(() => apiFetch.mockReset())

const signal = new AbortController().signal

test('solicita el catálogo de la empresa elegida sin usar el caché HTTP', async () => {
  apiFetch.mockResolvedValue(Response.json([]))
  const consulta = firmasConsulta('empresa-elegida')
  expect(consulta.queryKey).toEqual(['firmas', 'admin', 'empresa-elegida'])
  await expect(consulta.queryFn({ signal })).resolves.toEqual([])
  expect(apiFetch).toHaveBeenCalledWith('/api/firmas?empresaId=empresa-elegida', {
    cache: 'no-store',
    signal,
  })
})

test.each([
  [
    Response.json({ message: 'Cannot GET /api/firmas' }, { status: 404 }),
    /no tiene disponible/,
    false,
  ],
  [new Response('<html>SPA</html>', { status: 200 }), /no tiene disponible/, false],
  [Response.json({}, { status: 403 }), /No tienes permiso/, false],
  [new Response('Bad Gateway', { status: 502 }), /no está disponible/, true],
])(
  'traduce el error de la ruta de firmas e indica si se puede reintentar',
  async (respuesta, mensaje, temporal) => {
    apiFetch.mockResolvedValue(respuesta)
    await expect(firmasConsulta().queryFn({ signal })).rejects.toMatchObject({
      message: expect.stringMatching(mensaje),
      temporal,
    })
  },
)

test('traduce Failed to fetch y programa solo un reintento', async () => {
  apiFetch.mockRejectedValue(new TypeError('Failed to fetch'))
  const error = await firmasConsulta()
    .queryFn({ signal })
    .catch((fallo: Error) => fallo)
  expect(error).toMatchObject({ message: expect.stringMatching(/No se pudo conectar/) })
  expect(error).toBeInstanceOf(Error)
  if (error instanceof Error) {
    expect(reintentarFirmas(0, error)).toBe(true)
    expect(reintentarFirmas(1, error)).toBe(false)
  }
})
