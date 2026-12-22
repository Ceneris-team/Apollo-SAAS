// @vitest-environment jsdom

import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { CapacitacionesPage } from './CapacitacionesPage'

const { apiFetch, notify } = vi.hoisted(() => ({
  apiFetch: vi.fn(),
  notify: { success: vi.fn(), error: vi.fn() },
}))
vi.mock('../../../shared/lib/toast', () => ({ notify }))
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
  notify.success.mockReset()
  notify.error.mockReset()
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
  expect(notify.error).toHaveBeenCalledWith(
    'La propuesta no pasó la validación',
    expect.objectContaining({ message: 'Salida inválida' }),
  )
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/capacitaciones/propuestas-ia',
    expect.objectContaining({ method: 'POST', body: JSON.stringify({ vistaPreviaId: 'previa' }) }),
  )
})

test('muestra el JSON fallido y abre una nueva salida corregida; notifica la validación final', async () => {
  sessionStorage.setItem('apollo-propuesta-ia:empresa:admin', 'fallida')
  apiFetch.mockImplementation(async (ruta: string) => {
    if (ruta.endsWith('/fallida/corregir'))
      return Response.json({ id: 'corregida', json: '{"ficha":"nueva"}' })
    if (ruta.endsWith('/fallida'))
      return Response.json({
        id: 'fallida',
        paso: 'FALLIDO',
        informe: [{ intento: 2, errores: [{ ruta: 'ficha', mensaje: 'Completa la ficha' }] }],
        json: '{"ficha":null}',
        origen: 'IA',
      })
    if (ruta.endsWith('/propuestas-ia')) return Response.json({ id: 'corregida' })
    if (ruta.endsWith('/corregida'))
      return Response.json({ id: 'corregida', paso: 'COMPLETO', informe: [], cursoId: 'curso' })
    return Response.json([])
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <CapacitacionesPage asistida />
    </QueryClientProvider>,
  )
  fireEvent.click(await screen.findByText('Ver JSON generado'))
  expect(screen.getByText('{"ficha":null}')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Instrucciones adicionales para la IA (opcional)'), {
    target: { value: 'Ajusta el objetivo' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Corregir con IA' }))
  expect(await screen.findByText('{"ficha":"nueva"}')).toBeTruthy()
  expect(apiFetch).toHaveBeenCalledWith(
    '/api/capacitaciones/propuestas-ia/fallida/corregir',
    expect.objectContaining({ body: JSON.stringify({ instrucciones: 'Ajusta el objetivo' }) }),
  )
  fireEvent.click(screen.getByRole('button', { name: 'Validar y crear borrador' }))
  expect(await screen.findByText('Validación aprobada · Borrador creado')).toBeTruthy()
  expect(notify.success).toHaveBeenCalledWith('Validación aprobada', expect.any(String))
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
