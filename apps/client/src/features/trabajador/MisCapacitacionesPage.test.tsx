// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import type { MisCapacitacionesDto } from '@apollo/shared/src/dtos/mis-capacitaciones.dto'
import { MisCapacitacionesPage } from './MisCapacitacionesPage'
import { cargarMisCapacitaciones } from './misCapacitaciones'
import { obtenerUsuarioSesion } from '../../shared/lib/sesion'
import { descargarDesdeLista } from '../certificados/descargarDesdeLista'
import {
  obtenerPdfCertificado,
  guardarPdfCertificado,
  CertificadoEnPreparacion,
} from '../certificados/descargarCertificado'

vi.mock('../certificados/descargarCertificado', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../certificados/descargarCertificado')>()),
  obtenerPdfCertificado: vi.fn(),
  guardarPdfCertificado: vi.fn(),
}))

vi.mock('../certificados/descargarDesdeLista', () => ({ descargarDesdeLista: vi.fn() }))

vi.mock('../../shared/components/layout/TrabajadorLayout', () => ({
  TrabajadorLayout: ({ children }: { children: ReactNode }) => children,
}))

vi.mock('./misCapacitaciones', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./misCapacitaciones')>()
  return { ...actual, cargarMisCapacitaciones: vi.fn() }
})

vi.mock('../../shared/lib/sesion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/lib/sesion')>()
  return {
    ...actual,
    obtenerUsuarioSesion: vi.fn(() => ({
      id: 'ana',
      email: null,
      username: 'ana',
      role: 'TRABAJADOR',
      tenantId: 'empresa',
      companySubdomain: 'demo',
      debeCambiarPassword: false,
    })),
  }
})

const datos: MisCapacitacionesDto = {
  trabajador: { nombres: 'Ana', puesto: 'Operaria' },
  hoy: '2026-12-15',
  sinPuesto: false,
  resumen: {
    total: 2,
    pendientes: 0,
    enCurso: 0,
    sinIntentos: 0,
    aprobadas: 2,
    soloConsulta: 0,
    proximoVencimiento: null,
  },
  continuarId: null,
  capacitaciones: [
    {
      id: 'curso-retenido',
      titulo: 'Bloqueo y etiquetado',
      descripcion: 'Curso',
      categoria: 'SST',
      duracionMinutos: 20,
      estado: 'APROBADA',
      avance: { porcentaje: 100, completadas: 2, total: 2 },
      nota: { mejor: 18, minima: 11, intentosUsados: 1, intentosMaximos: 3, intentosRestantes: 2 },
      fechaLimite: null,
      diasRestantes: null,
      urgencia: null,
      aprobadoEn: '2026-12-15T15:00:00.000Z',
      certificadoRetenido: true,
      historial: false,
      obligatoria: true,
      soloConsulta: false,
    },
    {
      id: 'curso-emitido',
      titulo: 'Uso de EPP',
      descripcion: 'Curso',
      categoria: 'SST',
      duracionMinutos: 15,
      estado: 'APROBADA',
      avance: { porcentaje: 100, completadas: 1, total: 1 },
      nota: { mejor: 19, minima: 11, intentosUsados: 1, intentosMaximos: 3, intentosRestantes: 2 },
      fechaLimite: null,
      diasRestantes: null,
      urgencia: null,
      aprobadoEn: '2026-12-14T15:00:00.000Z',
      certificadoCodigo: '3fe3b588-9ca6-4b09-a379-876fc103eab8',
      certificadoEstadoPdf: 'GENERADO',
      historial: false,
      obligatoria: true,
      soloConsulta: false,
    },
  ],
}

beforeEach(() => {
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue(datos)
})

test('una asignación vencida sin iniciar aparece en su propio grupo con opción de empezar', async () => {
  const curso = {
    ...datos.capacitaciones[0],
    id: 'vencido',
    titulo: 'Inducción vencida',
    estado: 'PENDIENTE' as const,
    urgencia: 'VENCIDA' as const,
    fechaLimite: '2026-12-01',
    diasRestantes: -14,
    aprobadoEn: null,
    certificadoRetenido: false,
    avance: { porcentaje: 0, completadas: 0, total: 2 },
    nota: { mejor: null, minima: 14, intentosUsados: 0, intentosMaximos: 3, intentosRestantes: 3 },
  }
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue({
    ...datos,
    resumen: { ...datos.resumen, total: 1, pendientes: 1, aprobadas: 0 },
    capacitaciones: [curso],
  })
  render(<MisCapacitacionesPage vista="cursos" />)
  expect(await screen.findByRole('heading', { name: 'Vencidas' })).toBeTruthy()
  expect(screen.getAllByText('Inducción vencida')).toHaveLength(1)
  expect(screen.getByText('Plazo vencido')).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Empezar' })).toBeTruthy()
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.mocked(obtenerUsuarioSesion).mockReturnValue({
    id: 'ana',
    email: null,
    username: 'ana',
    role: 'TRABAJADOR',
    tenantId: 'empresa',
    companySubdomain: 'demo',
    debeCambiarPassword: false,
  })
})

