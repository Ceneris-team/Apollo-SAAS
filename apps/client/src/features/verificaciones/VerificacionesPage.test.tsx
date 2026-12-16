// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { apiFetch } from '../../shared/lib/sesion'
import { VerificacionesPage } from './VerificacionesPage'
import type { Solicitud } from './verificacionesApi'

vi.mock('../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: ReactNode }) => children,
}))
vi.mock('../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

const referencia = { version: 'v1', enviadoEn: '2026-12-15T15:30:00.123Z' }
const solicitud: Solicitud = {
  ...referencia,
  usuarioId: 'u1',
  nombres: 'María',
  apellidos: 'Torres',
  tipoDocumento: 'DNI',
  numeroDocumento: '01234567',
  sede: { id: 's1', nombre: 'Lima' },
  estado: 'PENDIENTE',
}
const base = '/api/verificaciones-identidad'
const api = vi.mocked(apiFetch)
const decode = vi.fn()
const revocar = vi.fn()

beforeEach(() => {
  vi.stubGlobal(
    'Image',
    class {
      decode = decode
    },
  )
  vi.stubGlobal(
    'URL',
    class extends URL {
      static createObjectURL = () => 'blob:prueba'
      static revokeObjectURL = revocar
    },
  )
})

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  vi.unstubAllGlobals()
})

