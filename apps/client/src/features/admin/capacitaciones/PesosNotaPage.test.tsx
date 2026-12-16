// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, expect, test, vi } from 'vitest'
import type { PesosNotaDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { PesosNotaPage } from './PesosNotaPage'
import {
  completarA100,
  diferenciaPesos,
  mensajeDeFallo,
  notaSimulada,
  pesosProporcionales,
  repartoIgual,
} from './pesosNota'
import { materialApi } from './subidaMaterial'
import { navegarEnAplicacion } from '../../../shared/lib/navegacion'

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
  // Lo que calcula la API sin pesos guardados (cada pregunta y cada juego igual).
  sinPesos: { v1: 10, j1: 30, EVALUACION: 60 },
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

test('«Una pregunta, un mismo peso» reparte según las preguntas y elementos', () => {
  expect(pesosProporcionales(datos.actividades)).toEqual({ v1: '10', j1: '30', EVALUACION: '60' })
  expect(
    pesosProporcionales([
      { id: 'a', tipo: 'VIDEO', titulo: 'A', elementos: 1 },
      { id: 'b', tipo: 'VIDEO', titulo: 'B', elementos: 1 },
      { id: 'c', tipo: 'VIDEO', titulo: 'C', elementos: 1 },
    ]),
  ).toEqual({ a: '33,33', b: '33,33', c: '33,34' })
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
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar' }))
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

test('reparte en partes iguales sin perder centésimas y completa a 100 %', () => {
  expect(repartoIgual(datos.actividades)).toEqual({ v1: '33,33', j1: '33,33', EVALUACION: '33,34' })
  expect(completarA100({ a: '40', b: '50' }, 'b')).toBe('60')
  expect(completarA100({ a: '70', b: '50' }, 'b')).toBe('30')
  // No hay nada que completar si ya suma 100 %, ni se puede si saldría de 0–100.
  expect(completarA100({ a: '50', b: '50' }, 'b')).toBeNull()
  expect(completarA100({ a: '95', b: '50' }, 'a')).toBe('50')
  expect(completarA100({ a: '100', b: '100', c: '5' }, 'c')).toBeNull()
  expect(completarA100({ a: 'x', b: '50' }, 'b')).toBeNull()
})

test('el simulador da la misma nota que el cálculo del servidor', () => {
  const actividades = [
    { id: 'v1', tipo: 'VIDEO' as const, titulo: 'V', elementos: 2 },
    { id: 'j1', tipo: 'JUEGO' as const, titulo: 'J', elementos: 4 },
    { id: 'EVALUACION', tipo: 'EVALUACION' as const, titulo: 'E', elementos: 5 },
  ]
  const pesos = { v1: '20', j1: '30', EVALUACION: '50' }
  // Mismo caso que pesos-nota.spec.ts de la API: 20 % × 1/2 + 30 % + 50 % × 3/5 = 70 % → 14.
  expect(notaSimulada(actividades, pesos, { v1: 1, j1: 4, EVALUACION: 3 }, 'DOS_DECIMALES')).toBe(
    14,
  )
  expect(notaSimulada(actividades, pesos, {}, 'DOS_DECIMALES')).toBe(20)
  expect(notaSimulada(actividades, { ...pesos, v1: '10' }, {}, 'DOS_DECIMALES')).toBeNull()
  expect(
    notaSimulada(
      [
        { id: 'a', tipo: 'VIDEO', titulo: 'A', elementos: 1 },
        { id: 'b', tipo: 'VIDEO', titulo: 'B', elementos: 1 },
      ],
      { a: '52.5', b: '47.5' },
      { a: 1, b: 0 },
      'ENTERO_TRUNCADO',
    ),
  ).toBe(10)
})

test('avisa si hay cambios sin guardar y permite descartarlos', async () => {
  abrir()
  const video = (await screen.findByLabelText('Video de bienvenida')) as HTMLInputElement
  expect(
    screen.getByText(/^Sin guardar: hoy cada pregunta y cada minijuego pesan igual/),
  ).toBeTruthy()
  // El simulador ya no vive en la página: solo aparece al guardar.
  expect(screen.queryByText('Simulador de nota')).toBeNull()
  expect(screen.queryByLabelText('Aciertos en «Evaluación final»')).toBeNull()

  fireEvent.change(video, { target: { value: '0' } })
  expect(screen.getByText('Cambios sin guardar')).toBeTruthy()
  // Faltan 10 %: se ofrece completarlos en una actividad concreta.
  fireEvent.click(screen.getByRole('button', { name: 'Poner el resto en Video de bienvenida' }))
  expect(video.value).toBe('10')
  expect(screen.queryByText('Cambios sin guardar')).toBeNull()

  fireEvent.change(video, { target: { value: '5' } })
  fireEvent.click(screen.getByRole('button', { name: 'Descartar cambios' }))
  expect(video.value).toBe('10')
})

test('al pulsar Guardar pesos se abre el simulador y solo guarda al confirmar', async () => {
  abrir()
  const video = await screen.findByLabelText('Video de bienvenida')
  // Video 0 %, juego 30 %, evaluación 70 %.
  fireEvent.change(video, { target: { value: '0' } })
  fireEvent.change(screen.getByLabelText('Evaluación final'), { target: { value: '70' } })
  vi.mocked(materialApi).mockClear()

  fireEvent.click(screen.getByRole('button', { name: 'Guardar pesos' }))
  expect(await screen.findByText('Así quedaría la nota')).toBeTruthy()
  expect(materialApi).not.toHaveBeenCalled()

  // Con todo acertado son 20; sin acertar nada de la evaluación (70 %) quedan 6 y no aprueba.
  const resultado = () =>
    within(screen.getByRole('region', { name: 'Resultado' })).getByRole('status').textContent
  expect(resultado()).toBe('Nota:20/ 20Aprobaría')
  expect(screen.getByText('Mínima 11')).toBeTruthy()
  fireEvent.change(screen.getByLabelText('Aciertos en «Evaluación final»'), {
    target: { value: '0' },
  })
  expect(resultado()).toBe('Nota:6/ 20No aprobaría')
  // La evaluación vale 14 de 20: sin aciertos no suma nada.
  expect(screen.getByText('Peso 70 % · suma 0 de 14 pts')).toBeTruthy()
  expect(screen.getByText('Peso 0 % · no suma a la nota')).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Todo correcto' }))
  expect(resultado()).toBe('Nota:20/ 20Aprobaría')
  fireEvent.click(screen.getByRole('button', { name: 'Todo incorrecto' }))
  expect(resultado()).toBe('Nota:0/ 20No aprobaría')

  // Cancelar no guarda.
  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByText('Así quedaría la nota')).toBeNull())
  expect(materialApi).not.toHaveBeenCalled()

  vi.mocked(materialApi).mockResolvedValue({
    ...datos,
    pesos: { v1: 0, j1: 30, EVALUACION: 70 },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar pesos' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar' }))
  await waitFor(() =>
    expect(materialApi).toHaveBeenCalledWith('/api/capacitaciones/curso/pesos-nota', 'PUT', {
      pesos: { v1: 0, j1: 30, EVALUACION: 70 },
      redondeo: 'DOS_DECIMALES',
    }),
  )
  await waitFor(() => expect(screen.queryByText('Así quedaría la nota')).toBeNull())
})

