// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { apiFetch } from '../../../shared/lib/sesion'
import { MatrizPuestosPage } from './MatrizPuestosPage'

vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../../shared/components/layout/TituloPagina', () => ({
  TituloPagina: ({ titulo }: { titulo: string }) => <h1>{titulo}</h1>,
}))
vi.mock('../../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(),
  obtenerUsuarioSesion: () => ({ role: 'ADMINISTRADOR_EMPRESA' }),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.unstubAllGlobals()
})

test('ofrece plazo opcional al asignar y permite editar o quitar fechas desde la matriz', async () => {
  vi.stubGlobal(
    'ResizeObserver',
    class {
      observe() {}
      disconnect() {}
    },
  )
  const matriz = {
    capacitaciones: [
      { id: 'nuevo', titulo: 'EPP' },
      { id: 'existente', titulo: 'Altura' },
    ],
    puestos: [
      {
        id: 'puesto',
        nombre: 'Operario',
        area: null,
        disponible: true,
        obligatorias: ['existente'],
        fechasLimite: { existente: '2099-12-21' },
      },
    ],
  }
  vi.mocked(apiFetch).mockImplementation(async (_, init) =>
    init?.method === 'PUT' ? new Response(null, { status: 200 }) : Response.json(matriz),
  )
  render(<MatrizPuestosPage />)
  fireEvent.click(await screen.findByRole('checkbox', { name: 'EPP para Operario' }))
  let modal = within(await screen.findByRole('dialog', { name: 'Configurar fecha límite' }))
  expect(
    (modal.getByLabelText('Fecha límite del puesto (opcional)') as HTMLInputElement).value,
  ).toBe('')
  fireEvent.click(modal.getByRole('button', { name: 'Aplicar sin fecha' }))
  expect(
    (screen.getByRole('checkbox', { name: 'EPP para Operario' }) as HTMLInputElement).checked,
  ).toBe(true)

  fireEvent.click(screen.getByRole('button', { name: 'Editar fecha límite de EPP para Operario' }))
  modal = within(await screen.findByRole('dialog', { name: 'Configurar fecha límite' }))
  fireEvent.change(modal.getByLabelText('Fecha límite del puesto (opcional)'), {
    target: { value: '2099-12-20' },
  })
  fireEvent.click(modal.getByRole('button', { name: 'Aplicar fecha' }))
  expect(screen.getByText('20/12/2099')).toBeTruthy()

  fireEvent.click(
    screen.getByRole('button', { name: 'Editar fecha límite de Altura para Operario' }),
  )
  modal = within(await screen.findByRole('dialog', { name: 'Configurar fecha límite' }))
  expect(
    (modal.getByLabelText('Fecha límite del puesto (opcional)') as HTMLInputElement).value,
  ).toBe('2099-12-21')
  fireEvent.click(modal.getByRole('button', { name: 'Quitar fecha límite' }))
  fireEvent.click(modal.getByRole('button', { name: 'Aplicar sin fecha' }))
  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambios' }))
  await waitFor(() => expect(screen.getByText('Se guardaron las asignaciones.')).toBeTruthy())
  const [, opciones] = vi.mocked(apiFetch).mock.calls[1]
  expect(JSON.parse(String(opciones?.body))).toEqual({
    cambios: [
      { puestoId: 'puesto', capacitacionId: 'nuevo', obligatoria: true, fechaLimite: '2099-12-20' },
      { puestoId: 'puesto', capacitacionId: 'existente', obligatoria: true, fechaLimite: null },
    ],
  })
})
