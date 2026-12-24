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

test('mantiene la carga mientras termina la redirección de una sesión inválida', async () => {
  const fetch = vi.fn((url: string) =>
    url === '/api/auth/logout'
      ? new Promise<Response>(() => {})
      : Promise.resolve(Response.json({}, { status: 401 })),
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
