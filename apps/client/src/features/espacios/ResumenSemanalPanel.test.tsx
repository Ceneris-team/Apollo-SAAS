// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RespuestaHistorialResumenSemanalDto } from '@apollo/shared/src/dtos/resumen-semanal.dto'
import { ResumenSemanalPanel } from './ResumenSemanalPanel'
import { obtenerResumenSemanalApi } from './resumenSemanalApi'

vi.mock('./resumenSemanalApi', () => ({
  obtenerResumenSemanalApi: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const RESPUESTA_ADMIN: RespuestaHistorialResumenSemanalDto = {
  programacion: {
    diaSemana: 'Lunes',
    hora: '08:00',
    zonaHoraria: 'America/Lima',
    periodoActual: '2026-W53',
    periodoEtiqueta: 'Semana 2026-W53 · 28/12/2026 al 03/01/2027',
    maxIntentos: 3,
  },
  notaProveedor:
    '«Aceptado por el proveedor» indica que Amazon SES aceptó la solicitud de envío; no confirma la entrega al buzón del destinatario.',
  vistaPrevia: null,
  items: [
    {
      id: 'env-1',
      periodo: '2026-W53',
      periodoEtiqueta: 'Semana 2026-W53 · 28/12/2026 al 03/01/2027',
      supervisorId: 'sup-1',
      supervisorNombre: 'Mario Salas',
      supervisorUsuario: 'sup.norte',
      correoDestino: 'mario@minera.pe',
      sedeNombre: 'Sede Norte',
      areaNombre: 'Operaciones',
      estado: 'ACEPTADO_PROVEEDOR',
      estadoEtiqueta: 'Aceptado por el proveedor',
      totalPendientes: 2,
      totalVencidas: 1,
      intentos: 1,
      proveedorIntentoId: 'int-1',
      proveedorMensajeId: 'msg-1',
      codigoError: null,
      motivoError: null,
      procesadoEn: '2026-12-28T13:05:00.000Z',
    },
    {
      id: 'env-2',
      periodo: '2026-W53',
      periodoEtiqueta: 'Semana 2026-W53 · 28/12/2026 al 03/01/2027',
      supervisorId: 'sup-2',
      supervisorNombre: 'Diego SinCorreo',
      supervisorUsuario: 'sup.sur',
      correoDestino: null,
      sedeNombre: 'Sede Sur',
      areaNombre: null,
      estado: 'SIN_CORREO_VALIDO',
      estadoEtiqueta: 'Sin correo válido',
      totalPendientes: 0,
      totalVencidas: 0,
      intentos: 1,
      proveedorIntentoId: null,
      proveedorMensajeId: null,
      codigoError: 'CORREO_INVALIDO',
      motivoError: 'El supervisor no tiene un correo electrónico válido registrado.',
      procesadoEn: '2026-12-28T13:05:01.000Z',
    },
  ],
}

describe('HU-74 · ResumenSemanalPanel', () => {
  it('muestra al administrador el seguimiento de envíos con nota del proveedor y fallos para revisión', async () => {
    vi.mocked(obtenerResumenSemanalApi).mockResolvedValue(RESPUESTA_ADMIN)

    render(<ResumenSemanalPanel rol="ADMINISTRADOR_EMPRESA" />)

    const tabla = await screen.findByRole('table', {
      name: 'Historial de envíos del resumen semanal',
    })
    expect(screen.getByText(/no confirma la entrega al buzón/i)).toBeTruthy()
    expect(within(tabla).getByText('Mario Salas')).toBeTruthy()
    expect(within(tabla).getByText('Aceptado por el proveedor')).toBeTruthy()
    expect(within(tabla).getByText('Diego SinCorreo')).toBeTruthy()
    expect(within(tabla).getByText('Sin correo válido')).toBeTruthy()
    expect(
      within(tabla).getByText(/El supervisor no tiene un correo electrónico válido registrado/i),
    ).toBeTruthy()
  })

  it('muestra al supervisor la vista previa con pendientes y fecha límite y avisa si falta correo', async () => {
    vi.mocked(obtenerResumenSemanalApi).mockResolvedValue({
      ...RESPUESTA_ADMIN,
      vistaPrevia: {
        periodo: '2026-W53',
        periodoEtiqueta: 'Semana 2026-W53 · 28/12/2026 al 03/01/2027',
        alcance: { sede: 'Sede Norte', area: 'Operaciones' },
        correoDestino: null,
        correoValido: false,
        totalPendientes: 1,
        totalVencidas: 1,
        totalTrabajadores: 1,
        pendientes: [
          {
            trabajadorId: 't-1',
            trabajador: 'Rosa Huamán',
            sede: 'Sede Norte',
            area: 'Operaciones',
            capacitacionId: 'c-1',
            capacitacion: 'Bloqueo y etiquetado',
            estado: 'PENDIENTE',
            avance: 0,
            fechaLimite: '2026-12-20',
            diasRestantes: -8,
            vencida: true,
          },
        ],
      },
      items: [],
    })

    render(<ResumenSemanalPanel rol="SUPERVISOR" />)

    expect(await screen.findByText('Rosa Huamán')).toBeTruthy()
    expect(screen.getByText(/Límite: 20\/12\/2026 \(vencida\)/)).toBeTruthy()
    expect(screen.getByRole('alert').textContent).toContain(
      'No tienes un correo electrónico válido configurado',
    )
  })

  it('traduce fallos de red en inglés al español y permite reintentar', async () => {
    const user = userEvent.setup()
    vi.mocked(obtenerResumenSemanalApi)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(RESPUESTA_ADMIN)

    render(<ResumenSemanalPanel rol="ADMINISTRADOR_EMPRESA" />)

    const alerta = await screen.findByRole('alert')
    expect(alerta.textContent).toContain('No se pudo conectar con el servidor')
    expect(alerta.textContent).not.toMatch(/failed to fetch/i)

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Mario Salas')).toBeTruthy()
  })
})
