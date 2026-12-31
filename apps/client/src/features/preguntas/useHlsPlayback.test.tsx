// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { fijar, HlsDePrueba, simularMedios } from './hlsDePrueba'
import { useHlsPlayback } from './useHlsPlayback'

vi.mock('hls.js', async () => {
  const doble = (await import('./hlsDePrueba')).HlsDePrueba
  return {
    get default() {
      if (!doble.descargable) throw new Error('sin señal')
      return doble
    },
  }
})

const URL_VIDEO = 'http://localhost/media/index.m3u8'

function Reproductor() {
  const ref = useRef<HTMLVideoElement>(null)
  const { error, reintentar } = useHlsPlayback(ref, URL_VIDEO, 'application/vnd.apple.mpegurl')
  return (
    <>
      <video ref={ref} data-testid="video" />
      {error && <p role="alert">{error}</p>}
      <button onClick={reintentar}>Reintentar video</button>
    </>
  )
}

let medios: ReturnType<typeof simularMedios>
const pasar = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const emitir = (video: HTMLVideoElement, evento: string) =>
  act(() => void video.dispatchEvent(new Event(evento)))

async function abrir(compatible: boolean) {
  HlsDePrueba.reiniciar(compatible)
  render(<Reproductor />)
  await act(async () => {
    await vi.dynamicImportSettled()
  })
  const video = screen.getByTestId<HTMLVideoElement>('video')
  fijar(video, { paused: false, readyState: 4, reserva: 0 })
  emitir(video, 'play')
  return video
}
/** Se queda sin datos en ese segundo, con el video en marcha. */
function detener(video: HTMLVideoElement, segundo: number) {
  video.currentTime = segundo
  fijar(video, { paused: false, readyState: 2, reserva: segundo })
  emitir(video, 'waiting')
}

/** Como hace el navegador al perder la red: pausa el video y avisa del error. */
function fallarRed(video: HTMLVideoElement) {
  fijar(video, { error: { code: 2 }, paused: true })
  emitir(video, 'error')
  emitir(video, 'pause')
}

