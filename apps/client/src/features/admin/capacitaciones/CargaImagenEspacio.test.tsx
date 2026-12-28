// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CargaImagenEspacio } from './CargaImagenEspacio'
import {
  AVISO_ROSTROS_IMAGEN,
  MAX_IMAGEN_JUEGO_BYTES,
  asignarImagenBancoApi,
  buscarImagenesBancoApi,
  marcarEspacioSoloTextoApi,
  subirImagenEspacioApi,
} from './imagenesJuegosApi'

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

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:preview-imagen')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

describe('HU-31 · CargaImagenEspacio', () => {
  it('muestra la recomendación de rostros y permite subir una imagen JPG/PNG/WebP válida', async () => {
    const user = userEvent.setup()
    const onSubidaExitosa = vi.fn()
    const respuesta = {
      espacioId: 'foto-tablero',
      juegoId: 'juego-1',
      completada: true as const,
      imagen: {
        id: 'img-1',
        url: '/api/imagenes-banco/img-1',
        nombreOriginal: 'tablero.png',
        descripcion: 'Tablero bloqueado',
        etiquetas: ['tablero', 'bloqueado'],
        formato: 'webp' as const,
        ancho: 960,
        alto: 720,
        bytes: 4096,
        creadoEn: '2026-12-22T15:00:00.000Z',
      },
    }
    vi.mocked(subirImagenEspacioApi).mockResolvedValue(respuesta)

    render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero bloqueado"
        completada={false}
        onSubidaExitosa={onSubidaExitosa}
      />,
    )

    expect(screen.getByText(AVISO_ROSTROS_IMAGEN)).toBeTruthy()
    const input = screen.getByLabelText('Seleccionar imagen para Tablero bloqueado')
    const archivo = new File([new Uint8Array([1, 2, 3, 4])], 'tablero.png', {
      type: 'image/png',
    })

    await user.upload(input, archivo)

    expect(screen.getByText('tablero.png')).toBeTruthy()
    const preview = screen.getByRole('img', { name: 'Tablero bloqueado' })
    expect(preview.getAttribute('src')).toBe('blob:preview-imagen')

    await user.click(screen.getByRole('button', { name: 'Guardar imagen' }))

    await waitFor(() => expect(onSubidaExitosa).toHaveBeenCalledWith(respuesta))
    expect(subirImagenEspacioApi).toHaveBeenCalledWith({
      cursoId: 'curso-1',
      juegoId: 'juego-1',
      espacioId: 'foto-tablero',
      archivo,
    })
  })

  it('rechaza formatos no permitidos y archivos mayores a 10 MB sin llamar a la API', async () => {
    const onSubidaExitosa = vi.fn()

    render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero bloqueado"
        completada={false}
        onSubidaExitosa={onSubidaExitosa}
      />,
    )

    const input = screen.getByLabelText('Seleccionar imagen para Tablero bloqueado')

    const gif = new File([new Uint8Array([1, 2, 3])], 'anim.gif', { type: 'image/gif' })
    fireEvent.change(input, { target: { files: [gif] } })
    expect(screen.getByRole('alert').textContent).toContain('JPG, PNG o WebP')

    const grande = new File([new Uint8Array([1])], 'pesada.jpg', { type: 'image/jpeg' })
    Object.defineProperty(grande, 'size', { value: MAX_IMAGEN_JUEGO_BYTES + 1 })
    fireEvent.change(input, { target: { files: [grande] } })
    expect(screen.getByRole('alert').textContent).toContain('10 MB')

    expect(subirImagenEspacioApi).not.toHaveBeenCalled()
    expect(onSubidaExitosa).not.toHaveBeenCalled()
  })

  it('muestra el error del servidor si falla la subida y soporta arrastrar y soltar', async () => {
    const user = userEvent.setup()
    vi.mocked(subirImagenEspacioApi).mockRejectedValue(
      new Error('La revisión del juego está en revisión.'),
    )

    render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero bloqueado"
        completada={true}
        imagenUrl="/api/imagenes-banco/actual"
        onSubidaExitosa={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'Cambiar imagen' })).toBeTruthy()
    const archivo = new File([new Uint8Array([1, 2, 3])], 'nueva.webp', { type: 'image/webp' })
    const zona = screen.getByText(AVISO_ROSTROS_IMAGEN).closest('div[class*="border-dashed"]')!
    fireEvent.drop(zona, { dataTransfer: { files: [archivo] } })

    expect(screen.getByText('nueva.webp')).toBeTruthy()
    await user.click(screen.getByRole('button', { name: 'Guardar imagen' }))

    expect((await screen.findByRole('alert')).textContent).toContain(
      'La revisión del juego está en revisión.',
    )
  })

  it('CA-02: recorta automáticamente imágenes de otra proporción y envía el ajuste manual al guardar', async () => {
    const user = userEvent.setup()
    const onSubidaExitosa = vi.fn()
    vi.mocked(subirImagenEspacioApi).mockResolvedValue({
      espacioId: 'foto-tablero',
      juegoId: 'juego-1',
      completada: true,
      imagen: {
        id: 'img-2',
        url: '/api/imagenes-banco/img-2',
        nombreOriginal: 'panoramica.jpg',
        descripcion: 'Tablero panorámico',
        etiquetas: ['tablero', 'panoramico'],
        formato: 'webp',
        ancho: 960,
        alto: 720,
        bytes: 3200,
        creadoEn: '2026-12-22T16:00:00.000Z',
      },
    })

    render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero panorámico"
        completada={false}
        onSubidaExitosa={onSubidaExitosa}
      />,
    )

    const input = screen.getByLabelText('Seleccionar imagen para Tablero panorámico')
    const archivo = new File([new Uint8Array([1, 2, 3, 4])], 'panoramica.jpg', {
      type: 'image/jpeg',
    })
    await user.upload(input, archivo)

    const img = screen.getByRole('img', { name: 'Tablero panorámico' })
    Object.defineProperty(img, 'naturalWidth', { value: 1600, configurable: true })
    Object.defineProperty(img, 'naturalHeight', { value: 600, configurable: true })
    fireEvent.load(img)

    expect(
      screen.getByText(/tiene otra proporción y se recortó automáticamente a 4:3/i),
    ).toBeTruthy()

    const sliderX = screen.getByLabelText('Posición horizontal')
    fireEvent.change(sliderX, { target: { value: '1' } })

    const sliderZoom = screen.getByLabelText('Zoom')
    fireEvent.change(sliderZoom, { target: { value: '2' } })

    expect(screen.getByRole('button', { name: 'Restablecer recorte' })).toBeTruthy()

    await user.click(screen.getByRole('button', { name: 'Guardar imagen' }))

    await waitFor(() => expect(onSubidaExitosa).toHaveBeenCalledTimes(1))
    expect(subirImagenEspacioApi).toHaveBeenCalledWith({
      cursoId: 'curso-1',
      juegoId: 'juego-1',
      espacioId: 'foto-tablero',
      archivo,
      recorte: { x: 0.75, y: 0.25, ancho: 0.25, alto: 0.5 },
    })
  })

  it('HU-34: permite marcar el espacio como Solo texto y muestra la tarjeta solo texto', async () => {
    const user = userEvent.setup()
    const onMarcadoSoloTexto = vi.fn()
    const respuesta = {
      espacioId: 'foto-tablero',
      juegoId: 'juego-1',
      completada: true as const,
      soloTexto: true as const,
    }
    vi.mocked(marcarEspacioSoloTextoApi).mockResolvedValue(respuesta)

    const { rerender } = render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero sin foto disponible"
        completada={false}
        onSubidaExitosa={vi.fn()}
        onMarcadoSoloTexto={onMarcadoSoloTexto}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Solo texto' }))

    await waitFor(() => expect(onMarcadoSoloTexto).toHaveBeenCalledWith(respuesta))
    expect(marcarEspacioSoloTextoApi).toHaveBeenCalledWith({
      cursoId: 'curso-1',
      juegoId: 'juego-1',
      espacioId: 'foto-tablero',
    })

    rerender(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero sin foto disponible"
        completada={true}
        soloTexto={true}
        onSubidaExitosa={vi.fn()}
        onMarcadoSoloTexto={onMarcadoSoloTexto}
      />,
    )

    const tarjeta = screen.getByRole('region', { name: 'Tarjeta solo texto' })
    expect(tarjeta.querySelector('p')?.classList.contains('line-clamp-3')).toBe(true)
    expect(screen.getByText('Tablero sin foto disponible')).toBeTruthy()
    expect(
      screen.getByText(/puedes revertirlo en cualquier momento subiendo una imagen/i),
    ).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Solo texto' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Subir imagen' })).toBeTruthy()
  })

  it.each(['Solo texto', 'Guardar imagen'])(
    'DEF-234: traduce el fallo de red al pulsar %s',
    async (accion) => {
      const user = userEvent.setup()
      const onMarcadoSoloTexto = vi.fn()
      const onSubidaExitosa = vi.fn()
      vi.mocked(marcarEspacioSoloTextoApi).mockRejectedValue(new TypeError('Failed to fetch'))
      vi.mocked(subirImagenEspacioApi).mockRejectedValue(new TypeError('Failed to fetch'))

      render(
        <CargaImagenEspacio
          cursoId="curso"
          juegoId="juego"
          espacioId="foto-1"
          descripcion="Tablero"
          completada={false}
          onMarcadoSoloTexto={onMarcadoSoloTexto}
          onSubidaExitosa={onSubidaExitosa}
        />,
      )

      if (accion === 'Guardar imagen') {
        await user.upload(
          screen.getByLabelText('Seleccionar imagen para Tablero'),
          new File(['foto'], 'tablero.png', { type: 'image/png' }),
        )
      }
      await user.click(screen.getByRole('button', { name: accion }))

      expect((await screen.findByRole('alert')).textContent).toBe(
        'Sin conexión. Comprueba tu conexión de red y vuelve a intentarlo.',
      )
      expect(onMarcadoSoloTexto).not.toHaveBeenCalled()
      expect(onSubidaExitosa).not.toHaveBeenCalled()
      expect(screen.queryByRole('region', { name: 'Tarjeta solo texto' })).toBeNull()
    },
  )

  it('DEF-206: restringe el contenedor a grid-cols-1 y recorta nombres de archivo largos sin desbordar', async () => {
    const user = userEvent.setup()
    const { container } = render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero en móvil"
        completada={false}
        onSubidaExitosa={vi.fn()}
      />,
    )

    const gridRaiz = container.firstElementChild as HTMLElement
    expect(gridRaiz.className).toContain('grid-cols-1')
    expect(gridRaiz.className).toContain('min-w-0')

    const nombreLargo =
      'WhatsApp Image 2026-12-23 at 10.15.30 AM - evidencia muy larga de campo.jpeg'
    const input = screen.getByLabelText('Seleccionar imagen para Tablero en móvil')
    await user.upload(
      input,
      new File([new Uint8Array([1, 2, 3])], nombreLargo, { type: 'image/jpeg' }),
    )

    const parrafoNombre = screen.getByTitle(nombreLargo)
    expect(parrafoNombre.className).toContain('truncate')
  })

  it('DEF-225: deshabilita "Solo texto", "Subir imagen" y "Elegir del banco" mientras se asigna una foto del banco', async () => {
    const user = userEvent.setup()
    const onSubidaExitosa = vi.fn()
    const onMarcadoSoloTexto = vi.fn()
    const imagenBanco = {
      id: 'img-banco-1',
      url: '/api/imagenes-banco/img-banco-1',
      nombreOriginal: 'tablero.webp',
      descripcion: 'Tablero principal',
      etiquetas: ['tablero', 'principal'],
      formato: 'webp' as const,
      ancho: 960,
      alto: 720,
      bytes: 2048,
      coincidencia: true,
      creadoEn: '2026-12-24T12:00:00.000Z',
    }
    vi.mocked(buscarImagenesBancoApi).mockResolvedValue([imagenBanco])

    let resolverAsignacion:
      | ((valor: {
          espacioId: string
          juegoId: string
          completada: true
          imagen: typeof imagenBanco
        }) => void)
      | undefined
    vi.mocked(asignarImagenBancoApi).mockImplementation(
      () =>
        new Promise((resolve) => {
          resolverAsignacion = resolve
        }),
    )

    render(
      <CargaImagenEspacio
        cursoId="curso-1"
        juegoId="juego-1"
        espacioId="foto-tablero"
        descripcion="Tablero principal"
        completada={false}
        onSubidaExitosa={onSubidaExitosa}
        onMarcadoSoloTexto={onMarcadoSoloTexto}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Elegir del banco' }))
    const botonUsar = await screen.findByRole('button', { name: 'Usar esta imagen' })
    await user.click(botonUsar)

    // Mientras la asignación está en curso, los controles del espacio quedan deshabilitados.
    expect((screen.getByRole('button', { name: 'Solo texto' }) as HTMLButtonElement).disabled).toBe(
      true,
    )
    expect(
      (screen.getByRole('button', { name: 'Subir imagen' }) as HTMLButtonElement).disabled,
    ).toBe(true)
    expect(
      (screen.getByRole('button', { name: 'Elegir del banco' }) as HTMLButtonElement).disabled,
    ).toBe(true)

    resolverAsignacion?.({
      espacioId: 'foto-tablero',
      juegoId: 'juego-1',
      completada: true,
      imagen: imagenBanco,
    })

    await waitFor(() => expect(onSubidaExitosa).toHaveBeenCalledTimes(1))
    expect(marcarEspacioSoloTextoApi).not.toHaveBeenCalled()
  })
})
