// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { ImagenesJuegosPage } from './ImagenesJuegosPage'
import {
  asignarImagenBancoApi,
  buscarImagenesBancoApi,
  marcarEspacioSoloTextoApi,
  subirImagenEspacioApi,
} from './imagenesJuegosApi'
import { materialApi } from './subidaMaterial'

vi.mock('./subidaMaterial', () => ({ materialApi: vi.fn() }))
vi.mock('./imagenesJuegosApi', async () => {
  const real = await vi.importActual<typeof import('./imagenesJuegosApi')>('./imagenesJuegosApi')
  return {
    ...real,
    subirImagenEspacioApi: vi.fn(),
    marcarEspacioSoloTextoApi: vi.fn(),
    buscarImagenesBancoApi: vi.fn(),
    asignarImagenBancoApi: vi.fn(),
  }
})
vi.mock('../../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-curso')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

test('muestra el juego y el estado de cada espacio aunque compartan identificador', async () => {
  vi.mocked(materialApi).mockResolvedValue({
    titulo: 'Prevención de riesgos',
    imagenes: [
      {
        id: 'foto-1',
        descripcion: 'Una salida de emergencia despejada.',
        juegoId: 'orden',
        juegoTitulo: 'Orden de evacuación',
        completada: false,
      },
      {
        id: 'foto-1',
        descripcion: 'Una zona de trabajo señalizada.',
        juegoId: 'escenario',
        juegoTitulo: 'Decisiones en el taller',
        completada: true,
      },
    ],
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImagenesJuegosPage cursoId="curso" rol="SUPERVISOR" />
    </QueryClientProvider>,
  )

  const lista = within(await screen.findByRole('region', { name: 'Imágenes de los juegos' }))
  await lista.findByText('Una salida de emergencia despejada.')
  const [pendiente, completada] = lista.getAllByRole('listitem')
  expect(within(pendiente).getByText('Pendiente')).toBeTruthy()
  expect(
    within(pendiente).getByRole('link', { name: 'Orden de evacuación' }).getAttribute('href'),
  ).toBe('/supervisor/capacitaciones/curso/capsulas/orden/juego')
  expect(within(completada).getByText('Completado')).toBeTruthy()
  expect(within(completada).getByText('Una zona de trabajo señalizada.')).toBeTruthy()
  expect(within(completada).getByRole('link', { name: 'Decisiones en el taller' })).toBeTruthy()
})

test('HU-31: al subir una foto en un espacio pendiente, pasa a Completado y muestra su miniatura', async () => {
  const user = userEvent.setup()
  vi.mocked(materialApi).mockResolvedValue({
    titulo: 'Prevención de riesgos',
    imagenes: [
      {
        id: 'foto-1',
        descripcion: 'Una salida de emergencia despejada.',
        juegoId: 'orden',
        juegoTitulo: 'Orden de evacuación',
        completada: false,
      },
    ],
  })
  vi.mocked(subirImagenEspacioApi).mockResolvedValue({
    espacioId: 'foto-1',
    juegoId: 'orden',
    completada: true,
    imagen: {
      id: 'img-99',
      url: '/api/imagenes-banco/img-99',
      nombreOriginal: 'salida.jpg',
      descripcion: 'Una salida de emergencia despejada.',
      etiquetas: ['salida', 'emergencia', 'despejada'],
      formato: 'webp',
      ancho: 960,
      alto: 720,
      bytes: 2048,
      creadoEn: '2026-12-22T15:00:00.000Z',
    },
  })

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImagenesJuegosPage cursoId="curso" rol="ADMINISTRADOR_EMPRESA" />
    </QueryClientProvider>,
  )

  const lista = within(await screen.findByRole('region', { name: 'Imágenes de los juegos' }))
  const [fila] = await lista.findAllByRole('listitem')
  expect(within(fila).getByText('Pendiente')).toBeTruthy()

  const input = within(fila).getByLabelText(
    'Seleccionar imagen para Una salida de emergencia despejada.',
  )
  await user.upload(
    input,
    new File([new Uint8Array([1, 2, 3])], 'salida.jpg', { type: 'image/jpeg' }),
  )
  await user.click(within(fila).getByRole('button', { name: 'Guardar imagen' }))

  await waitFor(() => expect(within(fila).getByText('Completado')).toBeTruthy())
  expect(
    within(fila)
      .getByRole('img', { name: 'Una salida de emergencia despejada.' })
      .getAttribute('src'),
  ).toBe('/api/imagenes-banco/img-99')
})