beforeEach(() => {
  vi.useFakeTimers()
  medios = simularMedios()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('DEF-211: navegador sin MSE (HLS nativo)', () => {
  test('una espera corta no recarga el video', async () => {
    const video = await abrir(false)
    detener(video, 12)
    await pasar(3_000)
    video.currentTime = 12.4
    fijar(video, { readyState: 4 })
    emitir(video, 'playing')
    await pasar(60_000)

    expect(medios.load).not.toHaveBeenCalled()
    expect(video.currentTime).toBe(12.4)
  })

  test('no recarga si el video avanzó aunque no llegue el evento «playing»', async () => {
    const video = await abrir(false)
    emitir(video, 'stalled')
    await pasar(3_000)
    video.currentTime = 5
    await pasar(60_000)

    expect(medios.load).not.toHaveBeenCalled()
  })

  test('con señal débil no recarga mientras siguen llegando datos', async () => {
    const video = await abrir(false)
    detener(video, 12)
    for (let i = 1; i <= 5; i++) {
      await pasar(5_000)
      fijar(video, { reserva: 12 + i })
    }

    expect(medios.load).not.toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('tras un corte de 10 s recarga y vuelve al segundo donde estaba', async () => {
    const video = await abrir(false)
    video.currentTime = 47
    fallarRed(video)
    await pasar(8_000)
    expect(medios.load).toHaveBeenCalledTimes(1)
    expect(medios.play).toHaveBeenCalled()

    fijar(video, { readyState: 4 })
    emitir(video, 'loadedmetadata')
    emitir(video, 'playing')
    expect(video.currentTime).toBe(47)
    await pasar(60_000)
    expect(medios.load).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('tras un corte de 40 s avisa, sigue probando y conserva el segundo', async () => {
    const video = await abrir(false)
    video.currentTime = 47
    fallarRed(video)
    await pasar(8_000)
    fallarRed(video)
    await pasar(10_000)
    expect(screen.getByRole('alert').textContent).toContain('La reproducción se detuvo')
    fallarRed(video)
    await pasar(22_000)
    expect(medios.load.mock.calls.length).toBeGreaterThan(2)
    expect(medios.play).toHaveBeenCalledTimes(medios.load.mock.calls.length)

    fijar(video, { readyState: 4 })
    emitir(video, 'loadedmetadata')
    emitir(video, 'playing')
    expect(video.currentTime).toBe(47)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('con señal débil no reinicia una primera carga que tarda más de 8 s', async () => {
    const video = await abrir(false)
    fijar(video, { readyState: 0 })
    emitir(video, 'waiting')
    await pasar(20_000)
    expect(medios.load).not.toHaveBeenCalled()
    await pasar(10_000)
    expect(medios.load).toHaveBeenCalledTimes(1)
  })

  test('si la persona pausa durante la espera, no lo pone a reproducir', async () => {
    const video = await abrir(false)
    detener(video, 20)
    fijar(video, { paused: true })
    emitir(video, 'pause')
    fijar(video, { readyState: 4 })
    emitir(video, 'canplay')

    expect(medios.play).not.toHaveBeenCalled()
  })

  test('al volver la señal no toca un video que sigue reproduciéndose', async () => {
    const video = await abrir(false)
    video.currentTime = 30
    act(() => void window.dispatchEvent(new Event('online')))

    expect(medios.load).not.toHaveBeenCalled()
  })

  test('en pausa no recarga ni se pone a reproducir solo', async () => {
    const video = await abrir(false)
    fijar(video, { paused: true, readyState: 1 })
    emitir(video, 'stalled')
    await pasar(60_000)

    expect(medios.load).not.toHaveBeenCalled()
    expect(medios.play).not.toHaveBeenCalled()
  })
})

describe('DEF-210: video abierto sin señal (hls.js)', () => {
  const sinRed = { fatal: true, type: 'red', details: 'manifestLoadError' }

  test('vuelve a pedir la primera lista hasta que carga', async () => {
    await abrir(true)
    const [hls] = HlsDePrueba.instancias
    expect(hls.loadSource).toHaveBeenCalledTimes(1)
    act(() => hls.emitir('error', sinRed))
    await pasar(8_000)
    expect(hls.loadSource).toHaveBeenCalledTimes(2)
    act(() => hls.emitir('error', sinRed))
    act(() => void window.dispatchEvent(new Event('online')))

    expect(hls.loadSource).toHaveBeenCalledTimes(3)
    expect(hls.startLoad).not.toHaveBeenCalled()
  })

  test('avisa aunque se pulse reproducir antes de que cargue el reproductor', async () => {
    HlsDePrueba.reiniciar(true)
    render(<Reproductor />)
    const video = screen.getByTestId<HTMLVideoElement>('video')
    fijar(video, { paused: false, readyState: 0 })
    emitir(video, 'play')
    emitir(video, 'waiting')
    await act(async () => {
      await vi.dynamicImportSettled()
    })

    await pasar(18_000)
    expect(screen.getByRole('alert').textContent).toContain('La reproducción se detuvo')
  })

  test('si no pudo descargar el reproductor, lo pide otra vez al volver la señal', async () => {
    HlsDePrueba.reiniciar(true)
    HlsDePrueba.descargable = false
    render(<Reproductor />)
    fijar(screen.getByTestId<HTMLVideoElement>('video'), { paused: false, readyState: 0 })
    await act(async () => {
      await vi.dynamicImportSettled()
    })
    expect(screen.getByRole('alert').textContent).toContain('No se pudo cargar el reproductor')

    HlsDePrueba.descargable = true
    await act(async () => {
      window.dispatchEvent(new Event('online'))
      await vi.dynamicImportSettled()
    })
    expect(HlsDePrueba.instancias[0].loadSource).toHaveBeenCalledWith(URL_VIDEO)
    expect(medios.play).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('sin pulsar reproducir no avisa', async () => {
    HlsDePrueba.reiniciar(true)
    render(<Reproductor />)
    fijar(screen.getByTestId<HTMLVideoElement>('video'), { paused: true, readyState: 0 })
    await act(async () => {
      await vi.dynamicImportSettled()
    })
    await pasar(60_000)
    expect(screen.queryByRole('alert')).toBeNull()
  })

  test('con la lista ya cargada reanuda los segmentos sin empezar de nuevo', async () => {
    await abrir(true)
    const [hls] = HlsDePrueba.instancias
    act(() => hls.emitir('manifiesto'))
    act(() => hls.emitir('error', { ...sinRed, details: 'fragLoadError' }))

    expect(hls.startLoad).toHaveBeenCalledWith(-1)
    expect(hls.loadSource).toHaveBeenCalledTimes(1)
  })

  test('un error de red repetido no borra el aviso', async () => {
    const video = await abrir(true)
    const [hls] = HlsDePrueba.instancias
    fijar(video, { readyState: 0 })
    emitir(video, 'waiting')
    await pasar(18_000)
    act(() => hls.emitir('error', sinRed))

    expect(screen.getByRole('alert').textContent).toContain('Reintenta cargar el video')
  })

  test('«Reintentar video» carga de nuevo, reproduce y sigue donde iba', async () => {
    const video = await abrir(true)
    detener(video, 33)
    await pasar(18_000)
    act(() => screen.getByRole('button', { name: 'Reintentar video' }).click())
    await act(async () => {
      await vi.dynamicImportSettled()
    })

    const [anterior, nuevo] = HlsDePrueba.instancias
    expect(anterior.destroy).toHaveBeenCalled()
    expect(nuevo.loadSource).toHaveBeenCalledWith(URL_VIDEO)
    expect(nuevo.attachMedia).toHaveBeenCalledWith(video)
    expect(nuevo.config.startPosition).toBe(33)
    expect(medios.play).toHaveBeenCalled()
    expect(screen.queryByRole('alert')).toBeNull()
  })
})
