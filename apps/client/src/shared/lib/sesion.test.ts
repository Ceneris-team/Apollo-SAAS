// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'

const CURSO = '/api/mis-capacitaciones/c/capsulas'
const SESION = {
  id: 'u',
  username: 'demo',
  role: 'TRABAJADOR',
  tenantId: 'e',
  debeCambiarPassword: false,
}
let red: ReturnType<typeof vi.fn>
type Ventana = Window & { __apolloPrecargas?: Record<string, Promise<Response>> }

beforeEach(() => {
  vi.resetModules()
  sessionStorage.clear()
  let n = 0
  red = vi.fn(async () => Response.json({ version: ++n }))
  vi.stubGlobal('fetch', red)
})
afterEach(() => {
  vi.unstubAllGlobals()
  delete (window as Ventana).__apolloPrecargas
})

const version = async (r: Response) => ((await r.json()) as { version: number }).version

test('DEF-183: sin escrituras, la respuesta precargada se reutiliza', async () => {
  const { apiFetch, precargarApi } = await import('./sesion')
  await precargarApi(CURSO)
  expect(await version(await apiFetch(CURSO))).toBe(1)
  expect(await version(await apiFetch(CURSO))).toBe(1)
  expect(red).toHaveBeenCalledTimes(1)
})

test.each(['PUT', 'POST', 'put'])(
  'DEF-230: después de un %s, lo precargado se vuelve a pedir a la API',
  async (method) => {
    const { apiFetch, precargarApi } = await import('./sesion')
    await precargarApi(CURSO)
    await apiFetch('/api/mis-capacitaciones/c/avance', { method, body: '{}' })
    expect(await version(await apiFetch(CURSO))).toBe(3)
  },
)

test('DEF-230: vale también si la escritura sigue en curso', async () => {
  const { apiFetch, precargarApi } = await import('./sesion')
  await precargarApi(CURSO)
  red.mockImplementationOnce(() => new Promise<Response>(() => {}))
  void apiFetch('/api/mis-capacitaciones/c/avance', { method: 'PUT', body: '{}' })
  expect(await version(await apiFetch(CURSO))).toBe(2)
})

test('DEF-183: la sesión pedida desde el HTML guarda el usuario y se usa una sola vez', async () => {
  ;(window as Ventana).__apolloPrecargas = {
    '/api/auth/me': Promise.resolve(Response.json(SESION)),
  }
  const { apiFetch, obtenerUsuarioSesion } = await import('./sesion')
  expect((await apiFetch('/api/auth/me')).ok).toBe(true)
  expect(red).not.toHaveBeenCalled()
  expect(obtenerUsuarioSesion()?.role).toBe('TRABAJADOR')
  await apiFetch('/api/auth/me')
  expect(red).toHaveBeenCalledTimes(1)
})

test('DEF-183: si la sesión pedida desde el HTML había caducado, se renueva como siempre', async () => {
  ;(window as Ventana).__apolloPrecargas = {
    '/api/auth/me': Promise.resolve(Response.json({}, { status: 401 })),
  }
  red
    .mockResolvedValueOnce(
      Response.json({}, { status: 401, headers: { 'X-Auth-Refresh': 'required' } }),
    )
    .mockResolvedValueOnce(Response.json({}))
    .mockResolvedValueOnce(Response.json(SESION))
  const { apiFetch, obtenerUsuarioSesion } = await import('./sesion')
  expect((await apiFetch('/api/auth/me')).ok).toBe(true)
  expect(red.mock.calls.map(([url]) => url)).toEqual([
    '/api/auth/me',
    '/api/auth/refresh',
    '/api/auth/me',
  ])
  expect(obtenerUsuarioSesion()?.id).toBe('u')
})
