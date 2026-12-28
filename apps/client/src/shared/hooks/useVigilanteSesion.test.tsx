// @vitest-environment jsdom
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { obtenerUsuarioSesion } from '../lib/sesion'
import { useVigilanteSesion } from './useVigilanteSesion'

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  vi.unstubAllGlobals()
})

test.each(['ADMINISTRADOR_EMPRESA', 'SUPERVISOR', 'TRABAJADOR'])(
  'recupera el usuario %s en una pestaña sin sesión almacenada',
  async (role) => {
    const fetch = vi.fn().mockImplementation(async () =>
      Response.json({
        id: 'usuario',
        username: 'demo',
        role,
        tenantId: 'empresa',
        debeCambiarPassword: false,
      }),
    )
    vi.stubGlobal('fetch', fetch)
    expect(obtenerUsuarioSesion()).toBeNull()
    const { result } = renderHook(useVigilanteSesion)
    expect(result.current.estado).toBe('verificando')
    await waitFor(() => expect(result.current.estado).toBe('lista'))
    expect(result.current.usuario?.role).toBe(role)
    expect(obtenerUsuarioSesion()?.role).toBe(role)
    expect(fetch).toHaveBeenCalledWith('/api/auth/me', { credentials: 'include' })
  },
)

test.each([
  { status: 401, message: 'Tu sesión no es válida o expiró.' },
  { status: 403, message: 'Tu usuario está desactivado.' },
  { status: 403, message: 'Tu empresa está suspendida en la plataforma.' },
])('mantiene la carga mientras redirige al login por $message', async ({ status, message }) => {
  const fetch = vi.fn((url: string) =>
    url === '/api/auth/logout'
      ? new Promise<Response>(() => {})
      : Promise.resolve(Response.json({ message }, { status })),
  )
  vi.stubGlobal('fetch', fetch)
  const { result } = renderHook(useVigilanteSesion)
  await act(async () => {
    await waitFor(() =>
      expect(fetch).toHaveBeenCalledWith('/api/auth/logout', {
        method: 'POST',
        credentials: 'include',
      }),
    )
  })
  expect(result.current).toEqual({ estado: 'verificando', usuario: null })
})

test.each([
  ['error del servidor', () => Promise.resolve(Response.json({}, { status: 500 }))],
  ['sin conexión', () => Promise.reject(new TypeError('Sin conexión'))],
])('permite reintentar si hay %s', async (_caso, consultar) => {
  const fetch = vi.fn(consultar)
  vi.stubGlobal('fetch', fetch)
  const { result } = renderHook(useVigilanteSesion)

  await waitFor(() => expect(result.current.estado).toBe('error'))
  expect(fetch).toHaveBeenCalledTimes(1)
})
