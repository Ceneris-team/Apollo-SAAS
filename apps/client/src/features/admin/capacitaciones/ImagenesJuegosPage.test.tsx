// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import { ImagenesJuegosPage } from './ImagenesJuegosPage'
import { materialApi } from './subidaMaterial'

vi.mock('./subidaMaterial', () => ({ materialApi: vi.fn() }))
vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test('muestra el juego y el estado de cada espacio aunque compartan identificador', async () => {
  vi.mocked(materialApi).mockResolvedValue({
    titulo: 'Prevención de riesgos',
    imagenes: [
      {
        id: 'foto-1',
        descripcion: 'Una salida de emergencia despejada.',
        juegoId: 'orden',
        juegoTitulo: 'Orden de evacuación',
        completada: false,
      },
      {
        id: 'foto-1',
        descripcion: 'Una zona de trabajo señalizada.',
        juegoId: 'escenario',
        juegoTitulo: 'Decisiones en el taller',
        completada: true,
      },
    ],
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImagenesJuegosPage cursoId="curso" rol="SUPERVISOR" />
    </QueryClientProvider>,
  )

  const lista = within(await screen.findByRole('region', { name: 'Imágenes de los juegos' }))
  await lista.findByText('Una salida de emergencia despejada.')
  const [pendiente, completada] = lista.getAllByRole('listitem')
  expect(within(pendiente).getByText('Pendiente')).toBeTruthy()
  expect(
    within(pendiente).getByRole('link', { name: 'Orden de evacuación' }).getAttribute('href'),
  ).toBe('/supervisor/capacitaciones/curso/capsulas/orden/juego')
  expect(within(completada).getByText('Completado')).toBeTruthy()
  expect(within(completada).getByText('Una zona de trabajo señalizada.')).toBeTruthy()
  expect(within(completada).getByRole('link', { name: 'Decisiones en el taller' })).toBeTruthy()
})
