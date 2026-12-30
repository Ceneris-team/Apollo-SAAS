// @vitest-environment jsdom
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { RespuestaBitacoraDto } from '@apollo/shared/src/dtos/bitacora.dto'
import { NAVEGACION } from '../../shared/lib/espacios'
import { ContextoModoTema } from '../../shared/lib/modoTema'
import { BitacoraPage, type RolBitacora } from './BitacoraPage'
import { consultarBitacoraApi } from './bitacoraApi'

vi.mock('./bitacoraApi', () => ({
  consultarBitacoraApi: vi.fn(),
}))

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

const RESPUESTA_CON_EVENTOS: RespuestaBitacoraDto = {
  items: [
    {
      id: 'acc-id-1',
      ocurridoEn: '2026-12-28T15:30:00.000Z',
      ambito: 'EMPRESA',
      accion: 'ACCESO_DOCUMENTO_IDENTIDAD',
      accionEtiqueta: 'Acceso a documento de identidad',
      actor: {
        id: 'admin-1',
        nombre: 'Carla Mendoza',
        usuario: 'admin.demo',
        rol: 'ADMINISTRADOR_EMPRESA',
      },
      recurso: {
        tipo: 'Documento de identidad',
        etiqueta: 'Rosa Huamán (operario.demo)',
      },
      detalle: 'Visualización de anverso del documento',
    },
    {
      id: 'aud-emp-1',
      ocurridoEn: '2026-12-28T14:00:00.000Z',
      ambito: 'PLATAFORMA',
      accion: 'EMPRESA_REACTIVADA',
      accionEtiqueta: 'Reactivación de empresa',
      actor: {
        id: 'super-1',
        nombre: 'Superadministrador de plataforma',
        usuario: null,
        rol: 'SUPERADMIN',
      },
      recurso: {
        tipo: 'Empresa',
        etiqueta: 'Minera Cordillera Ficticia DEMO',
      },
      detalle: 'Estado cambiado de Suspendida a Activa',
    },
  ],
  total: 2,
  pagina: 1,
  tamano: 15,
  paginas: 1,
  retencionAnios: 5,
  tiposAccionDisponibles: [
    { codigo: 'ACCESO_DOCUMENTO_IDENTIDAD', etiqueta: 'Acceso a documento de identidad' },
    { codigo: 'EMPRESA_REACTIVADA', etiqueta: 'Reactivación de empresa' },
    { codigo: 'USUARIO_CREADO', etiqueta: 'Creación de usuario' },
  ],
}

function renderizarBitacora(rol: RolBitacora) {
  return render(
    <ContextoModoTema.Provider value={{ modo: 'light', resuelto: 'light', cambiarModo: vi.fn() }}>
      <BitacoraPage rol={rol} />
    </ContextoModoTema.Provider>,
  )
}

