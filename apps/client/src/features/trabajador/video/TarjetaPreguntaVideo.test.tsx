// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { MSJ_SIN_CONEXION, TarjetaPreguntaVideo } from './TarjetaPreguntaVideo'
import { apiFetch } from '../../../shared/lib/sesion'

vi.mock('../../../shared/lib/sesion', () => ({ apiFetch: vi.fn() }))

const pregunta = {
  id: 'p1',
  tipo: 'OPCION_UNICA' as const,
  enunciado: '¿Qué protege la cabeza?',
  segundo: 40,
  opciones: [
    { id: 'a', texto: 'Casco' },
    { id: 'b', texto: 'Gorra' },
  ],
  resuelta: false,
}
const ruta = '/api/mis-capacitaciones/c/capsulas/v/preguntas/p1/respuesta'
const responde = (cuerpo: object, status = 200) =>
  vi.mocked(apiFetch).mockResolvedValueOnce(
    new Response(JSON.stringify(cuerpo), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  )
const enviado = (i: number) =>
  JSON.parse(String(vi.mocked(apiFetch).mock.calls[i][1]?.body)) as {
    clave: string
    opciones: string[]
  }

let alAcertar: ReturnType<typeof vi.fn<() => void>>
let alRepasar: ReturnType<typeof vi.fn<() => void>>
beforeEach(() => {
  alAcertar = vi.fn()
  alRepasar = vi.fn()
  render(
    <TarjetaPreguntaVideo
      pregunta={pregunta}
      rutaRespuesta={ruta}
      alAcertar={alAcertar}
      alRepasar={alRepasar}
    />,
  )
})
afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('CA2: al fallar muestra la explicación sin revelar la correcta y deja reintentar o repasar', async () => {
  responde({ correcta: false, explicacion: 'El casco protege de golpes.', numeroIntento: 1 })
  const responder = screen.getByRole('button', { name: 'Responder' })
  expect((responder as HTMLButtonElement).disabled).toBe(true)
  fireEvent.click(screen.getByRole('radio', { name: 'Gorra' }))
  fireEvent.click(responder)

  expect(await screen.findByText(/No es correcto/)).toBeTruthy()
  expect(screen.getByText('El casco protege de golpes.')).toBeTruthy()
  expect(vi.mocked(apiFetch)).toHaveBeenCalledWith(
    ruta,
    expect.objectContaining({ method: 'POST' }),
  )
  expect(enviado(0).opciones).toEqual(['b'])
  // La opción correcta no se marca: solo la elegida, como errónea.
  expect(screen.getByRole('radio', { name: 'Casco' }).className).not.toContain('ds-active')
  expect(screen.queryByRole('button', { name: 'Continuar el video' })).toBeNull()

  fireEvent.click(screen.getByRole('button', { name: /Volver a ver el fragmento/ }))
  expect(alRepasar).toHaveBeenCalled()

  fireEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
  expect(screen.queryByText('El casco protege de golpes.')).toBeNull()
  expect(screen.getByRole('radio', { name: 'Gorra' }).getAttribute('aria-checked')).toBe('false')

  responde({ correcta: true, explicacion: 'El casco protege de golpes.', numeroIntento: 2 })
  fireEvent.click(screen.getByRole('radio', { name: 'Casco' }))
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }))
  expect(await screen.findByText('¡Correcto!')).toBeTruthy()
  // Cada envío es un evento distinto: clave nueva.
  expect(enviado(1).clave).not.toBe(enviado(0).clave)
  fireEvent.click(screen.getByRole('button', { name: 'Continuar el video' }))
  expect(alAcertar).toHaveBeenCalled()
})

test('CA3: si falla la red, reintenta con la misma clave para no duplicar el evento', async () => {
  vi.mocked(apiFetch).mockRejectedValueOnce(new TypeError('Failed to fetch'))
  fireEvent.click(screen.getByRole('radio', { name: 'Casco' }))
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }))
  expect(await screen.findByText(MSJ_SIN_CONEXION)).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Continuar el video' })).toBeNull()

  responde({ correcta: true, explicacion: 'Bien.', numeroIntento: 1 })
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }))
  expect(await screen.findByText('¡Correcto!')).toBeTruthy()
  expect(enviado(1).clave).toBe(enviado(0).clave)
})

test('un error del servidor se muestra y no deja continuar', async () => {
  responde({ message: 'Esta capacitación ya no admite avance.' }, 403)
  fireEvent.click(screen.getByRole('radio', { name: 'Casco' }))
  fireEvent.click(screen.getByRole('button', { name: 'Responder' }))
  expect(await screen.findByText('Esta capacitación ya no admite avance.')).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Continuar el video' })).toBeNull()
})
