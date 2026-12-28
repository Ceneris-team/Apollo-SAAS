// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { ReactNode } from 'react'
import type { ConsumoPlataformaDto } from '@apollo/shared/src/dtos/consumo-plataforma.dto'

const { consultar, descargar } = vi.hoisted(() => ({
  consultar: vi.fn(),
  descargar: vi.fn(),
}))

vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('./consumoApi', () => ({ consultarConsumo: consultar, descargarConsumoExcel: descargar }))

import { ConsumoPage } from './ConsumoPage'

const datos: ConsumoPlataformaDto = {
  mes: '2026-12',
  almacenamientoConsultadoEn: '2026-12-28T12:00:00.000Z',
  empresas: [
    {
      empresaId: 'empresa-1',
      empresa: 'Alfa',
      ruc: '20123456789',
      tokensEntrada: 1000,
      tokensSalida: 250,
      tokensTotales: 1250,
      costoEstimadoUsd: 0.001234,
      almacenamientoBytes: 2_000_000_000,
      almacenamientoGb: 2,
    },
  ],
  totales: {
    tokensEntrada: 1000,
    tokensSalida: 250,
    tokensTotales: 1250,
    costoEstimadoUsd: 0.001234,
    almacenamientoBytes: 2_000_000_000,
    almacenamientoGb: 2,
  },
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('HU-04: muestra las métricas por empresa y permite exportar el mes elegido', async () => {
  consultar.mockResolvedValue(datos)
  render(<ConsumoPage />)

  expect(await screen.findByText('Alfa')).toBeTruthy()
  expect(screen.getAllByText('1,250').length).toBeGreaterThan(0)
  expect(screen.getAllByText('$0.001234').length).toBeGreaterThan(0)
  expect(screen.getAllByText('2.000 GB').length).toBeGreaterThan(0)
  expect(screen.getAllByText(/almacenamiento actual/i).length).toBeGreaterThan(0)

  const mes = screen.getByLabelText('Mes de consumo de IA')
  fireEvent.change(mes, { target: { value: '2026-11' } })
  await vi.waitFor(() => expect(consultar).toHaveBeenCalledWith('2026-11'))

  const botonExportar = screen.getByRole('button', { name: 'Exportar Excel' }) as HTMLButtonElement
  await vi.waitFor(() => expect(botonExportar.disabled).toBe(false))
  fireEvent.click(botonExportar)
  await vi.waitFor(() => expect(descargar).toHaveBeenCalledWith('2026-11'))
})