describe('HU-73 · BitacoraPage y navegación por rol', () => {
  it('CA-1 y CA-5: muestra los eventos disponibles con fecha y hora en Perú, actor, acción y recurso afectado', async () => {
    vi.mocked(consultarBitacoraApi).mockResolvedValue(RESPUESTA_CON_EVENTOS)

    renderizarBitacora('ADMINISTRADOR_EMPRESA')

    const tabla = await screen.findByRole('table', {
      name: 'Eventos de la bitácora administrativa',
    })
    await waitFor(() => expect(within(tabla).getByText('Carla Mendoza')).toBeTruthy())

    // 15:30Z corresponde a 10:30 en hora de Perú (America/Lima, UTC-05:00).
    expect(within(tabla).getByText(/28\/12\/2026.*10:30/)).toBeTruthy()
    expect(within(tabla).getByText('Acceso a documento de identidad')).toBeTruthy()
    expect(within(tabla).getByText('Rosa Huamán (operario.demo)')).toBeTruthy()
    expect(within(tabla).getByText('Reactivación de empresa')).toBeTruthy()
    expect(screen.getByText('2 eventos registrados')).toBeTruthy()
  })

  it('CA-2: filtra por periodo, actor y tipo de acción, valida rango de fechas invertido y permite limpiar filtros', async () => {
    const user = userEvent.setup()
    vi.mocked(consultarBitacoraApi).mockResolvedValue(RESPUESTA_CON_EVENTOS)

    renderizarBitacora('ADMINISTRADOR_EMPRESA')
    await screen.findByText('Carla Mendoza')

    const desde = screen.getByLabelText('Desde')
    const hasta = screen.getByLabelText('Hasta')

    await user.type(desde, '2026-12-29')
    await user.type(hasta, '2026-12-20')
    await user.click(screen.getByRole('button', { name: /Filtrar bitácora/i }))

    expect(
      screen.getByText('La fecha inicial no puede ser posterior a la fecha final.'),
    ).toBeTruthy()
    expect(consultarBitacoraApi).toHaveBeenCalledTimes(1)

    await user.clear(desde)
    await user.type(desde, '2026-12-01')
    await user.clear(hasta)
    await user.type(hasta, '2026-12-28')
    await user.type(screen.getByLabelText('Actor'), 'Carla')
    await user.selectOptions(screen.getByLabelText('Tipo de acción'), 'ACCESO_DOCUMENTO_IDENTIDAD')
    await user.click(screen.getByRole('button', { name: /Filtrar bitácora/i }))

    await waitFor(() =>
      expect(consultarBitacoraApi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          desde: '2026-12-01',
          hasta: '2026-12-28',
          actor: 'Carla',
          accion: 'ACCESO_DOCUMENTO_IDENTIDAD',
          pagina: 1,
        }),
      ),
    )

    await user.click(screen.getByRole('button', { name: /Limpiar filtros/i }))
    await waitFor(() =>
      expect(consultarBitacoraApi).toHaveBeenLastCalledWith(
        expect.objectContaining({
          desde: '',
          hasta: '',
          actor: '',
          accion: '',
          pagina: 1,
        }),
      ),
    )
  })

  it('CA-3: expone el enlace de Bitácora solo a SUPERADMIN y ADMINISTRADOR_EMPRESA, nunca a SUPERVISOR ni TRABAJADOR', () => {
    const rutasRol = (rol: keyof typeof NAVEGACION) =>
      NAVEGACION[rol].flatMap((seccion) => seccion.items.map((i) => i.href))

    expect(rutasRol('SUPERADMIN')).toContain('/superadmin/bitacora')
    expect(rutasRol('ADMINISTRADOR_EMPRESA')).toContain('/admin/bitacora')
    expect(rutasRol('SUPERVISOR').some((href) => href.includes('bitacora'))).toBe(false)
    expect(rutasRol('TRABAJADOR').some((href) => href.includes('bitacora'))).toBe(false)
  })

  it('CA-4: muestra un mensaje claro cuando no hay resultados y permite reintentar ante error del servidor', async () => {
    const user = userEvent.setup()
    vi.mocked(consultarBitacoraApi)
      .mockRejectedValueOnce(new Error('No se pudo conectar con el servidor.'))
      .mockResolvedValueOnce({
        items: [],
        total: 0,
        pagina: 1,
        tamano: 15,
        paginas: 0,
        retencionAnios: 5,
        tiposAccionDisponibles: [
          { codigo: 'EMPRESA_SUSPENDIDA', etiqueta: 'Suspensión de empresa' },
        ],
        empresasDisponibles: [{ id: 'emp-1', razonSocial: 'Minera Demo' }],
      })

    renderizarBitacora('SUPERADMIN')

    expect((await screen.findByRole('alert')).textContent).toContain(
      'No se pudo conectar con el servidor.',
    )

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Aún no hay eventos registrados en la bitácora')).toBeTruthy()
    expect(screen.getByLabelText('Empresa')).toBeTruthy()
  })

  it('DEF-273 y OBS-190: traduce fallos de red en inglés al español, permite reintentar y hace enfocable la tabla desplazable', async () => {
    const user = userEvent.setup()
    vi.mocked(consultarBitacoraApi)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockRejectedValueOnce(new TypeError('Load failed'))
      .mockResolvedValueOnce(RESPUESTA_CON_EVENTOS)

    renderizarBitacora('ADMINISTRADOR_EMPRESA')

    const alerta1 = await screen.findByRole('alert')
    expect(alerta1.textContent).toContain('No se pudo conectar con el servidor')
    expect(alerta1.textContent).not.toMatch(/failed to fetch|load failed/i)

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    const alerta2 = await screen.findByRole('alert')
    expect(alerta2.textContent).toContain('No se pudo conectar con el servidor')
    expect(alerta2.textContent).not.toMatch(/failed to fetch|load failed/i)

    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    await screen.findByText('Carla Mendoza')

    const regionTabla = screen.getByRole('region', {
      name: 'Eventos de la bitácora administrativa',
    })
    expect(regionTabla.getAttribute('tabindex')).toBe('0')
  })
})