test('HU-62 CA1: muestra el certificado retenido con enlace a perfil en cursos, progreso e inicio', async () => {
  const { rerender } = render(<MisCapacitacionesPage vista="progreso" />)
  const enlaceRetenido = await screen.findByRole('link', { name: 'Certificado retenido' })
  expect(enlaceRetenido.getAttribute('href')).toBe('/perfil#seguridad')
  const enlaceEmitido = screen.getByRole('link', { name: 'Ver certificado' })
  expect(enlaceEmitido.getAttribute('href')).toBe(
    '/certificados/3fe3b588-9ca6-4b09-a379-876fc103eab8/documento',
  )

  rerender(<MisCapacitacionesPage vista="cursos" />)
  expect(
    await screen.findByText(/Certificado retenido hasta que se verifique tu identidad en/),
  ).toBeTruthy()
  expect(screen.getAllByRole('link', { name: 'Mi perfil' })[0].getAttribute('href')).toBe(
    '/perfil#seguridad',
  )
  expect(screen.getAllByRole('link', { name: 'Ver certificado' })).toHaveLength(1)

  rerender(<MisCapacitacionesPage vista="inicio" />)
  expect(await screen.findByText('1 con certificado retenido')).toBeTruthy()
})

test('DEF-134: la constancia conserva la nota y la fecha si el curso se reactiva', async () => {
  const curso = datos.capacitaciones[0]
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue({
    ...datos,
    capacitaciones: [
      {
        ...curso,
        estado: 'PENDIENTE',
        nota: { ...curso.nota, mejor: null, intentosUsados: 0 },
        aprobadoEn: null,
        constancia: { nota: 18, aprobadoEn: curso.aprobadoEn! },
      },
    ],
  })
  render(<MisCapacitacionesPage vista="progreso" />)
  const enlace = await screen.findByRole('link', { name: 'Certificado retenido' })
  const fila = within(enlace.closest('tr')!)
  expect(fila.getByText('Bloqueo y etiquetado')).toBeTruthy()
  expect(fila.getByText('18')).toBeTruthy()
  expect(fila.getAllByText(/15.*dic/)).toHaveLength(2)
})

test('descarga el certificado emitido directamente desde el progreso y reutiliza el archivo', async () => {
  const archivo = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
  vi.mocked(obtenerPdfCertificado).mockResolvedValueOnce(archivo)
  render(<MisCapacitacionesPage vista="progreso" />)
  const boton = await screen.findByRole('button', { name: 'Descargar certificado' })
  fireEvent.click(boton)
  await waitFor(() => expect(guardarPdfCertificado).toHaveBeenCalledOnce())
  fireEvent.click(boton)
  await waitFor(() => expect(guardarPdfCertificado).toHaveBeenCalledTimes(2))
  expect(obtenerPdfCertificado).toHaveBeenCalledExactlyOnceWith(
    datos.capacitaciones[1].certificadoCodigo,
    { signal: expect.any(AbortSignal) },
  )
  expect(descargarDesdeLista).not.toHaveBeenCalled()
})

