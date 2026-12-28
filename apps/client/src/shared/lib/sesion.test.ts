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

function simularTurnosEntrePestanas() {
  let turno = Promise.resolve()
  vi.stubGlobal('navigator', {
    locks: {
      request: (_nombre: string, operacion: () => Promise<unknown>) => {
        const pendiente = turno.then(operacion)
        turno = pendiente.then(
          () => undefined,
          () => undefined,
        )
        return pendiente
      },
    },
  })
}

async function cargarPestanas(cantidad: number) {
  const pestañas = []
  for (let i = 0; i < cantidad; i += 1) {
    vi.resetModules()
    pestañas.push(await import('./sesion'))
  }
  return pestañas
}

test.each([2, 4])('DEF-235: %i pestañas comparten una renovación', async (cantidad) => {
  simularTurnosEntrePestanas()
  const pestañas = await cargarPestanas(cantidad)

  let renovaciones = 0
  red.mockImplementation(async (url: string) => {
    if (url === '/api/auth/refresh') {
      renovaciones += 1
      return Response.json({}, { status: renovaciones === 1 ? 200 : 401 })
    }
    if (url === '/api/auth/logout') return new Promise<Response>(() => {})
    return renovaciones === 1
      ? Response.json(SESION)
      : Response.json({}, { status: 401, headers: { 'X-Auth-Refresh': 'required' } })
  })

  const respuestas = await Promise.all(pestañas.map(({ apiFetch }) => apiFetch('/api/auth/me')))
  expect(respuestas.map(({ status }) => status)).toEqual(Array<number>(cantidad).fill(200))
  expect(renovaciones).toBe(1)
  expect(red.mock.calls.map(([url]) => url)).not.toContain('/api/auth/logout')
})

test('DEF-235: si la renovación no es válida, ambas pestañas inician la redirección', async () => {
  simularTurnosEntrePestanas()
  const pestañas = await cargarPestanas(2)
  red.mockImplementation(async (url: string) => {
    if (url === '/api/auth/logout') return new Promise<Response>(() => {})
    return Response.json({}, { status: 401, headers: { 'X-Auth-Refresh': 'required' } })
  })

  const redirecciones = await Promise.all(
    pestañas.map(async ({ apiFetch, seInicioRedireccionSesion }) =>
      seInicioRedireccionSesion(await apiFetch('/api/auth/me')),
    ),
  )
  expect(redirecciones).toEqual([true, true])
  expect(red.mock.calls.filter(([url]) => url === '/api/auth/logout')).toHaveLength(2)
})

test.each([
  ['/api/auth/me', true],
  ['/api/auth/me', false],
  ['/api/auth/refresh', true],
  ['/api/auth/refresh', false],
] as const)(
  'DEF-239: %s con fallo de red %s permite reintentar sin cerrar la sesión',
  async (ruta, sinRed) => {
    simularTurnosEntrePestanas()
    const { apiFetch, seInicioRedireccionSesion } = await import('./sesion')
    let falloPendiente = true
    let renovada = false
    red.mockImplementation(async (url: string) => {
      if (url === '/api/auth/logout') return new Promise<Response>(() => {})
      if (url === ruta && falloPendiente) {
        falloPendiente = false
        if (sinRed) throw new TypeError('Failed to fetch')
        return new Response(null, { status: 500 })
      }
      if (url === '/api/auth/refresh') {
        renovada = true
        return Response.json({})
      }
      if (renovada) return Response.json(SESION)
      return new Response(null, { status: 401, headers: { 'X-Auth-Refresh': 'required' } })
    })

    const abrir = () => apiFetch(CURSO)
    if (sinRed) {
      await expect(abrir()).rejects.toThrow(TypeError)
    } else {
      const respuesta = await abrir()
      expect(respuesta.status).toBe(500)
      expect(seInicioRedireccionSesion(respuesta)).toBe(false)
    }
    expect(red.mock.calls.map(([url]) => url)).not.toContain('/api/auth/logout')
    expect((await abrir()).status).toBe(200)
  },
)
