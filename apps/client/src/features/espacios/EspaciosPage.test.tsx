// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch } from '../../shared/lib/sesion'
import { ReportesPage } from './EspaciosPage'

vi.mock('../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))
vi.mock('../admin/usuarios/usuariosApi', () => ({ listarCatalogo: vi.fn().mockResolvedValue([]) }))
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('administrador ve las capacitaciones vencidas sin iniciar y puede filtrar por plazo', async () => {
  vi.mocked(apiFetch).mockResolvedValue(
    Response.json({
      items: [],
      pagina: 1,
      siguiente: false,
      alcance: null,
    }),
  )
  vi.mocked(apiFetch).mockImplementation(async () =>
    Response.json({
      items: [
        {
          id: 'trabajador:curso',
          trabajador: 'Ana',
          sede: 'Arequipa',
          area: 'SST',
          capacitacion: 'Inducción',
          nota: null,
          avance: 0,
          aprobada: false,
          estado: 'PENDIENTE',
          fechaLimite: '2026-12-15',
          diasRestantes: -2,
          urgencia: 'VENCIDA',
        },
      ],
      pagina: 1,
      siguiente: false,
      alcance: null,
    }),
  )
  render(<ReportesPage rol="ADMINISTRADOR_EMPRESA" />)
  expect(await screen.findByText('Inducción')).toBeTruthy()
  expect(screen.getByText('Sin nota · Sin empezar')).toBeTruthy()
  expect(screen.getByText('Vencida · 2 días de retraso')).toBeTruthy()
  expect(screen.getByText('Fecha límite: 15/12/2026')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Estado del plazo'), { target: { value: 'VENCIDA' } })
  await waitFor(() =>
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/espacios/reportes?pagina=1&estado=VENCIDA',
      expect.anything(),
    ),
  )
})
