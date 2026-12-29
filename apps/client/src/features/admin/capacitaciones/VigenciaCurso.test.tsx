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
