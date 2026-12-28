// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ImagenBancoDto } from '@apollo/shared/src/dtos/capacitacion.dto'
import { SelectorBancoImagenes } from './SelectorBancoImagenes'
import { asignarImagenBancoApi, buscarImagenesBancoApi } from './imagenesJuegosApi'

vi.mock('./imagenesJuegosApi', async () => {
  const real = await vi.importActual<typeof import('./imagenesJuegosApi')>('./imagenesJuegosApi')
  return {
    ...real,
    buscarImagenesBancoApi: vi.fn(),
    asignarImagenBancoApi: vi.fn(),
  }
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

function crearSugerencias(cantidad: number): ImagenBancoDto[] {
  return Array.from({ length: cantidad }, (_, i) => ({
    id: `img-${i + 1}`,
    url: `/api/imagenes-banco/img-${i + 1}`,
    nombreOriginal: `tablero-${i + 1}.webp`,
    descripcion: `Tablero eléctrico ${i + 1}`,
    etiquetas: ['tablero', 'electrico', `item${i + 1}`],
    formato: 'webp',
    ancho: 960,
    alto: 720,
    bytes: 2048,
    creadoEn: '2026-12-23T14:00:00.000Z',
  }))
}

describe('HU-32 · SelectorBancoImagenes', () => {
  it('CA-01: sugiere hasta 6 imágenes más parecidas según etiquetas y asigna la elegida', async () => {
    const user = userEvent.setup()
    const sugerencias = crearSugerencias(6)
    const onSeleccionada = vi.fn()
    vi.mocked(buscarImagenesBancoApi).mockResolvedValue(sugerencias)
    vi.mocked(asignarImagenBancoApi).mockResolvedValue({
      espacioId: 'foto-1',
      juegoId: 'juego-1',
      completada: true,
      imagen: sugerencias[0],
    })

    render(
      <SelectorBancoImagenes
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-1"
        descripcion="Tablero eléctrico bloqueado"
        onSeleccionada={onSeleccionada}
        onCerrar={vi.fn()}
      />,
    )

    const region = screen.getByRole('region', { name: 'Banco de imágenes de la empresa' })
    const items = await within(region).findAllByRole('listitem')
    expect(items).toHaveLength(6)
    expect(buscarImagenesBancoApi).toHaveBeenCalledWith(
      expect.objectContaining({
        consulta: 'Tablero eléctrico bloqueado',
        limite: 6,
      }),
    )

    expect(within(items[0]).getByText('tablero')).toBeTruthy()
    expect(within(items[0]).getByText('electrico')).toBeTruthy()

    await user.click(within(items[0]).getByRole('button', { name: 'Usar esta imagen' }))

    await waitFor(() =>
      expect(onSeleccionada).toHaveBeenCalledWith({
        espacioId: 'foto-1',
        juegoId: 'juego-1',
        completada: true,
        imagen: sugerencias[0],
      }),
    )
    expect(asignarImagenBancoApi).toHaveBeenCalledWith({
      cursoId: 'curso-1',
      juegoId: 'juego-1',
      espacioId: 'foto-1',
      imagenId: 'img-1',
    })
  })

  it('permite filtrar manualmente por etiquetas y muestra estado vacío cuando no hay fotos', async () => {
    const user = userEvent.setup()
    vi.mocked(buscarImagenesBancoApi)
      .mockResolvedValueOnce(crearSugerencias(2))
      .mockResolvedValueOnce([])

    render(
      <SelectorBancoImagenes
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-1"
        descripcion="Casco dieléctrico"
        onSeleccionada={vi.fn()}
        onCerrar={vi.fn()}
      />,
    )

    await screen.findByText('Tablero eléctrico 1')
    const input = screen.getByLabelText('Buscar por etiquetas en el banco')
    await user.type(input, 'extintor')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    await waitFor(() =>
      expect(buscarImagenesBancoApi).toHaveBeenLastCalledWith(
        expect.objectContaining({ consulta: 'extintor', limite: 6 }),
      ),
    )
    expect(await screen.findByText(/Aún no hay imágenes en el banco de tu empresa/i)).toBeTruthy()
  })

  it('DEF-223: avisa cuando ninguna imagen coincide con la búsqueda y rotula el resto como "Otras fotos del banco"', async () => {
    const user = userEvent.setup()
    vi.mocked(buscarImagenesBancoApi)
      .mockResolvedValueOnce(crearSugerencias(2))
      .mockResolvedValueOnce(
        crearSugerencias(3).map((img) => ({
          ...img,
          coincidencia: false,
        })),
      )

    render(
      <SelectorBancoImagenes
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-1"
        descripcion="Tablero eléctrico"
        onSeleccionada={vi.fn()}
        onCerrar={vi.fn()}
      />,
    )

    await screen.findByText('Tablero eléctrico 1')
    const input = screen.getByLabelText('Buscar por etiquetas en el banco')
    await user.type(input, 'volcán')
    await user.click(screen.getByRole('button', { name: 'Buscar' }))

    expect((await screen.findByRole('status')).textContent).toContain(
      'No encontramos fotos parecidas a “volcán”.',
    )
    expect(screen.getByText('Otras fotos del banco')).toBeTruthy()
    expect(
      screen.queryByText(/Se sugieren hasta 6 imágenes más parecidas según sus etiquetas/i),
    ).toBeNull()
  })
})
