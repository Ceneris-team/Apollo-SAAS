// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ContextoModoTema } from '../../../shared/lib/modoTema'
import { LoginPage } from './LoginPage'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

it.each([
  [' Nueva-Empresa ', { subdominio: 'nueva-empresa' }],
  ['', {}],
])(
  'envía la empresa elegida (%s) al iniciar sesión desde la URL compartida',
  async (empresa, datos) => {
    vi.stubEnv('VITE_APOLLO_DEFAULT_TENANT', 'demo')
    const fetchLogin = vi.fn<typeof fetch>().mockResolvedValue(new Response(null, { status: 401 }))
    vi.stubGlobal('fetch', fetchLogin)
    render(
      <ContextoModoTema.Provider value={{ modo: 'light', resuelto: 'light', cambiarModo: vi.fn() }}>
        <LoginPage />
      </ContextoModoTema.Provider>,
    )

    const campoEmpresa = screen.getByRole<HTMLInputElement>('textbox', {
      name: 'Subdominio de la empresa',
    })
    expect(campoEmpresa.value).toBe('demo')
    fireEvent.change(campoEmpresa, {
      target: { value: empresa },
    })
    fireEvent.change(screen.getByRole('textbox', { name: 'Usuario' }), {
      target: { value: 'ana.demo' },
    })
    fireEvent.change(screen.getByLabelText('Contraseña', { exact: true }), {
      target: { value: 'Temporal123' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Ingresar' }))

    await screen.findByText('Usuario o contraseña incorrectos.')
    expect(fetchLogin).toHaveBeenCalledWith(
      '/api/auth/login',
      expect.objectContaining({
        body: JSON.stringify({ usuario: 'ana.demo', password: 'Temporal123', ...datos }),
      }),
    )
  },
)
