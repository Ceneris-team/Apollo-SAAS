// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { ConsumoIaCapacitacionDto } from '@apollo/shared/src/dtos/capacitacion.dto'

const apiFetch = vi.hoisted(() => vi.fn())

vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('./CabeceraCapacitacion', () => ({
  CabeceraCapacitacion: ({ titulo }: { titulo: string }) => <h1>{titulo}</h1>,
}))
vi.mock('../../../shared/lib/sesion', () => ({
  apiFetch,
  obtenerUsuarioSesion: () => ({
    role: 'ADMINISTRADOR_EMPRESA',
    id: 'admin',
    tenantId: 'empresa',
  }),
}))

import { ConsumoIaPage } from './ConsumoIaPage'

const datos: ConsumoIaCapacitacionDto = {
  capacitacion: { id: 'curso', titulo: 'Seguridad en altura' },
  generaciones: [
    {
      id: 'uso-1',
      generacionId: 'generacion-1',
      propuestaId: null,
      proveedor: 'bedrock',
      modelo: 'sonnet',
      operacion: 'GENERAR_PAQUETE_CAPACITACION',
      tokensEntrada: 100,
      tokensSalida: 50,
      tokensCacheLectura: 40000,
      tokensCacheEscritura: 500,
      tokensTotales: 40650,
      costoEstimadoUsd: 0.123456,
      creadoEn: '2026-12-29T20:00:00.000Z',
    },
  ],
  totales: {
    llamadas: 1,
    tokensEntrada: 100,
    tokensSalida: 50,
    tokensCacheLectura: 40000,
    tokensCacheEscritura: 500,
    tokensTotales: 40650,
    costoEstimadoUsd: 0.123456,
  },
}

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('HU-29: muestra llamadas, tokens, caché, costo y fecha de una capacitación', async () => {
  apiFetch.mockResolvedValueOnce(
    new Response(JSON.stringify(datos), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
  render(<ConsumoIaPage cursoId="curso" />)

  expect(await screen.findByText('Seguridad en altura')).toBeTruthy()
  expect(screen.getAllByText('40,650').length).toBeGreaterThan(0)
  expect(screen.getAllByText('$0.123456').length).toBeGreaterThan(0)
  expect(screen.getByText('Generar paquete')).toBeTruthy()
  expect(screen.getByText('sonnet')).toBeTruthy()
})

test('HU-29: permite reintentar cuando falla la carga', async () => {
  apiFetch
    .mockResolvedValueOnce(
      new Response(JSON.stringify({ message: 'No se pudo cargar el consumo.' }), { status: 502 }),
    )
    .mockResolvedValueOnce(
      new Response(JSON.stringify(datos), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }),
    )
  render(<ConsumoIaPage cursoId="curso" />)

  expect((await screen.findByRole('alert')).textContent).toContain('No se pudo cargar el consumo.')
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(await screen.findByText('Generar paquete')).toBeTruthy()
})
