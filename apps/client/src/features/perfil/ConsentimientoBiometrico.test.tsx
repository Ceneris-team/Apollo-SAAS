// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { ConsentimientoBiometrico } from './ConsentimientoBiometrico'
import { perfilApi, type Consentimiento, type EnvioIdentidad } from './perfilApi'

function aviso(
  estado: EnvioIdentidad['estado'],
  motivoRechazo: string | null = null,
): Consentimiento {
  return {
    texto: 'Consentimiento de prueba',
    version: 'v1',
    aceptadoEn: '2026-01-01T12:00:00Z',
    envio: { estado, enviadoEn: '2026-01-02T12:00:00Z', motivoRechazo },
  }
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

it.each([
  ['PENDIENTE', 'Pendiente de revisión'],
  ['APROBADA', 'Verificación aprobada'],
] as const)('muestra %s sin permitir otra carga', async (estado, titulo) => {
  vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue(aviso(estado))
  render(<ConsentimientoBiometrico />)
  await screen.findByText(titulo)
  expect(screen.queryByText(/Motivo del rechazo/)).toBeNull()
  expect(screen.queryByLabelText('Selfie')).toBeNull()
})

it('permite corregir un rechazo anterior sin motivo registrado', async () => {
  vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue(aviso('RECHAZADA'))
  render(<ConsentimientoBiometrico />)
  await screen.findByText(/No se registró un motivo/)
  expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Reenviar fotos' }).disabled).toBe(
    true,
  )
})

it('conserva el motivo y las fotos tras un error y los retira cuando el reenvío se confirma', async () => {
  const motivo = 'No se lee la fecha del documento.'
  vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue(aviso('RECHAZADA', motivo))
  const enviar = vi
    .spyOn(perfilApi, 'enviarIdentidad')
    .mockRejectedValueOnce(new Error('Error al enviar'))
    .mockResolvedValueOnce(aviso('PENDIENTE'))
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:foto'
      static revokeObjectURL = vi.fn()
    },
  )
  render(<ConsentimientoBiometrico />)
  await screen.findByText('Verificación rechazada')
  const boton = screen.getByRole<HTMLButtonElement>('button', { name: 'Reenviar fotos' })
  for (const nombre of ['Anverso del documento', 'Reverso del documento', 'Selfie']) {
    expect(boton.disabled).toBe(true)
    const archivo = new File(['foto'], nombre + '.jpg', { type: 'image/jpeg' })
    fireEvent.change(screen.getByLabelText(nombre, { selector: 'input' }), {
      target: { files: [archivo] },
    })
  }
  expect(boton.disabled).toBe(false)
  fireEvent.click(boton)
  await screen.findByText('Error al enviar')
  expect(screen.getByText(motivo)).toBeTruthy()
  fireEvent.click(boton)
  await screen.findByText('Pendiente de revisión')
  expect(enviar).toHaveBeenCalledTimes(2)
  expect(screen.queryByText(motivo)).toBeNull()
  expect(screen.queryByText('Reenviar fotos')).toBeNull()
})
