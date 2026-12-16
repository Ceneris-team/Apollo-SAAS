// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch } from '../../../shared/lib/sesion'
import { CertificadoConfigPage } from './CertificadoConfigPage'

vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(),
  obtenerUsuarioSesion: () => ({ id: 'admin', tenantId: 'empresa' }),
}))

afterEach(() => {
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('elige hasta dos firmantes del catálogo y envía sus IDs en orden', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:certificado'
      static revokeObjectURL = () => {}
    },
  )
  const peticiones = vi.mocked(apiFetch)
  peticiones.mockImplementation(async (ruta, opciones) => {
    if (ruta === '/api/firmas')
      return Response.json([
        { id: 'ana', nombre: 'Ana', cargo: 'Dirección', cursos: 0 },
        { id: 'luis', nombre: 'Luis', cargo: 'Gerencia', cursos: 1 },
        { id: 'sara', nombre: 'Sara', cargo: 'Jefatura', cursos: 0 },
        { id: 'incompleto', nombre: 'Juan', cargo: '', sinImagen: true, cursos: 0 },
      ])
    if (ruta.endsWith('/vista-previa')) return new Response(new Blob(['PDF']))
    if (opciones?.method === 'PUT') {
      return Response.json({ ...JSON.parse(String(opciones.body)), maximo: 2 })
    }
    return Response.json({ firmaIds: [], maximo: 2 })
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CertificadoConfigPage />
    </QueryClientProvider>,
  )
  const primero = await screen.findByRole('combobox', { name: 'Firmante 1' })
  const segundo = screen.getByRole('combobox', { name: 'Firmante 2' })
  expect(screen.getAllByRole('combobox')).toHaveLength(2)
  for (const opcion of screen.getAllByRole<HTMLOptionElement>('option', { name: 'Juan' })) {
    expect(opcion.disabled).toBe(true)
  }
  fireEvent.change(primero, { target: { value: 'luis' } })
  fireEvent.change(segundo, { target: { value: 'ana' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await screen.findByRole('img', { name: 'Firma de Luis' })
  const guardado = peticiones.mock.calls.find(([, opciones]) => opciones?.method === 'PUT')
  expect(guardado?.[0]).toBe('/api/configuracion-certificado/firmantes')
  expect(JSON.parse(String(guardado?.[1]?.body))).toEqual({ firmaIds: ['luis', 'ana'] })
})
