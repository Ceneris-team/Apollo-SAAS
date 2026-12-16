// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it, onTestFinished, vi } from 'vitest'
import { ConsentimientoBiometrico } from './ConsentimientoBiometrico'
import { fechaPerfil, perfilApi, type Consentimiento, type EnvioIdentidad } from './perfilApi'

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
  render(<ConsentimientoBiometrico region="ES_PE" />)
  await screen.findByText(titulo)
  expect(screen.queryByText(/Motivo del rechazo/)).toBeNull()
  expect(screen.queryByLabelText('Selfie')).toBeNull()
})

it('permite corregir un rechazo anterior sin motivo registrado', async () => {
  vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue(aviso('RECHAZADA'))
  render(<ConsentimientoBiometrico region="ES_PE" />)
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
  render(<ConsentimientoBiometrico region="ES_PE" />)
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

it('DEF-81: las fechas de consentimiento y envío siguen la región del perfil', async () => {
  const datos = aviso('PENDIENTE')
  vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue(datos)
  const { rerender } = render(<ConsentimientoBiometrico region="ES_ES" />)
  await screen.findByText('Pendiente de revisión')
  for (const region of ['ES_ES', 'ES_PE', 'EN_US'] as const) {
    rerender(<ConsentimientoBiometrico region={region} />)
    for (const fecha of [datos.aceptadoEn!, datos.envio!.enviadoEn]) {
      const hora = document.querySelector('time[datetime="' + fecha + '"]')
      expect(hora?.textContent).toBe(fechaPerfil(fecha, region))
    }
  }
})

it('DEF-133: solicita nuevas fotos cuando la aprobación corresponde a datos anteriores', async () => {
  const datos = aviso('APROBADA')
  vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue({
    ...datos,
    envio: { ...datos.envio!, requiereNuevoEnvio: true },
  })
  render(<ConsentimientoBiometrico region="ES_PE" />)
  await screen.findByText('Se requiere una nueva verificación')
  expect(screen.getByRole('button', { name: 'Reenviar fotos' })).toBeTruthy()
  expect(screen.queryByText('Verificación aprobada')).toBeNull()
})

it.each(['Cancelar', 'Escape'])(
  'DEF-82: devuelve el foco al botón de origen con %s',
  async (cierre) => {
    vi.spyOn(perfilApi, 'consentimiento').mockResolvedValue(aviso('RECHAZADA'))
    // jsdom no implementa la apertura ni el cierre del diálogo nativo.
    const dialogo = HTMLDialogElement.prototype
    if (!dialogo.showModal) {
      dialogo.showModal = function () {
        this.open = true
        this.querySelector('button')?.focus()
      }
      dialogo.close = function () {
        this.open = false
      }
      onTestFinished(() => {
        Reflect.deleteProperty(dialogo, 'showModal')
        Reflect.deleteProperty(dialogo, 'close')
      })
    }
    render(<ConsentimientoBiometrico region="ES_PE" />)
    const botones = await screen.findAllByRole('button', { name: 'Usar cámara' })
    const reverso = botones[1]
    fireEvent.click(reverso)
    const cancelar = screen.getByRole('button', { name: 'Cancelar' })
    expect(document.activeElement).toBe(cancelar)
    if (cierre === 'Cancelar') fireEvent.click(cancelar)
    else fireEvent(screen.getByRole('dialog'), new Event('cancel'))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(document.activeElement).toBe(reverso)
  },
)
