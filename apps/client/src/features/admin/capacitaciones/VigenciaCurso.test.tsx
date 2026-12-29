// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { revisionCursoApi } from './revisionCursoApi'
import { VigenciaCurso } from './VigenciaCurso'

vi.mock('./revisionCursoApi', () => ({ revisionCursoApi: vi.fn() }))
const api = vi.mocked(revisionCursoApi)

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.clearAllMocks()
})

async function abrir(vigenciaMeses: number | null, vencidos = 0) {
  api.mockImplementation(async (_, ruta, metodo, cuerpo) => {
    if (metodo === 'PUT')
      return { vigenciaMeses: (cuerpo as { vigenciaMeses: number }).vigenciaMeses }
    return ruta === 'vigencia' ? { vigenciaMeses } : { trabajadoresVencidos: vencidos }
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <VigenciaCurso cursoId="curso" />
    </QueryClientProvider>,
  )
  return (await screen.findByLabelText(/Vigencia en meses/)) as HTMLInputElement
}
const escribir = (campo: HTMLInputElement, value: string) => {
  fireEvent.change(campo, { target: { value } })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar vigencia' }))
}
const guardados = () => api.mock.calls.filter(([, , metodo]) => metodo === 'PUT')

test('CA-1: muestra la vigencia guardada y guarda una nueva', async () => {
  const campo = await abrir(12)
  expect(campo.value).toBe('12')
  escribir(campo, '24')
  expect(await screen.findByText('Vigencia guardada.')).toBeTruthy()
  expect(guardados()).toEqual([
    ['curso', 'vigencia', 'PUT', { vigenciaMeses: 24, trabajadoresConfirmados: 0 }],
  ])
  expect(campo.value).toBe('24')
})

test('CA-1: vacío guarda que no vence', async () => {
  escribir(await abrir(12), '')
  await waitFor(() =>
    expect(guardados()[0]?.[3]).toEqual({ vigenciaMeses: null, trabajadoresConfirmados: 0 }),
  )
})

test.each(['0', '-1', '121', '1.5', '1e2', 'doce'])(
  'CA-1: rechaza «%s» con un mensaje y no guarda',
  async (valor) => {
    const campo = await abrir(12)
    escribir(campo, valor)
    expect((await screen.findByRole('alert')).textContent).toContain('de 1 a 120 meses')
    expect(campo.value).toBe(valor)
    expect(api).toHaveBeenCalledTimes(1)
  },
)

test('CA-1b: avisa cuántos vencen de inmediato; cancelar no guarda y confirmar sí', async () => {
  const campo = await abrir(null, 3)
  escribir(campo, '6')
  const dialogo = await screen.findByRole('alertdialog')
  expect(dialogo.textContent).toContain('3 trabajadores tendrán que recertificarse')
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
  expect(guardados()).toEqual([])

  fireEvent.click(screen.getByRole('button', { name: 'Guardar vigencia' }))
  await screen.findByRole('alertdialog')
  fireEvent.click(screen.getAllByRole('button', { name: 'Guardar vigencia' }).at(-1)!)
  await waitFor(() =>
    expect(guardados()[0]?.[3]).toEqual({ vigenciaMeses: 6, trabajadoresConfirmados: 3 }),
  )
  await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull())
})

const sinRed = (mensaje: string, enLinea: boolean) => {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(enLinea)
  return new TypeError(mensaje)
}

test.each([
  ['Failed to fetch', false, 'Sin conexión. Comprueba tu conexión de red'],
  ['Load failed', false, 'Sin conexión. Comprueba tu conexión de red'],
  ['Failed to fetch', true, 'No se pudo conectar con el servidor'],
  ['Load failed', true, 'No se pudo conectar con el servidor'],
])(
  'DEF-267: «%s» (en línea: %s) se avisa en español y conserva lo escrito',
  async (m, enLinea, esperado) => {
    const campo = await abrir(12)
    api.mockRejectedValueOnce(sinRed(m, enLinea))
    escribir(campo, '6')
    const aviso = (await screen.findByRole('alert')).textContent
    expect(aviso).toContain(esperado)
    expect(aviso).not.toContain(m)
    expect(campo.value).toBe('6')
    fireEvent.click(screen.getByRole('button', { name: 'Guardar vigencia' }))
    expect(await screen.findByText('Vigencia guardada.')).toBeTruthy()
  },
)

test('DEF-267: si la conexión se pierde al confirmar, avisa en español en el diálogo', async () => {
  escribir(await abrir(null, 3), '6')
  await screen.findByRole('alertdialog')
  api.mockRejectedValueOnce(sinRed('Failed to fetch', false))
  fireEvent.click(screen.getAllByRole('button', { name: 'Guardar vigencia' }).at(-1)!)
  expect(await screen.findByText(/^Sin conexión\. Comprueba/)).toBeTruthy()
  expect(screen.getByRole('alertdialog')).toBeTruthy()
})

test('DEF-267: si falla la carga, avisa en español y permite reintentar', async () => {
  api.mockRejectedValueOnce(sinRed('Failed to fetch', true))
  api.mockResolvedValueOnce({ vigenciaMeses: 12 })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <VigenciaCurso cursoId="curso" />
    </QueryClientProvider>,
  )
  expect((await screen.findByRole('alert')).textContent).toContain('No se pudo conectar')
  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(((await screen.findByLabelText(/Vigencia en meses/)) as HTMLInputElement).value).toBe('12')
})

test('DEF-267: un error de la API se muestra sin cambios', async () => {
  const campo = await abrir(12)
  api.mockRejectedValueOnce(new Error('El curso ya no está publicado.'))
  escribir(campo, '6')
  expect((await screen.findByRole('alert')).textContent).toContain('El curso ya no está publicado.')
})
