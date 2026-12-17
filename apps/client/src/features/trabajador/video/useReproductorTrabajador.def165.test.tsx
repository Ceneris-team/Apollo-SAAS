// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { useReproductorTrabajador } from './useReproductorTrabajador'
import { apiFetch } from '../../../shared/lib/sesion'

vi.mock('../../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

function videoFalso() {
  const oyentes: Record<string, Array<() => void>> = {}
  const el = {
    currentTime: 0,
    readyState: 2,
    seeking: false,
    disablePictureInPicture: false,
    disableRemotePlayback: false,
    playbackRate: 1,
    defaultPlaybackRate: 1,
    setAttribute: () => {},
    addEventListener: (t: string, f: () => void) => {
      ;(oyentes[t] ??= []).push(f)
    },
    removeEventListener: (t: string, f: () => void) => {
      oyentes[t] = (oyentes[t] ?? []).filter((x) => x !== f)
    },
    play: vi.fn(async () => {}),
    pause: vi.fn(),
  }
  return { el, emitir: (t: string) => (oyentes[t] ?? []).forEach((f) => f()) }
}

let ahoraMs = 1000
beforeEach(() => {
  ahoraMs = 1000
  vi.spyOn(performance, 'now').mockImplementation(() => ahoraMs)
  vi.mocked(apiFetch).mockImplementation(async (_url, init) => {
    const { segundo } = JSON.parse(String(init?.body))
    return Response.json({ segundoMaximo: segundo, completada: false })
  })
})
afterEach(() => vi.clearAllMocks())

test('DEF-165: al desmontar el reproductor guarda el último segundo visto', async () => {
  const video = videoFalso()
  const ref = { current: video.el as unknown as HTMLVideoElement }
  const fragmento = { inicioSeg: 0, finSeg: 20 }
  const inicial = { segundoMaximo: 0, completada: false, registra: true }

  const { unmount } = renderHook(() =>
    useReproductorTrabajador({ ref, activo: true, fragmento, inicial, rutaAvance: '/avance' }),
  )

  // Empieza a reproducir (reporte inicial en el segundo 0).
  await act(async () => {
    video.el.currentTime = 0
    video.emitir('play')
  })

  // Mira hasta el segundo 5 (avance natural: 5 s de reloj, 5 s de video).
  await act(async () => {
    ahoraMs = 6000
    video.el.currentTime = 5
    video.emitir('timeupdate')
  })

  // Antes de los 10 s de intervalo, el segundo 5 todavía no se reportó.
  const envios = vi.mocked(apiFetch).mock.calls.map((c) => JSON.parse(String(c[1]?.body)).segundo)
  expect(envios).toEqual([0])

  // Cierra el reproductor sin que la página se vaya: debe guardar el segundo 5.
  await act(async () => {
    unmount()
  })

  const ultima = vi.mocked(apiFetch).mock.calls.at(-1)!
  expect(JSON.parse(String(ultima[1]?.body)).segundo).toBe(5)
  expect((ultima[1] as RequestInit).keepalive).toBe(true)
})
