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
      tokensCacheLectura: 40000,
      tokensCacheEscritura: 500,
      tokensTotales: 41750,
      costoEstimadoUsd: 0.001234,
      almacenamientoBytes: 2_000_000_000,
      almacenamientoGb: 2,
    },
  ],
  totales: {
    tokensEntrada: 1000,
    tokensSalida: 250,
    tokensCacheLectura: 40000,
    tokensCacheEscritura: 500,
    tokensTotales: 41750,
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
  expect(screen.getAllByText('41,750').length).toBeGreaterThan(0)
  expect(screen.getAllByText('$0.001234').length).toBeGreaterThan(0)
  expect(screen.getAllByText('2.000 GB').length).toBeGreaterThan(0)
  expect(screen.getAllByText(/almacenamiento del mes/i).length).toBeGreaterThan(0)

  const mes = screen.getByLabelText('Mes de consumo de IA')
  fireEvent.change(mes, { target: { value: '2026-11' } })
  await vi.waitFor(() => expect(consultar).toHaveBeenCalledWith('2026-11'))

  const botonExportar = screen.getByRole('button', { name: 'Exportar Excel' }) as HTMLButtonElement
  await vi.waitFor(() => expect(botonExportar.disabled).toBe(false))
  fireEvent.click(botonExportar)
  await vi.waitFor(() => expect(descargar).toHaveBeenCalledWith('2026-11'))
})

test('DEF-249: un error de carga muestra Reintentar y no afirma que no hay empresas', async () => {
  consultar
    .mockRejectedValueOnce(new Error('No se pudo cargar el consumo.'))
    .mockResolvedValueOnce(datos)
  render(<ConsumoPage />)

  expect(await screen.findByText('No se pudo cargar el consumo.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Reintentar' })).toBeTruthy()
  expect(screen.queryByText('No hay empresas para mostrar.')).toBeNull()
  expect(screen.queryByText('0 empresas')).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByText('Alfa')).toBeTruthy()
  expect(screen.queryByText('No se pudo cargar el consumo.')).toBeNull()
})

test('DEF-249: una lista vacía real sí muestra el estado vacío', async () => {
  consultar.mockResolvedValue({
    ...datos,
    empresas: [],
    totales: {
      ...datos.totales,
      tokensEntrada: 0,
      tokensSalida: 0,
      tokensCacheLectura: 0,
      tokensCacheEscritura: 0,
      tokensTotales: 0,
      almacenamientoBytes: 0,
      almacenamientoGb: 0,
    },
  })
  render(<ConsumoPage />)
  expect(await screen.findByText('No hay empresas para mostrar.')).toBeTruthy()
})

test('DEF-250: exportar limpia el error anterior y no deja el aviso tras una exportación exitosa', async () => {
  consultar.mockResolvedValue(datos)
  descargar
    .mockRejectedValueOnce(new Error('No se pudo exportar el consumo.'))
    .mockResolvedValueOnce(undefined)
  render(<ConsumoPage />)
  await screen.findByText('Alfa')

  fireEvent.click(screen.getByRole('button', { name: 'Exportar Excel' }))
  expect(await screen.findByText('No se pudo exportar el consumo.')).toBeTruthy()

  fireEvent.click(screen.getByRole('button', { name: 'Exportar Excel' }))
  await vi.waitFor(() => expect(descargar).toHaveBeenCalledTimes(2))
  expect(screen.queryByText('No se pudo exportar el consumo.')).toBeNull()
})

test('DEF-261: un fallo de exportación conserva la tabla y Reintentar vuelve a exportar', async () => {
  consultar.mockResolvedValue(datos)
  descargar
    .mockRejectedValueOnce(new Error('No se pudo exportar el consumo.'))
    .mockResolvedValueOnce(undefined)
  render(<ConsumoPage />)
  await screen.findByText('Alfa')

  fireEvent.click(screen.getByRole('button', { name: 'Exportar Excel' }))
  expect(await screen.findByText('No se pudo exportar el consumo.')).toBeTruthy()
  expect(screen.getByText('Alfa')).toBeTruthy()
  expect(screen.queryByText('No hay empresas para mostrar.')).toBeNull()

  const reintentos = screen.getAllByRole('button', { name: 'Reintentar' })
  fireEvent.click(reintentos.at(-1)!)
  await vi.waitFor(() => expect(descargar).toHaveBeenCalledTimes(2))
  expect(consultar).toHaveBeenCalledTimes(1)
})
