// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { FirmaCertificadoDto } from '@apollo/shared/src/dtos/firmas.dto'
import { afterEach, expect, test, vi } from 'vitest'
import { FirmasPage } from './FirmasPage'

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

function renderCatalogo() {
  const cliente = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <QueryClientProvider client={cliente}>
      <FirmasPage rol="ADMINISTRADOR_EMPRESA" />
    </QueryClientProvider>,
  )
}

test('registra con imagen, actualiza el catálogo al editar y permite eliminar la firma sin uso', async () => {
  let catalogo: FirmaCertificadoDto[] = []
  apiFetch.mockImplementation(async (ruta: string, opciones?: RequestInit) => {
    if (opciones?.method === 'POST' || opciones?.method === 'PATCH') {
      const datos = opciones.body as FormData
      catalogo = [
        {
          id: 'firma-1',
          nombre: String(datos.get('nombre')),
          cargo: String(datos.get('cargo')),
          cursos: 0,
        },
      ]
      return Response.json({ id: 'firma-1' })
    }
    if (opciones?.method === 'DELETE') {
      catalogo = []
      return new Response(null, { status: 204 })
    }
    if (ruta === '/api/firmas') return Response.json(catalogo)
    throw new Error('Ruta inesperada ' + ruta)
  })
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:firma'
      static revokeObjectURL = vi.fn()
    },
  )
  renderCatalogo()
  await screen.findByText('Aún no hay firmantes')
  fireEvent.click(screen.getByRole('button', { name: 'Nueva firma' }))
  fireEvent.change(screen.getByLabelText('Nombre del firmante'), {
    target: { value: 'Ana Torres' },
  })
  fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'Gerencia' } })
  fireEvent.change(screen.getByLabelText('Archivo de la firma'), {
    target: { files: [new File(['firma'], 'firma.png', { type: 'image/png' })] },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar firma' }))
  await screen.findByRole('heading', { name: 'Ana Torres' })
  const crear = apiFetch.mock.calls.find(([, opciones]) => opciones.method === 'POST')?.[1]
  expect(crear?.body.get('imagen').name).toBe('firma.png')
  expect(screen.getByRole('img', { name: 'Firma de Ana Torres' }).getAttribute('src')).toMatch(
    /^\/api\/firmas\/firma-1\/imagen/,
  )

  fireEvent.click(screen.getByRole('button', { name: 'Editar firma de Ana Torres' }))
  fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'Dirección' } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar firma' }))
  await screen.findByText('Dirección')
  const editar = apiFetch.mock.calls.find(([, opciones]) => opciones.method === 'PATCH')?.[1]
  expect(editar?.body.has('imagen')).toBe(false)

  fireEvent.click(screen.getByRole('button', { name: 'Eliminar firma de Ana Torres' }))
  const confirmacion = screen.getByRole('alertdialog')
  fireEvent.click(within(confirmacion).getByRole('button', { name: 'Eliminar' }))
  await screen.findByText('Aún no hay firmantes')
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
})

test('identifica la firma en uso y deshabilita su eliminación', async () => {
  apiFetch.mockResolvedValue(
    Response.json([{ id: 'firma-1', nombre: 'Ana', cargo: 'Gerencia', cursos: 1 }]),
  )
  renderCatalogo()
  const eliminar = await screen.findByRole<HTMLButtonElement>('button', {
    name: 'Eliminar firma de Ana',
  })
  expect(eliminar.disabled).toBe(true)
  expect(screen.getByText('En uso en 1 curso')).toBeTruthy()
  expect(screen.getByText('Retírala de esos cursos para eliminarla.')).toBeTruthy()
})

test('muestra el rechazo de una firma sin trazo y permite guardar otra imagen', async () => {
  const mensaje = 'La imagen debe tener un trazo de firma visible.'
  let registrada = false
  apiFetch.mockImplementation(async (_ruta: string, opciones?: RequestInit) => {
    if (opciones?.method === 'POST') {
      const imagen = (opciones.body as FormData).get('imagen') as File
      if (imagen.name === 'vacia.png') return Response.json({ message: mensaje }, { status: 400 })
      registrada = true
      return Response.json({ id: 'firma-1' }, { status: 201 })
    }
    return Response.json(
      registrada ? [{ id: 'firma-1', nombre: 'Ana Torres', cargo: 'Gerencia', cursos: 0 }] : [],
    )
  })
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:firma'
      static revokeObjectURL = vi.fn()
    },
  )
  renderCatalogo()
  await screen.findByText('Aún no hay firmantes')
  fireEvent.click(screen.getByRole('button', { name: 'Nueva firma' }))
  fireEvent.change(screen.getByLabelText('Nombre del firmante'), {
    target: { value: 'Ana Torres' },
  })
  fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: 'Gerencia' } })
  const archivo = screen.getByLabelText('Archivo de la firma')
  const guardar = screen.getByRole('button', { name: 'Guardar firma' })
  fireEvent.change(archivo, {
    target: { files: [new File(['fondo'], 'vacia.png', { type: 'image/png' })] },
  })
  fireEvent.click(guardar)
  expect((await screen.findByRole('alert')).textContent).toBe(mensaje)
  expect(screen.getByLabelText<HTMLInputElement>('Nombre del firmante').value).toBe('Ana Torres')

  fireEvent.change(archivo, {
    target: { files: [new File(['trazo'], 'firma.png', { type: 'image/png' })] },
  })
  fireEvent.click(guardar)
  await screen.findByRole('heading', { name: 'Ana Torres' })
})