function bandeja(item = solicitud, paginas = 1) {
  api.mockImplementation(async (url) => {
    if (url.includes('/enlace?')) {
      return Response.json({ url: url.replace('/enlace?', '?') + '&token=prueba' })
    }
    if (url.includes('/fotos/')) return new Response(new Blob(['foto']))
    if (url.includes('/u1')) return Response.json(item)
    return Response.json({ items: [item], total: 1, pagina: 1, paginas, tamano: 10 })
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <VerificacionesPage rol="SUPERVISOR" />
    </QueryClientProvider>,
  )
}

async function pulsar(name: string | RegExp) {
  fireEvent.click(await screen.findByRole('button', { name }))
}

it('busca por nombre y DNI, conserva los ceros y reinicia la página al filtrar', async () => {
  bandeja(solicitud, 2)
  await screen.findByText('María Torres')
  expect(screen.getAllByText('DNI 01234567').length).toBeGreaterThan(0)
  expect(document.querySelector('time')?.dateTime).toBe(referencia.enviadoEn)
  expect(api).toHaveBeenCalledTimes(1)
  const campo = screen.getByRole('searchbox')
  for (const texto of ['María Torres', '01234567']) {
    fireEvent.change(campo, { target: { value: ' ' + texto + ' ' } })
    await pulsar('Buscar')
    await screen.findByText('María Torres')
    expect(new URL(api.mock.lastCall![0], location.href).searchParams.get('q')).toBe(texto)
  }
  await pulsar('Página siguiente')
  await screen.findByText('María Torres')
  expect(api.mock.lastCall![0]).toContain('pagina=2')
  await pulsar('Pendientes')
  await screen.findByText('María Torres')
  expect(api.mock.lastCall![0]).toContain('pagina=1&tamano=10&q=01234567&estado=PENDIENTE')
})

it('carga las tres fotos del mismo envío y exige un motivo antes de rechazar', async () => {
  bandeja()
  await pulsar(/Revisar solicitud/)
  await screen.findByRole('button', { name: 'Ampliar Selfie' })
  const consulta = '?' + new URLSearchParams(referencia)
  expect(api).toHaveBeenCalledWith(base + '/u1' + consulta, expect.anything())
  for (const campo of ['anverso', 'reverso', 'selfie']) {
    const ruta = base + '/u1/fotos/' + campo
    expect(api).toHaveBeenCalledWith(ruta + '/enlace' + consulta, expect.anything())
    expect(api).toHaveBeenCalledWith(ruta + consulta + '&token=prueba', expect.anything())
  }
  await pulsar('Rechazar')
  const campo = screen.getByLabelText(/Motivo del rechazo/)
  const confirmar = screen.getByRole<HTMLButtonElement>('button', { name: 'Confirmar rechazo' })
  expect(confirmar.disabled).toBe(true)
  for (const invisible of ['  ', '\u3164', '\u200B', '\u0000']) {
    fireEvent.change(campo, { target: { value: invisible } })
    expect(confirmar.disabled).toBe(true)
    screen.getByText(/al menos una letra o un número/)
  }
  fireEvent.change(campo, { target: { value: 'A'.repeat(2001) } })
  expect(confirmar.disabled).toBe(true)
  screen.getByText('2001 / 2000 caracteres')
  screen.getByText(/no puede superar los 2000 caracteres/)
  fireEvent.change(campo, { target: { value: 'A'.repeat(2000) } })
  expect(confirmar.disabled).toBe(false)
  screen.getByText('2000 / 2000 caracteres')
  fireEvent.change(campo, { target: { value: '  Rever\u200Bso borroso.  ' } })
  fireEvent.click(confirmar)
  await waitFor(() => expect(revocar).toHaveBeenCalledTimes(3))
  const post = api.mock.calls.find(([, init]) => init?.method === 'POST')
  expect(post?.[0]).toBe(base + '/u1/decision')
  expect(JSON.parse(String(post?.[1]?.body))).toEqual({
    ...referencia,
    estado: 'RECHAZADA',
    motivoRechazo: 'Reverso borroso.',
  })
  expect(api.mock.lastCall![0]).toContain(base + '?')
})

it('muestra en español el error 413 del proxy al confirmar un rechazo', async () => {
  bandeja()
  await pulsar(/Revisar solicitud/)
  await pulsar('Rechazar')
  fireEvent.change(screen.getByLabelText(/Motivo del rechazo/), {
    target: { value: 'Foto borrosa.' },
  })
  api.mockResolvedValueOnce(new Response('request entity too large', { status: 413 }))
  await pulsar('Confirmar rechazo')
  await screen.findByText(/no puede superar los 2000 caracteres/)
})

it('devuelve el foco a la misma foto al cerrar su ampliación con Escape o la X', async () => {
  bandeja()
  const revisar = await screen.findByRole('button', { name: /Revisar solicitud/ })
  revisar.focus()
  fireEvent.click(revisar)
  for (const nombre of ['Anverso', 'Selfie']) {
    const foto = await screen.findByRole('button', { name: 'Ampliar ' + nombre })
    fireEvent.click(foto)
    const ampliada = await screen.findByRole('dialog', { name: nombre })
    const cerrar = within(ampliada).getByRole('button', { name: 'Cerrar' })
    if (nombre === 'Anverso') fireEvent.keyDown(cerrar, { key: 'Escape' })
    else fireEvent.click(cerrar)
    await waitFor(() => expect(document.activeElement).toBe(foto))
  }
  await pulsar('Cerrar')
  await waitFor(() => expect(document.activeElement).toBe(revisar))
})

it('confirma la aprobación sin motivo y bloquea un segundo intento ante un conflicto', async () => {
  bandeja()
  await pulsar(/Revisar solicitud/)
  await pulsar('Aprobar')
  api.mockResolvedValueOnce(Response.json({ message: 'El envío cambió.' }, { status: 409 }))
  await pulsar('Confirmar aprobación')
  await screen.findByText('El envío cambió.')
  expect(JSON.parse(String(api.mock.lastCall![1]?.body))).toEqual({
    ...referencia,
    estado: 'APROBADA',
  })
  expect(screen.queryByText('Confirmar aprobación')).toBeNull()
  await pulsar('Actualizar bandeja')
  await screen.findByText('María Torres')
})

it('impide decidir si una foto no se puede visualizar y permite reintentar', async () => {
  decode.mockRejectedValueOnce(new Error())
  bandeja()
  await pulsar(/Revisar solicitud/)
  await screen.findByText(/No se pudieron cargar/)
  expect(screen.queryByText('Aprobar')).toBeNull()
  expect(screen.queryByText('Rechazar')).toBeNull()
  await pulsar('Reintentar')
  await screen.findByText('Aprobar')
})

it('muestra la decisión, el motivo y quién revisó en modo de solo lectura', async () => {
  const item = {
    ...solicitud,
    estado: 'RECHAZADA' as const,
    motivoRechazo: 'Foto borrosa.',
    verificacion: {
      verificadoPor: { id: 'u2', nombres: 'Raúl', apellidos: 'Vega' },
      verificadoEn: '2026-12-15T16:00:00.000Z',
    },
  }
  bandeja(item)
  await pulsar(/Ver detalle/)
  const quien = await screen.findByText('Raúl Vega')
  screen.getByText(/Foto borrosa/)
  const fecha = quien.parentElement?.querySelector('time')
  expect(fecha?.dateTime).toBe(item.verificacion.verificadoEn)
  expect(quien.parentElement?.textContent).toBe('Revisado por Raúl Vega el ' + fecha?.textContent)
  expect(screen.queryByText('Rechazar')).toBeNull()
  expect(screen.queryByText('Aprobar')).toBeNull()
})
