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
vi.mock('../../preguntas/useHlsPlayback', () => ({
  useHlsPlayback: () => ({ error: '', reintentar: vi.fn() }),
}))
const preguntaActiva = { activa: null as unknown }
vi.mock('./usePreguntasVideo', () => ({
  usePreguntasVideo: () => ({
    activa: preguntaActiva.activa,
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

test('DEF-180: la capa de la pregunta se ciñe a la caja del video, sin 16:9 propio', async () => {
  preguntaActiva.activa = {
    id: 'p1',
    enunciado: '¿Qué se hace antes de intervenir un equipo?',
    opciones: [{ id: 'a', texto: 'Bloquear y etiquetar' }],
    segundo: 5,
  }
  try {
    render(<VideoTrabajador cursoId="curso" capsulaId="capsula" alCompletar={vi.fn()} />)
    const capa = (await screen.findByText(/Responde la pregunta para continuar/)).parentElement!
    // Con `aspect-video` la capa medía 16:9 del ancho y sobresalía del panel.
    expect(capa.className).not.toContain('aspect-video')
    expect(capa.className).toContain('@4xl/video:inset-0')
    // Gancho que usa curso-flotante.css para apilarla cuando hay poco alto.
    expect(capa.className).toContain('curso-video-pregunta')
  } finally {
    preguntaActiva.activa = null
  }
})
