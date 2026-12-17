// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { VideoTrabajador } from './VideoTrabajador'

vi.mock('../../../shared/lib/sesion', () => ({
  apiFetch: vi.fn(async () => Response.json({ segundoMaximo: 0, completada: false })),
}))
vi.mock('../../preguntas/useVideoConPreguntas', () => ({
  useVideoCapsula: () => ({
    video: {
      estado: 'LISTO',
      url: 'http://localhost/video.mp4',
      tipo: 'video/mp4',
      inicioSeg: 0,
      finSeg: 20,
      capsula: { id: 'capsula', titulo: 'Video' },
    },
    error: '',
  }),
}))
vi.mock('../../preguntas/useHlsPlayback', () => ({ useHlsPlayback: () => '' }))
vi.mock('./usePreguntasVideo', () => ({
  usePreguntasVideo: () => ({
    activa: null,
    cargando: false,
    error: '',
    preguntas: [],
    resueltas: new Set<string>(),
    continuar: vi.fn(),
    repasar: vi.fn(),
    reintentarCarga: vi.fn(),
  }),
}))
vi.mock('./useReproductorTrabajador', () => ({
  useReproductorTrabajador: () => ({
    maximo: 5,
    completada: false,
    registra: true,
    mensajeRegistro: '',
    aviso: 'adelanto',
    esperandoGuardado: false,
    cerrarAviso: vi.fn(),
  }),
}))

afterEach(cleanup)

test('DEF-89: el botón de cerrar el aviso tiene un destino táctil de 32 px', async () => {
  render(<VideoTrabajador cursoId="curso" capsulaId="capsula" alCompletar={vi.fn()} />)

  const cerrar = await screen.findByRole('button', { name: 'Cerrar aviso' })
  // QA midió 18 × 18 px, por debajo del mínimo accesible de 24 × 24.
  expect(cerrar.className).toContain('size-8')
  expect(cerrar.className).toContain('inline-flex')
  expect(screen.getByRole('status').textContent).toContain('Solo puedes retroceder')
})
