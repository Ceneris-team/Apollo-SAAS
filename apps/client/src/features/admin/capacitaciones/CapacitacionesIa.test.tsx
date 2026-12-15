// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { CapacitacionesPage } from './CapacitacionesPage'

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }))
vi.mock('../../../shared/lib/sesion', () => ({
  apiFetch,
  obtenerUsuarioSesion: () => ({ role: 'ADMINISTRADOR_EMPRESA', id: 'admin', tenantId: 'empresa' }),
}))
vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))
vi.mock('../../../shared/components/layout/TituloPagina', () => ({ TituloPagina: () => null }))

afterEach(() => {
  cleanup()
  sessionStorage.clear()
  apiFetch.mockReset()
})

test('muestra la salida cruda antes de confirmar y envía solo el identificador al worker', async () => {
  const crudo = '{ "ficha": inválida'
  apiFetch.mockImplementation(async (ruta: string) => {
    if (ruta.endsWith('/vista-previa')) return Response.json({ id: 'previa', json: crudo })
    if (ruta.endsWith('/propuestas-ia')) return Response.json({ id: 'previa' }, { status: 202 })
    if (ruta.endsWith('/previa'))
      return Response.json({
        id: 'previa',
        paso: 'FALLIDO',
        informe: [],
        mensaje: 'Salida inválida',
      })
    return Response.json([])
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CapacitacionesPage asistida />
    </QueryClientProvider>,
  )
  fireEvent.change(screen.getByLabelText('Tema de la capacitación'), {
    target: { value: 'Trabajo seguro en altura' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Generar propuesta' }))
  expect(await screen.findByText(crudo)).toBeTruthy()
  expect(apiFetch.mock.calls.map(([ruta]) => ruta)).not.toContain(
    '/api/capacitaciones/propuestas-ia',
  )
  fireEvent.click(screen.getByRole('button', { name: 'Validar y crear borrador' }))
  expect(await screen.findByText('Salida inválida')).toBeTruthy()
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/capacitaciones/propuestas-ia',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ vistaPreviaId: 'previa' }) }),
  )
})

test('carga el examen de prueba sin pedir un tema', async () => {
  apiFetch.mockImplementation(async (ruta: string) =>
    Response.json(ruta.endsWith('/vista-previa') ? { id: 'ejemplo', json: '{"ficha":{}}' } : []),
  )
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CapacitacionesPage asistida />
    </QueryClientProvider>,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Cargar examen de prueba' }))
  expect(
    await screen.findByRole('heading', { name: 'Vista previa del examen de prueba' }),
  ).toBeTruthy()
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/capacitaciones/propuestas-ia/vista-previa',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ ejemplo: true }) }),
  )
})
