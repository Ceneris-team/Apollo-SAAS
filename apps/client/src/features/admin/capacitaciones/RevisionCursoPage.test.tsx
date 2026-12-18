// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { RevisionCursoDto } from '@apollo/shared/src/dtos/revision-curso.dto'
import RevisionCursoPage from './RevisionCursoPage'
import { revisionCursoApi } from './revisionCursoApi'
import { PendientesRevision } from './PendientesRevision'

vi.mock('./revisionCursoApi', () => ({ revisionCursoApi: vi.fn() }))
vi.mock('./PantallasEdicion', () => ({ PantallasEdicion: () => null }))
vi.mock('../../firmas/ConfiguracionCertificado', () => ({ ConfiguracionCertificado: () => null }))
vi.mock('./AsignarPuestosModal', () => ({ AsignarPuestosModal: () => null }))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

test('enlaza los juegos pendientes a sus editores y la evaluación al curso exacto', () => {
  const pendientes = [
    { mensaje: 'Decidir ante un riesgo', destino: 'juego', capsulaId: 'juego-1' },
    { mensaje: 'Decidir ante un hallazgo', destino: 'juego', capsulaId: 'juego-2' },
    { mensaje: 'Configura las preguntas por intento', destino: 'evaluacion' },
  ] as const
  const datos = {
    curso: { id: 'curso' },
    faltantes: pendientes.map((p) => p.mensaje),
    pendientes: [...pendientes],
  } as RevisionCursoDto
  const { rerender } = render(<PendientesRevision datos={datos} administrador />)
  expect(
    screen.getAllByRole('link', { name: 'Abrir juego' }).map((a) => a.getAttribute('href')),
  ).toEqual([
    '/admin/capacitaciones/curso/capsulas/juego-1/juego',
    '/admin/capacitaciones/curso/capsulas/juego-2/juego',
  ])
  expect(screen.getByRole('link', { name: 'Configurar evaluación' }).getAttribute('href')).toBe(
    '/admin/evaluacion?curso=curso',
  )
  rerender(<PendientesRevision datos={datos} administrador={false} />)
  expect(screen.getAllByRole('link', { name: 'Abrir juego' })[0].getAttribute('href')).toBe(
    '/supervisor/capacitaciones/curso/capsulas/juego-1/juego',
  )
  expect(screen.queryByRole('link', { name: 'Configurar evaluación' })).toBeNull()
  expect(screen.getByText('Lo configura el administrador')).toBeTruthy()
})

test.each([
  [0, 'DRAFT', 'Borrador'],
  [1, 'OBSERVED', 'Borrador · con observaciones'],
  [2, 'OBSERVED', 'Borrador · con observaciones'],
  [1, 'IN_REVIEW', 'En revisión'],
  [1, 'PUBLISHED', 'Publicada'],
] as const)('muestra %i puestos asignados en el estado %s', async (cantidad, estado, etiqueta) => {
  const datos: RevisionCursoDto = {
    curso: { id: 'curso', titulo: 'Inducción', estado, creadoPorId: 'sup' },
    creadoPor: { nombre: 'Sara Quispe', rol: 'SUPERVISOR' },
    observaciones: estado === 'OBSERVED' ? 'Falta revisar el material.' : null,
    enviadaRevisionEn: null,
    publicadaEn: null,
    publicadaPor: null,
    faltantes: [],
    destinatariosPendientes: cantidad === 0,
    puestosAsignados: cantidad,
    trabajadoresAsignados: 0,
    intentos: 2,
  }
  vi.mocked(revisionCursoApi).mockImplementation(async (_, ruta) =>
    ruta === 'revision' ? datos : { asignados: [], coincidencias: [] },
  )

  render(
    <QueryClientProvider client={new QueryClient()}>
      <RevisionCursoPage cursoId="curso" administrador />
    </QueryClientProvider>,
  )

  expect(await screen.findAllByText(etiqueta)).not.toHaveLength(0)
  expect(screen.getByText(`${cantidad} ${cantidad === 1 ? 'puesto' : 'puestos'}`)).toBeTruthy()
  if (datos.observaciones) expect(screen.getByText(datos.observaciones)).toBeTruthy()
  expect(screen.queryByText('Modo demo')).toBeNull()
  expect(Boolean(screen.queryByRole('button', { name: 'Pasar a modo demo' }))).toBe(
    estado === 'PUBLISHED',
  )
  expect(Boolean(screen.queryByRole('button', { name: 'Devolver con observaciones' }))).toBe(
    estado === 'IN_REVIEW',
  )
  if (estado === 'IN_REVIEW') {
    fireEvent.click(screen.getByRole('button', { name: 'Devolver con observaciones' }))
    const modal = within(await screen.findByRole('dialog', { name: 'Devolver capacitación' }))
    expect(modal.getByText('Sara Quispe')).toBeTruthy()
    const confirmar = modal.getByRole('button', {
      name: 'Devolver capacitación',
    }) as HTMLButtonElement
    expect(confirmar.disabled).toBe(true)
    fireEvent.change(modal.getByRole('textbox', { name: 'Observación obligatoria' }), {
      target: { value: 'Completar el material.' },
    })
    expect(confirmar.disabled).toBe(false)
    vi.mocked(revisionCursoApi).mockResolvedValueOnce({
      ...datos,
      curso: { ...datos.curso, estado: 'OBSERVED' },
      observaciones: 'Completar el material.',
    })
    fireEvent.click(confirmar)
    await waitFor(() =>
      expect(revisionCursoApi).toHaveBeenCalledWith('curso', 'revision/devolver', 'POST', {
        observaciones: 'Completar el material.',
      }),
    )
    expect(await screen.findByText('Completar el material.')).toBeTruthy()
  }
})
