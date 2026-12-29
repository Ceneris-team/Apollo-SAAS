// @vitest-environment jsdom
import type { ReactNode } from 'react'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { CursoModulosPage } from './CursoModulosPage'

const { recorrido } = vi.hoisted(() => ({
  recorrido: {
    titulo: 'Curso SST',
    capsulas: [
      { id: 'intro', titulo: 'Introducción', tipo: 'DIAPOSITIVAS' },
      { id: 'revision', titulo: 'Revisión', tipo: 'JUEGO' },
      { id: 'cierre', titulo: 'Cierre', tipo: 'JUEGO' },
    ],
    juegosCompletados: ['cierre'],
    videosCompletados: [],
    puntoGuardado: { seccionId: 'cierre', completadas: ['intro', 'cierre'] },
  },
}))

vi.mock('../../shared/components/layout/TrabajadorLayout', () => ({
  TrabajadorLayout: ({ children }: { children: ReactNode }) => <>{children}</>,
}))
vi.mock('../../shared/lib/sesion', () => ({
  apiFetch: async () => Response.json(recorrido),
  RUTA_PERFIL: '/perfil',
}))
vi.mock('./ResultadoNota', () => ({ ResultadoNota: () => null }))
vi.mock('./misCapacitaciones', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./misCapacitaciones')>()),
  cargarMisCapacitaciones: async () => ({
    capacitaciones: [
      { id: 'curso', estado: 'EN_CURSO', avance: { completadas: 2, porcentaje: 67 } },
    ],
  }),
}))
vi.mock('./CapsulasCapacitacionModal', () => ({ CapsulasCapacitacionModal: () => null }))

afterEach(cleanup)

test('muestra bloqueados los módulos posteriores a la primera cápsula pendiente', async () => {
  render(<CursoModulosPage cursoId="curso" />)
  expect(await screen.findByText('1 de 3 módulos')).toBeTruthy()
  expect(screen.getByRole('progressbar').getAttribute('aria-valuenow')).toBe('33')
  fireEvent.click(screen.getByRole('button', { name: 'Contenido' }))
  expect(
    (screen.getByRole('button', { name: /Cierre.*Bloqueado/ }) as HTMLButtonElement).disabled,
  ).toBe(true)
  expect(
    (screen.getByRole('button', { name: /Siguiente.*Cierre/ }) as HTMLButtonElement).disabled,
  ).toBe(true)
  expect(
    (screen.getByRole('button', { name: /Anterior.*Introducción/ }) as HTMLButtonElement).disabled,
  ).toBe(false)
})

test('DEF-183: en un enlace directo, el fondo espera a que la diapositiva esté pintada', async () => {
  const hueco = vi.fn((cb: () => void) => {
    cb()
    return 1
  })
  vi.stubGlobal('requestIdleCallback', hueco)
  vi.stubGlobal('cancelIdleCallback', () => {})
  const imagen = document.createElement('img')
  document.body.append(imagen)
  try {
    render(<CursoModulosPage cursoId="curso" capsulaInicial="intro" />)
    await waitFor(() => expect(screen.queryByText('Cargando la capacitación…')).toBeNull())
    // La vista previa borrosa (sin texto alternativo) no cuenta.
    fireEvent.load(imagen)
    expect(hueco).not.toHaveBeenCalled()
    expect(screen.queryByText('1 de 3 módulos')).toBeNull()
    imagen.alt = 'Diapositiva 1 de 12'
    fireEvent.load(imagen)
    expect(await screen.findByText('1 de 3 módulos')).toBeTruthy()
  } finally {
    imagen.remove()
    vi.unstubAllGlobals()
  }
})

test('DEF-183: si la cápsula no es de diapositivas, basta con un hueco del navegador', async () => {
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
    cb()
    return 1
  })
  vi.stubGlobal('cancelIdleCallback', () => {})
  try {
    render(<CursoModulosPage cursoId="curso" capsulaInicial="revision" />)
    expect(await screen.findByText('1 de 3 módulos')).toBeTruthy()
  } finally {
    vi.unstubAllGlobals()
  }
})

test('DEF-183: con los datos ya recibidos, el curso sale sin «Cargando» y solo sirven una vez', async () => {
  const { datosCurso } = await import('./cursoDirecto')
  datosCurso.actual = {
    cursoId: 'curso',
    recorrido: { ...recorrido, titulo: 'Curso adelantado' },
    mias: { capacitaciones: [{ id: 'curso', estado: 'EN_CURSO' }] },
  } as unknown as typeof datosCurso.actual
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
    cb()
    return 1
  })
  vi.stubGlobal('cancelIdleCallback', () => {})
  try {
    render(<CursoModulosPage cursoId="curso" capsulaInicial="revision" />)
    expect(screen.queryByText('Cargando la capacitación…')).toBeNull()
    expect(screen.getByRole('heading', { name: 'Curso adelantado' })).toBeTruthy()
    expect(datosCurso.actual).toBeUndefined()
    cleanup()
    render(<CursoModulosPage cursoId="curso" capsulaInicial="revision" />)
    expect(screen.getByText('Cargando la capacitación…')).toBeTruthy()
    expect(await screen.findByRole('heading', { name: 'Curso SST' })).toBeTruthy()
  } finally {
    vi.unstubAllGlobals()
  }
})

test('DEF-5011: la evaluación final muestra la mejor nota con coma, como «Tu resultado»', async () => {
  const { datosCurso } = await import('./cursoDirecto')
  datosCurso.actual = {
    cursoId: 'curso',
    recorrido: {
      ...recorrido,
      juegosCompletados: ['revision', 'cierre'],
      puntoGuardado: { seccionId: 'cierre', completadas: ['intro', 'revision', 'cierre'] },
    },
    mias: {
      capacitaciones: [
        {
          id: 'curso',
          estado: 'APROBADA',
          avance: { completadas: 3, porcentaje: 100 },
          nota: { mejor: 14.4, minima: 10.5, intentosUsados: 1, intentosMaximos: 3 },
        },
      ],
    },
  } as unknown as typeof datosCurso.actual
  vi.stubGlobal('requestIdleCallback', (cb: () => void) => {
    cb()
    return 1
  })
  vi.stubGlobal('cancelIdleCallback', () => {})
  const { container } = render(<CursoModulosPage cursoId="curso" capsulaInicial="revision" />)
  fireEvent.click(await screen.findByRole('button', { name: 'Contenido' }))
  fireEvent.click(screen.getAllByRole('button', { name: /Evaluación final/ })[0])
  expect(await screen.findByText('14,4')).toBeTruthy()
  expect(screen.getByText('10,5 / 20')).toBeTruthy()
  expect(container.textContent).not.toMatch(/14\.4|10\.5/)
  vi.unstubAllGlobals()
})