test('HU-34: marcar un espacio como Solo texto lo pasa a Completado con tarjeta de texto y se revierte al subir foto', async () => {
  const user = userEvent.setup()
  vi.mocked(materialApi).mockResolvedValue({
    titulo: 'Prevención de riesgos',
    imagenes: [
      {
        id: 'foto-1',
        descripcion: 'Señalética de punto de reunión.',
        juegoId: 'orden',
        juegoTitulo: 'Orden de evacuación',
        completada: false,
      },
    ],
  })
  vi.mocked(marcarEspacioSoloTextoApi).mockResolvedValue({
    espacioId: 'foto-1',
    juegoId: 'orden',
    completada: true,
    soloTexto: true,
  })
  vi.mocked(subirImagenEspacioApi).mockResolvedValue({
    espacioId: 'foto-1',
    juegoId: 'orden',
    completada: true,
    imagen: {
      id: 'img-100',
      url: '/api/imagenes-banco/img-100',
      nombreOriginal: 'reunion.webp',
      descripcion: 'Señalética de punto de reunión.',
      etiquetas: ['senaletica', 'punto', 'reunion'],
      formato: 'webp',
      ancho: 960,
      alto: 720,
      bytes: 1800,
      creadoEn: '2026-12-22T17:30:00.000Z',
    },
  })

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImagenesJuegosPage cursoId="curso" rol="ADMINISTRADOR_EMPRESA" />
    </QueryClientProvider>,
  )

  const lista = within(await screen.findByRole('region', { name: 'Imágenes de los juegos' }))
  const [fila] = await lista.findAllByRole('listitem')
  expect(within(fila).getByText('Pendiente')).toBeTruthy()

  await user.click(within(fila).getByRole('button', { name: 'Solo texto' }))

  await waitFor(() => expect(within(fila).getByText('Completado')).toBeTruthy())
  expect(within(fila).getByRole('region', { name: 'Tarjeta solo texto' })).toBeTruthy()

  // Revertir subiendo una imagen después.
  const input = within(fila).getByLabelText(
    'Seleccionar imagen para Señalética de punto de reunión.',
  )
  await user.upload(
    input,
    new File([new Uint8Array([1, 2, 3])], 'reunion.webp', { type: 'image/webp' }),
  )
  await user.click(within(fila).getByRole('button', { name: 'Guardar imagen' }))

  await waitFor(() =>
    expect(
      within(fila)
        .getByRole('img', { name: 'Señalética de punto de reunión.' })
        .getAttribute('src'),
    ).toBe('/api/imagenes-banco/img-100'),
  )
  expect(within(fila).queryByRole('region', { name: 'Tarjeta solo texto' })).toBeNull()
})

test('HU-32: abrir Elegir del banco sugiere 6 imágenes y al elegir una completa el espacio', async () => {
  const user = userEvent.setup()
  vi.mocked(materialApi).mockResolvedValue({
    titulo: 'Bloqueo eléctrico',
    imagenes: [
      {
        id: 'foto-1',
        descripcion: 'Tablero eléctrico con candado',
        juegoId: 'orden',
        juegoTitulo: 'Orden de bloqueo',
        completada: false,
      },
    ],
  })
  const imagenElegida = {
    id: 'banco-1',
    url: '/api/imagenes-banco/banco-1',
    nombreOriginal: 'tablero.webp',
    descripcion: 'Tablero eléctrico con candado',
    etiquetas: ['tablero', 'electrico', 'candado'],
    formato: 'webp' as const,
    ancho: 960,
    alto: 720,
    bytes: 2048,
    creadoEn: '2026-12-23T14:00:00.000Z',
  }
  vi.mocked(buscarImagenesBancoApi).mockResolvedValue([imagenElegida])
  vi.mocked(asignarImagenBancoApi).mockResolvedValue({
    espacioId: 'foto-1',
    juegoId: 'orden',
    completada: true,
    imagen: imagenElegida,
  })

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImagenesJuegosPage cursoId="curso" rol="ADMINISTRADOR_EMPRESA" />
    </QueryClientProvider>,
  )

  const lista = within(await screen.findByRole('region', { name: 'Imágenes de los juegos' }))
  const [fila] = await lista.findAllByRole('listitem')
  expect(within(fila).getByText('Pendiente')).toBeTruthy()

  await user.click(within(fila).getByRole('button', { name: 'Elegir del banco' }))

  const banco = await within(fila).findByRole('region', { name: 'Banco de imágenes de la empresa' })
  await user.click(await within(banco).findByRole('button', { name: 'Usar esta imagen' }))

  await waitFor(() => expect(within(fila).getByText('Completado')).toBeTruthy())
  expect(
    within(fila).getByRole('img', { name: 'Tablero eléctrico con candado' }).getAttribute('src'),
  ).toBe('/api/imagenes-banco/banco-1')
})

test('OBS-151: deshabilita los botones de carga y muestra el motivo cuando el curso no se puede modificar', async () => {
  vi.mocked(materialApi).mockResolvedValue({
    titulo: 'Curso publicado',
    motivoSoloLectura:
      'No puedes modificar las imágenes de una capacitación publicada. Pide al administrador que la devuelva a revisión.',
    imagenes: [
      {
        id: 'foto-1',
        descripcion: 'Tablero eléctrico con candado',
        juegoId: 'orden',
        juegoTitulo: 'Orden de bloqueo',
        completada: false,
      },
    ],
  })

  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImagenesJuegosPage cursoId="curso" rol="SUPERVISOR" />
    </QueryClientProvider>,
  )

  const lista = within(await screen.findByRole('region', { name: 'Imágenes de los juegos' }))
  expect(await lista.findByRole('status')).toBeTruthy()
  const [fila] = await lista.findAllByRole('listitem')
  expect(
    within(fila).getByRole<HTMLButtonElement>('button', { name: 'Subir imagen' }).disabled,
  ).toBe(true)
  expect(
    within(fila).getByRole<HTMLButtonElement>('button', { name: 'Elegir del banco' }).disabled,
  ).toBe(true)
  expect(within(fila).getByRole<HTMLButtonElement>('button', { name: 'Solo texto' }).disabled).toBe(
    true,
  )
})
