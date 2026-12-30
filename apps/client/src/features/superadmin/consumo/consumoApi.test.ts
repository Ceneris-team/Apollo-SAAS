// @vitest-environment jsdom
import { afterEach, expect, test, vi } from 'vitest'
import { consultarConsumo, descargarConsumoExcel, SIN_CONEXION_CONSUMO } from './consumoApi'

const { apiFetch } = vi.hoisted(() => ({ apiFetch: vi.fn() }))
vi.mock('../../../shared/lib/sesion', () => ({ apiFetch }))

afterEach(() => {
  apiFetch.mockReset()
  vi.stubGlobal('navigator', { onLine: true })
})

test('DEF-262: consulta sin conexión traduce Failed to fetch', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  apiFetch.mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(consultarConsumo('2026-12')).rejects.toThrow(SIN_CONEXION_CONSUMO)
})

test('DEF-262: exportar sin conexión traduce Failed to fetch', async () => {
  vi.stubGlobal('navigator', { onLine: false })
  apiFetch.mockRejectedValue(new TypeError('Failed to fetch'))
  await expect(descargarConsumoExcel('2026-12')).rejects.toThrow(SIN_CONEXION_CONSUMO)
})

test('DEF-262: un 500 conserva el mensaje específico de consulta', async () => {
  apiFetch.mockResolvedValue(
    Response.json({ message: 'No se pudo cargar el consumo.' }, { status: 500 }),
  )
  await expect(consultarConsumo('2026-12')).rejects.toThrow('No se pudo cargar el consumo.')
})

test('DEF-262: un 500 conserva el mensaje específico de exportación', async () => {
  apiFetch.mockResolvedValue(
    Response.json({ message: 'No se pudo exportar el consumo.' }, { status: 500 }),
  )
  await expect(descargarConsumoExcel('2026-12')).rejects.toThrow('No se pudo exportar el consumo.')
})
