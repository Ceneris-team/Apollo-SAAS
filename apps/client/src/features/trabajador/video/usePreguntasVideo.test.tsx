// @vitest-environment jsdom
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { usePreguntasVideo } from './usePreguntasVideo'
import { apiFetch } from '../../../shared/lib/sesion'

vi.mock('../../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

/** <video> de mentira: jsdom no reproduce medios. */
function simular(v: HTMLVideoElement) {
  let t = 0
  let pausado = true
  Object.defineProperty(v, 'readyState', { configurable: true, get: () => 4 })
  Object.defineProperty(v, 'paused', { configurable: true, get: () => pausado })
  Object.defineProperty(v, 'currentTime', {
    configurable: true,
    get: () => t,
    set: (x: number) => {
      t = x
    },
  })
  v.play = vi.fn(() => {
    pausado = false
    v.dispatchEvent(new Event('play'))
    return Promise.resolve()
  })
  v.pause = vi.fn(() => {
    pausado = true
    v.dispatchEvent(new Event('pause'))
  })
  return {
    avanzarA(x: number) {
      t = x
      v.dispatchEvent(new Event('timeupdate'))
    },
  }
}

let estado: ReturnType<typeof usePreguntasVideo>
let video: HTMLVideoElement
function Prueba() {
  const ref = useRef<HTMLVideoElement>(null)
  estado = usePreguntasVideo({ ref, activo: true, cursoId: 'c', capsulaId: 'v', inicioSeg: 10 })
  return (
    <video
      ref={(el) => {
        ref.current = el
        if (el) video = el
      }}
    />
  )
}

const lista = (resuelta = false) =>
  new Response(
    JSON.stringify({
      registra: true,
      preguntas: [
        { id: 'p1', tipo: 'OPCION_UNICA', enunciado: 'A', segundo: 40, opciones: [], resuelta },
        {
          id: 'p2',
          tipo: 'OPCION_UNICA',
          enunciado: 'B',
          segundo: 90,
          opciones: [],
          resuelta: false,
        },
      ],
    }),
    { status: 200 },
  )

beforeEach(() => {
  vi.spyOn(window, 'requestAnimationFrame').mockImplementation(() => 0)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.mocked(apiFetch).mockReset()
})

test('CA1: pausa en la pregunta, no deja reproducir hasta acertar y luego continúa', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(lista())
  render(<Prueba />)
  const v = simular(video)
  await waitFor(() => expect(estado.preguntas).toHaveLength(2))

  act(() => {
    void video.play()
    v.avanzarA(40.3)
  })
  expect(video.paused).toBe(true)
  expect(video.currentTime).toBe(40)
  expect(estado.activa?.id).toBe('p1')

  // Play desde controles, teclado o el sistema: vuelve a pausar.
  act(() => void video.play())
  expect(video.paused).toBe(true)

  // Adelantar más allá también se detiene en la pregunta pendiente.
  act(() => {
    video.currentTime = 80
    video.dispatchEvent(new Event('seeked'))
  })
  expect(video.currentTime).toBe(40)

  act(() => estado.continuar())
  expect(estado.activa).toBeNull()
  expect(video.paused).toBe(false)
  act(() => v.avanzarA(45))
  expect(video.paused).toBe(false)
  act(() => v.avanzarA(90.1))
  expect(estado.activa?.id).toBe('p2')
})

test('D3: volver a ver el fragmento regresa a la pregunta anterior y la vuelve a mostrar', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(lista(true))
  render(<Prueba />)
  const v = simular(video)
  await waitFor(() => expect(estado.preguntas).toHaveLength(2))
  act(() => v.avanzarA(90))
  expect(estado.activa?.id).toBe('p2')

  act(() => estado.repasar())
  expect(video.currentTime).toBe(40)
  expect(estado.activa).toBeNull()
  expect(video.paused).toBe(false)
  act(() => v.avanzarA(60))
  expect(estado.activa).toBeNull()
  act(() => v.avanzarA(90.05))
  expect(estado.activa?.id).toBe('p2')
})

test('al recargar sobre una pregunta pendiente la muestra de inmediato; las resueltas no pausan', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(lista(true))
  render(<Prueba />)
  const v = simular(video)
  await waitFor(() => expect(estado.preguntas).toHaveLength(2))
  act(() => v.avanzarA(40.2))
  expect(estado.activa).toBeNull()
  expect(estado.resueltas.has('p1')).toBe(true)
})

test('D4: si el curso ya no registra avance, no pausa', async () => {
  vi.mocked(apiFetch).mockResolvedValueOnce(
    new Response(JSON.stringify({ registra: false, preguntas: [] }), { status: 200 }),
  )
  render(<Prueba />)
  const v = simular(video)
  await waitFor(() => expect(estado.cargando).toBe(false))
  act(() => {
    void video.play()
    v.avanzarA(95)
  })
  expect(video.paused).toBe(false)
  expect(estado.activa).toBeNull()
})

test('si no cargan las preguntas informa el error y deja reintentar', async () => {
  vi.mocked(apiFetch)
    .mockResolvedValueOnce(new Response(JSON.stringify({ message: 'Falla' }), { status: 500 }))
    .mockResolvedValueOnce(lista())
  render(<Prueba />)
  await waitFor(() => expect(estado.error).toBe('Falla'))
  act(() => estado.reintentarCarga())
  await waitFor(() => expect(estado.preguntas).toHaveLength(2))
  expect(estado.error).toBe('')
})
