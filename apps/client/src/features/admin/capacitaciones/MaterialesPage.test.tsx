// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import type { MaterialesDto } from '@apollo/shared/src/dtos/material.dto'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { MaterialesPage } from './MaterialesPage'
import { materialApi } from './subidaMaterial'

vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../../shared/lib/sesion', () => ({
  obtenerUsuarioSesion: () => ({ role: 'SUPERVISOR' }),
}))
vi.mock('./CabeceraCapacitacion', () => ({ CabeceraCapacitacion: () => null }))
vi.mock('./subidaMaterial', () => ({ materialApi: vi.fn() }))

const materiales: MaterialesDto = {
  capacitacion: { id: 'curso', titulo: 'Uso de EPP', estado: 'DRAFT' },
  maxArchivoBytes: 10,
  parteBytes: 5,
  materiales: [],
}

const consultar = vi.mocked(materialApi)

beforeEach(() => {
  vi.useFakeTimers()
  consultar.mockImplementation(async (ruta) =>
    ruta.endsWith('/materiales') ? materiales : { estado: 'NO_INICIADA' },
  )
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.resetAllMocks()
})

async function abrir() {
  const vista = render(<MaterialesPage cursoId="curso" />)
  await act(async () => {})
  return vista
}

async function actualizar() {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5000)
  })
}

test('DEF-281: la pantalla avisa en español si falla la consulta por red', async () => {
  consultar.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await abrir()

  expect(screen.getByRole('alert').textContent).toMatch(/conectar con el servidor|Sin conexión/i)
  expect(screen.queryByText('Failed to fetch')).toBeNull()
})

test('DEF-281: la siguiente consulta satisfactoria quita el aviso automáticamente', async () => {
  consultar.mockRejectedValueOnce(new TypeError('Failed to fetch'))
  await abrir()
  expect(screen.getByRole('alert')).toBeTruthy()

  await actualizar()

  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.getByRole('button', { name: 'Seleccionar archivo' })).toBeTruthy()
})

test('DEF-281: un fallo anterior no repone el aviso tras una consulta exitosa', async () => {
  let rechazar!: (error: TypeError) => void
  consultar.mockReturnValueOnce(
    new Promise<never>((_, reject) => {
      rechazar = reject
    }),
  )
  await abrir()
  await actualizar()
  expect(screen.getByRole('button', { name: 'Seleccionar archivo' })).toBeTruthy()

  await act(async () => {
    rechazar(new TypeError('Failed to fetch'))
  })
  expect(screen.queryByRole('alert')).toBeNull()
})

test.each([
  ['guia.exe', 'abc', /Selecciona un archivo PPT/],
  ['guia.pdf', 'demasiados bytes', /El archivo debe tener contenido y no superar/],
])(
  'DEF-281: la actualización conserva el error de validación de %s',
  async (nombre, contenido, aviso) => {
    const { container } = await abrir()
    const entrada = container.querySelector('input[type="file"]')!
    fireEvent.change(entrada, { target: { files: [new File([contenido], nombre)] } })
    expect(screen.getByText(aviso)).toBeTruthy()

    consultar.mockRejectedValueOnce(new TypeError('Failed to fetch'))
    await actualizar()
    expect(screen.getAllByRole('alert')).toHaveLength(2)
    expect(screen.getByText(aviso)).toBeTruthy()

    await actualizar()
    expect(screen.getByRole('alert').textContent).toMatch(aviso)
  },
)
