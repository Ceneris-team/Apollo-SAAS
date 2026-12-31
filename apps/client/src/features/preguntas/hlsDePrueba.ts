import { vi } from 'vitest'

type Manejador = (evento: string, datos?: unknown) => void

/** hls.js mínimo para pruebas: guarda lo que se le pide y deja emitir sus eventos. */
export class HlsDePrueba {
  static compatible = true
  /** Simula que el navegador no pudo descargar hls.js. */
  static descargable = true
  static instancias: HlsDePrueba[] = []
  static isSupported = () => HlsDePrueba.compatible
  static Events = { ERROR: 'error', MANIFEST_PARSED: 'manifiesto' }
  static ErrorTypes = { NETWORK_ERROR: 'red', MEDIA_ERROR: 'medio' }

  config: { startPosition: number }
  loadSource = vi.fn()
  startLoad = vi.fn()
  attachMedia = vi.fn()
  recoverMediaError = vi.fn()
  destroy = vi.fn()
  private manejadores = new Map<string, Manejador>()

  constructor(config: { startPosition: number }) {
    this.config = config
    HlsDePrueba.instancias.push(this)
  }
  on(evento: string, manejador: Manejador) {
    this.manejadores.set(evento, manejador)
  }
  emitir(evento: string, datos?: unknown) {
    this.manejadores.get(evento)?.(evento, datos)
  }
  static reiniciar(compatible: boolean) {
    HlsDePrueba.compatible = compatible
    HlsDePrueba.descargable = true
    HlsDePrueba.instancias = []
  }
}

/** jsdom no reproduce video: `load` y `play` solo cambian el estado que ve el código. */
export function simularMedios() {
  const load = vi.fn(function (this: HTMLVideoElement) {
    this.currentTime = 0
    fijar(this, { paused: true, readyState: 0, error: null })
  })
  const play = vi.fn(async function (this: HTMLVideoElement) {
    fijar(this, { paused: false })
  })
  vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(load)
  vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(play)
  vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => undefined)
  vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('maybe')
  return { load, play }
}

export function fijar(
  video: HTMLVideoElement,
  estado: { paused?: boolean; readyState?: number; reserva?: number; error?: object | null },
) {
  const { reserva, ...directos } = estado
  for (const [clave, value] of Object.entries(directos))
    Object.defineProperty(video, clave, { value, configurable: true })
  if (reserva !== undefined)
    Object.defineProperty(video, 'buffered', {
      value: { length: 1, start: () => 0, end: () => reserva },
      configurable: true,
    })
}