test('DEF-142: sin pesos guardados muestra el reparto con el que calcula la API', async () => {
  // Un juego vale como una pregunta: 1 pregunta del video, 1 juego y 6 de la evaluación.
  abrir({ ...datos, sinPesos: { v1: 12.5, j1: 12.5, EVALUACION: 75 } })
  const video = (await screen.findByLabelText('Video de bienvenida')) as HTMLInputElement
  expect(video.value).toBe('12,5')
  expect((screen.getByLabelText('Ordena los pasos') as HTMLInputElement).value).toBe('12,5')
  expect((screen.getByLabelText('Evaluación final') as HTMLInputElement).value).toBe('75')
  expect(screen.queryByText('Cambios sin guardar')).toBeNull()
})

test('DEF-144: «Volver a pesos iguales» pide confirmación antes de borrar', async () => {
  abrir({ ...datos, pesos: { v1: 20, j1: 20, EVALUACION: 60 } })
  fireEvent.click(await screen.findByRole('button', { name: 'Volver a pesos iguales' }))
  expect(await screen.findByText('¿Volver a pesos iguales?')).toBeTruthy()
  vi.mocked(materialApi).mockClear()

  fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }))
  await waitFor(() => expect(screen.queryByText('¿Volver a pesos iguales?')).toBeNull())
  expect(materialApi).not.toHaveBeenCalled()

  vi.mocked(materialApi).mockResolvedValue(datos)
  fireEvent.click(screen.getByRole('button', { name: 'Volver a pesos iguales' }))
  fireEvent.click(await screen.findByRole('button', { name: 'Borrar pesos' }))
  await waitFor(() =>
    expect(materialApi).toHaveBeenCalledWith('/api/capacitaciones/curso/pesos-nota', 'PUT', {
      pesos: null,
      redondeo: 'DOS_DECIMALES',
    }),
  )
})

