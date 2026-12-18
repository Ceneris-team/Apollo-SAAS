// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { RevisionCursoDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import { RevisionSupervisor } from './RevisionSupervisor'

afterEach(cleanup)

const base: RevisionCursoDto = {
  curso: { id: 'curso', titulo: 'Inducción', estado: 'DRAFT', creadoPorId: 'sup' },
  creadoPor: { nombre: 'Sara Quispe', rol: 'SUPERVISOR' },
  observaciones: null,
  enviadaRevisionEn: null,
  publicadaEn: null,
  publicadaPor: null,
  faltantes: [],
  destinatariosPendientes: true,
  puestosAsignados: 0,
  trabajadoresAsignados: 0,
  intentos: 2,
}

test('HU-12 CA1: en borrador el supervisor envía a revisión y nunca ve «Publicar»', () => {
  const onEnviar = vi.fn()
  render(<RevisionSupervisor datos={base} ocupado={false} onEnviar={onEnviar} />)
  fireEvent.click(screen.getByRole('button', { name: 'Enviar a revisión' }))
  expect(onEnviar).toHaveBeenCalledOnce()
  expect(screen.queryByRole('button', { name: /publicar/i })).toBeNull()
  expect(screen.getByText(/los elige el administrador al aprobarla/)).toBeTruthy()
  expect(
    within(screen.getByRole('list', { name: 'Etapas de la capacitación' }))
      .getByText('Borrador')
      .closest('li')
      ?.getAttribute('aria-current'),
  ).toBe('step')
})

test('HU-12: observada muestra las observaciones y permite volver a enviarla', () => {
  render(
    <RevisionSupervisor
      datos={{
        ...base,
        curso: { ...base.curso, estado: 'OBSERVED' },
        observaciones: 'Falta el video de seguridad.',
      }}
      ocupado={false}
      onEnviar={() => {}}
    />,
  )
  expect(screen.getByText('Observaciones del administrador')).toBeTruthy()
  expect(screen.getByText('Falta el video de seguridad.')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Volver a enviar a revisión' })).toBeTruthy()
})

test('HU-12 CA2: en revisión no hay acciones; indica la fecha de envío', () => {
  render(
    <RevisionSupervisor
      datos={{
        ...base,
        curso: { ...base.curso, estado: 'IN_REVIEW' },
        enviadaRevisionEn: '2026-12-15T15:30:00.000Z',
      }}
      ocupado={false}
      onEnviar={() => {}}
    />,
  )
  expect(screen.queryByRole('button')).toBeNull()
  expect(screen.getByRole('status').textContent).toMatch(/La enviaste el .*2026/)
  expect(
    within(screen.getByRole('list', { name: 'Etapas de la capacitación' }))
      .getByText('En revisión')
      .closest('li')
      ?.getAttribute('aria-current'),
  ).toBe('step')
})

test('HU-12: con faltantes deshabilita el botón de enviar a revisión', () => {
  const onEnviar = vi.fn()
  render(
    <RevisionSupervisor
      datos={{ ...base, faltantes: ['Agrega al menos una cápsula al recorrido.'] }}
      ocupado={false}
      onEnviar={onEnviar}
    />,
  )
  const boton = screen.getByRole('button', { name: 'Enviar a revisión' }) as HTMLButtonElement
  expect(boton.disabled).toBe(true)
  expect(screen.getByText('Antes de enviar a revisión')).toBeTruthy()
  fireEvent.click(boton)
  expect(onEnviar).not.toHaveBeenCalled()
})
