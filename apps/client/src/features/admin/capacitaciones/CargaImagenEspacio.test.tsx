// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { CargaImagenEspacio } from './CargaImagenEspacio'
import {
  AVISO_ROSTROS_IMAGEN,
  MAX_IMAGEN_JUEGO_BYTES,
  subirImagenEspacioApi,
} from './imagenesJuegosApi'

vi.mock('./imagenesJuegosApi', async () => {
  const real = await vi.importActual<typeof import('./imagenesJuegosApi')>('./imagenesJuegosApi')
  return {
    ...real,
    subirImagenEspacioApi: vi.fn(),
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
})
