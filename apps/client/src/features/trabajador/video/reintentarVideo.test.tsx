// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { fijar, HlsDePrueba, simularMedios } from '../../preguntas/hlsDePrueba'
import { VideoConsultaPage } from './VideoConsultaPage'
import { VideoTrabajador } from './VideoTrabajador'

// Sin simular useHlsPlayback: DEF-210 estaba entre las pantallas y ese hook.
vi.mock('hls.js', async () => ({
  default: (await import('../../preguntas/hlsDePrueba')).HlsDePrueba,
}))
const video = {
  estado: 'LISTO',
  url: 'http://localhost/media/index.m3u8',
  tipo: 'application/vnd.apple.mpegurl',
  inicioSeg: 0,
  finSeg: 60,
  capsula: { id: 'capsula', titulo: 'Bloqueo y etiquetado' },
}
vi.mock('../../preguntas/useVideoConPreguntas', () => ({
  useVideoCapsula: () => ({ video, error: '' }),
  pausaPendiente: () => null,
}))
vi.mock('../../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(async (ruta: string) =>
    Response.json(
      ruta.endsWith('/preguntas')
        ? { registra: true, preguntas: [] }
        : { segundoMaximo: 0, completada: false, registra: true },
    ),
  ),
}))
vi.mock('../../../shared/components/layout/TrabajadorLayout', () => ({
  TrabajadorLayout: ({ children }: { children: ReactNode }) => <main>{children}</main>,
}))

beforeEach(() => {
  vi.useFakeTimers()
  simularMedios()
  HlsDePrueba.reiniciar(true)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

test.each([
  [
    'el curso',
    <VideoTrabajador key="curso" cursoId="curso" capsulaId="capsula" alCompletar={vi.fn()} />,
  ],
  ['el repaso', <VideoConsultaPage key="repaso" cursoId="curso" capsulaId="capsula" />],
])('DEF-210: en %s «Reintentar video» vuelve a cargar el mismo video', async (_donde, pantalla) => {
  render(pantalla)
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0)
    await vi.dynamicImportSettled()
  })
  const elemento = screen.getByLabelText<HTMLVideoElement>('Video: Bloqueo y etiquetado')
  fijar(elemento, { paused: false, readyState: 0 })
  fireEvent(elemento, new Event('waiting'))
  await act(() => vi.advanceTimersByTimeAsync(18_000))

  expect(screen.getByText(/La reproducción se detuvo/)).toBeTruthy()
  expect(screen.getByLabelText('Video: Bloqueo y etiquetado')).toBe(elemento)

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar video' }))
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  const nuevo = HlsDePrueba.instancias.at(-1)!
  expect(HlsDePrueba.instancias).toHaveLength(2)
  expect(nuevo.loadSource).toHaveBeenCalledWith(video.url)
  expect(nuevo.attachMedia).toHaveBeenCalledWith(elemento)
  expect(screen.queryByText(/La reproducción se detuvo/)).toBeNull()
})