test('DEF-145: con cambios sin guardar avisa antes de ir a otra pestaña', async () => {
  window.history.replaceState(null, '', '/supervisor/capacitaciones/curso/nota')
  const confirmar = vi.spyOn(window, 'confirm')
  abrir()
  const video = await screen.findByLabelText('Video de bienvenida')

  // Sin cambios se navega sin preguntar.
  navegarEnAplicacion('/supervisor/capacitaciones/curso/preguntas')
  expect(confirmar).not.toHaveBeenCalled()
  window.history.replaceState(null, '', '/supervisor/capacitaciones/curso/nota')

  fireEvent.change(video, { target: { value: '0' } })
  confirmar.mockReturnValue(false)
  navegarEnAplicacion('/supervisor/capacitaciones/curso/preguntas')
  expect(confirmar).toHaveBeenCalledWith(expect.stringMatching(/cambios sin guardar/))
  expect(window.location.pathname).toBe('/supervisor/capacitaciones/curso/nota')

  confirmar.mockReturnValue(true)
  navegarEnAplicacion('/supervisor/capacitaciones/curso/preguntas')
  expect(window.location.pathname).toBe('/supervisor/capacitaciones/curso/preguntas')
  confirmar.mockRestore()
})

test('DEF-147: los pesos se muestran y se escriben con coma decimal', async () => {
  abrir({ ...datos, sinPesos: { v1: 12.5, j1: 12.5, EVALUACION: 75 } })
  const video = (await screen.findByLabelText('Video de bienvenida')) as HTMLInputElement
  expect(video.value).toBe('12,5')
  expect(screen.getAllByText('vale hasta 2,5 pts')).toHaveLength(2)
  fireEvent.change(video, { target: { value: '7.5' } })
  expect(video.value).toBe('7,5')
  fireEvent.click(screen.getByRole('button', { name: 'Poner el resto en Evaluación final' }))
  expect((screen.getByLabelText('Evaluación final') as HTMLInputElement).value).toBe('80')
})

test('DEF-148: un fallo de conexión se avisa en español', async () => {
  vi.mocked(materialApi).mockRejectedValue(new TypeError('Failed to fetch'))
  render(
    <QueryClientProvider client={new QueryClient()}>
      <PesosNotaPage cursoId="curso" />
    </QueryClientProvider>,
  )
  expect(await screen.findByText(/No se pudo conectar con el servidor|Sin conexión/)).toBeTruthy()
  expect(screen.queryByText(/Failed to fetch/)).toBeNull()
  expect(mensajeDeFallo(new Error('Los pesos deben sumar 100 %.'))).toBe(
    'Los pesos deben sumar 100 %.',
  )
})
