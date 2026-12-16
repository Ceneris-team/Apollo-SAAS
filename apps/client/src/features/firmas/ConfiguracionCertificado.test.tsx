// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { StrictMode, type ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { CertificadoConfigPage } from '../admin/certificado/CertificadoConfigPage'
import { ConfiguracionCertificado } from './ConfiguracionCertificado'

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }))

vi.mock('../../shared/lib/sesion', () => ({
  apiFetch,
  obtenerUsuarioSesion: () => ({ id: 'admin', tenantId: 'empresa' }),
}))
vi.mock('../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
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

test('impide añadir un tercer firmante predeterminado de empresa', async () => {
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:certificado'
      static revokeObjectURL = vi.fn()
    },
  )
  let responderPrimera!: (respuesta: Response) => void
  const primeraConsulta = new Promise<Response>((resolver) => {
    responderPrimera = resolver
  })
  let consultasFirmantes = 0
  apiFetch.mockImplementation(async (ruta: string) => {
    if (ruta.endsWith('/vista-previa')) return new Response(new Blob())
    consultasFirmantes += 1
    return consultasFirmantes === 1 ? primeraConsulta : Response.json({ firmantes: [], maximo: 2 })
  })
  render(
    <StrictMode>
      <CertificadoConfigPage />
    </StrictMode>,
  )
  const agregar = await screen.findByRole<HTMLButtonElement>('button', { name: 'Agregar firmante' })
  fireEvent.click(agregar)
  fireEvent.click(agregar)
  await act(async () => {
    responderPrimera(Response.json({ firmantes: [], maximo: 2 }))
  })
  expect(agregar.disabled).toBe(true)
  expect(screen.getByText('2 de 2')).toBeTruthy()
  expect(screen.queryByRole('group', { name: 'Firmante 3' })).toBeNull()
})