test('conserva la ruta de descarga histórica cuando el DTO no tiene estado PDF', async () => {
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue({
    ...datos,
    capacitaciones: [{ ...datos.capacitaciones[1], certificadoEstadoPdf: undefined }],
  })
  vi.mocked(descargarDesdeLista).mockResolvedValue(undefined)
  render(<MisCapacitacionesPage vista="progreso" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Descargar certificado' }))
  await waitFor(() =>
    expect(descargarDesdeLista).toHaveBeenCalledExactlyOnceWith(
      datos.capacitaciones[1].certificadoCodigo,
      expect.any(AbortSignal),
    ),
  )
})

test('DEF-5011: las notas con decimales usan coma en mis capacitaciones y en mi progreso', async () => {
  const curso = {
    ...datos.capacitaciones[1],
    nota: { ...datos.capacitaciones[1].nota, mejor: 14.4 },
  }
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue({ ...datos, capacitaciones: [curso] })
  const { container, rerender } = render(<MisCapacitacionesPage vista="progreso" />)
  await screen.findByText('Nota promedio')
  await waitFor(() => expect(container.textContent).toContain('14,4'))
  expect(container.textContent).not.toContain('14.4')
  rerender(<MisCapacitacionesPage vista="cursos" />)
  expect(container.textContent).not.toContain('14.4')
})

test('HU-77: la recertificación se puede empezar y conserva a la vista el certificado anterior', async () => {
  const curso = {
    ...datos.capacitaciones[1],
    estado: 'PENDIENTE' as const,
    aprobadoEn: null,
    avance: { porcentaje: 0, completadas: 0, total: 1 },
    nota: { mejor: null, minima: 11, intentosUsados: 0, intentosMaximos: 3, intentosRestantes: 3 },
    constancia: { nota: 19, aprobadoEn: '2025-12-14T15:00:00.000Z' },
    recertificacion: { vencioEn: '2026-12-14' },
  }
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue({
    ...datos,
    resumen: { ...datos.resumen, total: 1, pendientes: 1, aprobadas: 0 },
    capacitaciones: [curso],
  })
  const { rerender } = render(<MisCapacitacionesPage vista="cursos" />)
  expect(
    await screen.findByText(/Recertificación: tu aprobación anterior venció el 14 dic\.? 2026/),
  ).toBeTruthy()
  expect(screen.getByRole('button', { name: 'Empezar' })).toBeTruthy()

  rerender(<MisCapacitacionesPage vista="progreso" />)
  const fila = (await screen.findByRole('link', { name: 'Ver certificado' })).closest('tr')!
  expect(within(fila).getAllByText(/19/).length).toBeGreaterThan(0)
  expect(within(fila).getByText(/Venció el 14 dic\.? 2026/)).toBeTruthy()
})

test('HU-77: una aprobada con vigencia dice cuándo vence', async () => {
  vi.mocked(cargarMisCapacitaciones).mockResolvedValue({
    ...datos,
    resumen: { ...datos.resumen, total: 1, aprobadas: 1 },
    capacitaciones: [{ ...datos.capacitaciones[1], venceEn: '2027-12-14' }],
  })
  render(<MisCapacitacionesPage vista="progreso" />)
  expect(await screen.findByText(/Vence el 14 dic\.? 2027/)).toBeTruthy()
})

test.each(['cursos', 'progreso'] as const)(
  'estado pendiente en %s: comprueba el PDF antes de habilitar descarga',
  async (vista) => {
    vi.mocked(cargarMisCapacitaciones).mockResolvedValue({
      ...datos,
      capacitaciones: [{ ...datos.capacitaciones[1], certificadoEstadoPdf: 'PENDIENTE' }],
    })
    const archivo = new Blob(['%PDF-1.7'], { type: 'application/pdf' })
    vi.mocked(obtenerPdfCertificado).mockResolvedValueOnce(archivo)
    render(<MisCapacitacionesPage vista={vista} />)
    if (vista === 'cursos')
      fireEvent.click(
        within(await screen.findByRole('region', { name: 'Aprobadas' })).getByRole('button', {
          name: 'Ver',
        }),
      )
    expect(await screen.findByText('Certificado en preparación')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Descargar certificado' })).toBeNull()
    expect(screen.getByRole('link', { name: 'Ver certificado' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Comprobar disponibilidad' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Descargar certificado' }))
    await waitFor(() =>
      expect(guardarPdfCertificado).toHaveBeenCalledWith(
        datos.capacitaciones[1].certificadoCodigo,
        archivo,
      ),
    )
  },
)

test('un PDF que vuelve a estar pendiente muestra un aviso recuperable, no un error rojo', async () => {
  vi.mocked(obtenerPdfCertificado).mockRejectedValueOnce(new CertificadoEnPreparacion('PENDIENTE'))
  render(<MisCapacitacionesPage vista="progreso" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Descargar certificado' }))
  expect(await screen.findByText('Certificado en preparación')).toBeTruthy()
  expect(screen.queryByRole('alert')).toBeNull()
  expect(screen.queryByRole('button', { name: 'Descargar certificado' })).toBeNull()
})
