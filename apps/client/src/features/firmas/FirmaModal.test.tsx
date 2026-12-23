// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { FirmaModal } from './FirmaModal'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

test('valida los campos y acepta la firma al arrastrar una imagen válida', async () => {
  const crearUrl = vi.fn(() => 'blob:firma')
  const revocarUrl = vi.fn()
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = crearUrl
      static revokeObjectURL = revocarUrl
    },
  )
  const guardar = vi.fn().mockResolvedValue(undefined)
  const cerrar = vi.fn()
  const { unmount } = render(
    <FirmaModal edicion={{ modo: 'crear' }} onCerrar={cerrar} onGuardar={guardar} />,
  )

  const guardarFirma = screen.getByRole('button', { name: 'Guardar firma' })
  fireEvent.click(guardarFirma)
  expect(screen.getByText('Ingresa el nombre del firmante.')).toBeTruthy()
  expect(screen.getByText('Ingresa el cargo del firmante.')).toBeTruthy()
  expect(screen.getByText('Adjunta la imagen de la firma.')).toBeTruthy()
  expect(guardar).not.toHaveBeenCalled()

  fireEvent.change(screen.getByLabelText('Nombre del firmante'), {
    target: { value: ' Ana Perú ' },
  })
  const zona = screen.getByText('Arrastra la imagen aquí')
  const archivo = new File(['firma'], 'firma.png', { type: 'image/png' })
  fireEvent.drop(zona, { dataTransfer: { files: [archivo] } })
  expect(screen.getByAltText('Vista previa de la firma').getAttribute('src')).toBe('blob:firma')
  fireEvent.click(guardarFirma)
  expect(guardar).not.toHaveBeenCalled()
  fireEvent.change(screen.getByLabelText('Cargo'), { target: { value: ' Dirección ' } })
  fireEvent.click(guardarFirma)

  await waitFor(() => expect(cerrar).toHaveBeenCalledOnce())
  expect(guardar).toHaveBeenCalledWith({
    modo: 'crear',
    nombre: 'Ana Perú',
    cargo: 'Dirección',
    imagen: archivo,
  })
  unmount()
  expect(revocarUrl).toHaveBeenCalledWith('blob:firma')
})

test('rechaza un reemplazo inválido y permite conservar la imagen guardada', async () => {
  const guardar = vi.fn().mockResolvedValue(undefined)
  render(
    <FirmaModal
      edicion={{
        modo: 'editar',
        firma: { id: 'firma-1', nombre: 'Ana', cargo: 'SST', cursos: 2 },
        imagenActual: '/api/firmas/firma-1/imagen',
      }}
      onCerrar={vi.fn()}
      onGuardar={guardar}
    />,
  )
  const archivoInvalido = new File(['firma'], 'firma.svg', { type: 'image/svg+xml' })
  fireEvent.change(screen.getByLabelText('Archivo de la firma'), {
    target: { files: [archivoInvalido] },
  })
  const guardarFirma = screen.getByRole('button', { name: 'Guardar firma' })
  fireEvent.click(guardarFirma)
  expect(screen.getByRole('alert').textContent).toBe('Selecciona una imagen PNG o JPG.')
  expect(guardar).not.toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Conservar imagen guardada' }))
  fireEvent.click(guardarFirma)
  await waitFor(() =>
    expect(guardar).toHaveBeenCalledWith({
      modo: 'editar',
      id: 'firma-1',
      nombre: 'Ana',
      cargo: 'SST',
      imagen: undefined,
    }),
  )
})

test('DEF-199: mantiene abierto el formulario si el nombre o cargo solo contiene texto invisible', async () => {
  const guardar = vi.fn().mockResolvedValue(undefined)
  render(
    <FirmaModal
      edicion={{ modo: 'editar', firma: { id: 'firma-1', nombre: 'Ana', cargo: 'SST', cursos: 0 } }}
      onCerrar={vi.fn()}
      onGuardar={guardar}
    />,
  )
  const nombre = screen.getByLabelText('Nombre del firmante')
  const cargo = screen.getByLabelText('Cargo')
  const boton = screen.getByRole('button', { name: 'Guardar firma' })
  fireEvent.change(nombre, { target: { value: '\u200b' } })
  fireEvent.change(cargo, { target: { value: '\u2800\u2060' } })
  fireEvent.click(boton)
  expect(screen.getByText('Ingresa el nombre del firmante.')).toBeTruthy()
  expect(screen.getByText('Ingresa el cargo del firmante.')).toBeTruthy()
  expect(guardar).not.toHaveBeenCalled()

  fireEvent.change(nombre, { target: { value: 'Lucía Ñáñez' } })
  fireEvent.change(cargo, { target: { value: 'Dirección' } })
  fireEvent.click(boton)
  await waitFor(() =>
    expect(guardar).toHaveBeenCalledWith(
      expect.objectContaining({ nombre: 'Lucía Ñáñez', cargo: 'Dirección' }),
    ),
  )
})
