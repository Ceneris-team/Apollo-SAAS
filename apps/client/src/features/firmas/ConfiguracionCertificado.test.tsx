// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { ConfiguracionCertificado } from './ConfiguracionCertificado'

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }))

vi.mock('../../shared/lib/sesion', () => ({
  apiFetch,
  obtenerUsuarioSesion: () => ({ id: 'admin', tenantId: 'empresa' }),
}))

afterEach(() => {
  cleanup()
  apiFetch.mockReset()
  vi.unstubAllGlobals()
})

test('ofrece dos espacios por curso, evita repetir firmantes y guarda el orden elegido', async () => {
  apiFetch.mockImplementation(async (ruta: string, opciones?: RequestInit) => {
    if (opciones?.method === 'PUT') return Response.json(JSON.parse(opciones.body as string))
    if (ruta === '/api/firmas') {
      return Response.json([
        { id: 'ana', nombre: 'Ana', cargo: 'Gerencia', cursos: 0 },
        { id: 'luis', nombre: 'Luis', cargo: 'Dirección', cursos: 0 },
        { id: 'ines', nombre: 'Inés', cargo: 'Operaciones', cursos: 0 },
      ])
    }
    return Response.json({ fechaLimite: null, firmaIds: [] })
  })
  const cliente = new QueryClient()
  render(
    <QueryClientProvider client={cliente}>
      <ConfiguracionCertificado cursoId="curso" />
    </QueryClientProvider>,
  )
  const primera = await screen.findByRole('combobox', { name: 'Firma 1' })
  const segunda = screen.getByRole('combobox', { name: 'Firma 2' })
  expect(screen.getAllByRole('combobox')).toHaveLength(2)
  fireEvent.change(primera, { target: { value: 'luis' } })
  expect(within(segunda).queryByRole('option', { name: /Luis/ })).toBeNull()
  fireEvent.change(segunda, { target: { value: 'ines' } })
  expect(screen.getByRole('img', { name: 'Firma de Inés' })).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar fecha y firmas' }))
  await screen.findByText('Configuración guardada.')
  const enviar = apiFetch.mock.calls.find(([, opciones]) => opciones.method === 'PUT')?.[1]
  expect(JSON.parse(enviar?.body)).toEqual({ fechaLimite: null, firmaIds: ['luis', 'ines'] })
})
