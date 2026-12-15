// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { PesosNotaDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { PesosNotaPage } from './PesosNotaPage'
import { diferenciaPesos, pesosProporcionales } from './pesosNota'
import { materialApi } from './subidaMaterial'

vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../../shared/lib/sesion', () => ({
  obtenerUsuarioSesion: () => ({ role: 'SUPERVISOR' }),
}))
vi.mock('./subidaMaterial', () => ({ materialApi: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const datos: PesosNotaDto = {
  capacitacion: { id: 'curso', titulo: 'Uso de EPP', estado: 'DRAFT', editable: true },
  notaMinima: 11,
  redondeo: 'DOS_DECIMALES',
  actividades: [
    { id: 'v1', tipo: 'VIDEO', titulo: 'Video de bienvenida', elementos: 1 },
    { id: 'j1', tipo: 'JUEGO', titulo: 'Ordena los pasos', elementos: 3 },
    { id: 'EVALUACION', tipo: 'EVALUACION', titulo: 'Evaluación final', elementos: 6 },
  ],
  pesos: null,
  error: null,
}

function abrir(respuesta: PesosNotaDto = datos) {
  vi.mocked(materialApi).mockResolvedValue(respuesta)
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PesosNotaPage cursoId="curso" />
    </QueryClientProvider>,
  )
}

test('sin pesos guardados propone el mismo reparto de hoy (cada pregunta igual)', () => {
  expect(pesosProporcionales(datos.actividades)).toEqual({ v1: '10', j1: '30', EVALUACION: '60' })
  expect(
    pesosProporcionales([
      { id: 'a', tipo: 'VIDEO', titulo: 'A', elementos: 1 },
      { id: 'b', tipo: 'VIDEO', titulo: 'B', elementos: 1 },
      { id: 'c', tipo: 'VIDEO', titulo: 'C', elementos: 1 },
    ]),
  ).toEqual({ a: '33.33', b: '33.33', c: '33.34' })
})

test('diferenciaPesos acepta coma decimal y rechaza valores no válidos', () => {
  expect(diferenciaPesos({ a: '33,33', b: '66.67' })).toBe(0)
  expect(diferenciaPesos({ a: '40', b: '50' })).toBe(1000)
  expect(diferenciaPesos({ a: '40.123', b: '60' })).toBeNull()
  expect(diferenciaPesos({ a: '', b: '100' })).toBeNull()
})

test('CA1: no deja guardar si la suma no es 100 % e indica la diferencia', async () => {
  abrir()
  const video = await screen.findByLabelText('Video de bienvenida')
  expect(screen.getByText('Los pesos suman 100 %.')).toBeTruthy()

  fireEvent.change(video, { target: { value: '0' } })
  expect(screen.getByText('Los pesos suman 90 %: faltan 10 %.')).toBeTruthy()
  const guardar = screen.getByRole('button', { name: 'Guardar pesos' }) as HTMLButtonElement
  expect(guardar.disabled).toBe(true)

  fireEvent.change(screen.getByLabelText('Evaluación final'), { target: { value: '75,5' } })
  expect(screen.getByText('Los pesos suman 105,5 %: sobran 5,5 %.')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Evaluación final'), { target: { value: '70' } })
  expect(guardar.disabled).toBe(false)

  fireEvent.click(screen.getByLabelText(/Entero \(desde ,5 sube\)/))
  vi.mocked(materialApi).mockResolvedValue({
    ...datos,
    pesos: { v1: 0, j1: 30, EVALUACION: 70 },
    redondeo: 'ENTERO_MEDIO_ARRIBA',
  })
  fireEvent.click(guardar)
  await waitFor(() =>
    expect(materialApi).toHaveBeenLastCalledWith('/api/capacitaciones/curso/pesos-nota', 'PUT', {
      pesos: { v1: 0, j1: 30, EVALUACION: 70 },
      redondeo: 'ENTERO_MEDIO_ARRIBA',
    }),
  )
  expect(await screen.findByRole('button', { name: 'Volver a pesos iguales' })).toBeTruthy()
})

test('en una capacitación publicada los pesos son de solo lectura', async () => {
  abrir({
    ...datos,
    capacitacion: { ...datos.capacitacion, estado: 'PUBLISHED', editable: false },
    pesos: { v1: 20, j1: 20, EVALUACION: 60 },
  })
  const video = (await screen.findByLabelText('Video de bienvenida')) as HTMLInputElement
  expect(video.value).toBe('20')
  expect(video.readOnly).toBe(true)
  expect(screen.queryByRole('button', { name: 'Guardar pesos' })).toBeNull()
})
