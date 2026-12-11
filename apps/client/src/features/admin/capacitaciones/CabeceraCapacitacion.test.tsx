// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { afterEach, expect, test, vi } from 'vitest'
import { useRutaActual } from '../../../shared/lib/navegacion'
import { CabeceraCapacitacion } from './CabeceraCapacitacion'
import { ResultadosCurso } from './ResultadosCurso'
import { revisionCursoApi } from './revisionCursoApi'

vi.mock('./revisionCursoApi', () => ({ revisionCursoApi: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  window.history.replaceState(null, '', '/')
})

test('abre Configuración como pestaña interna de la capacitación', () => {
  function Curso() {
    const ruta = useRutaActual()
    const esRevision = ruta.endsWith('/revision')
    return (
      <>
        <CabeceraCapacitacion
          rol="ADMINISTRADOR_EMPRESA"
          cursoId="curso"
          actual={esRevision ? 'revision' : 'materiales'}
          titulo="Capacitación de prueba"
          descripcion="Administración del curso"
        />
        <p>{esRevision ? 'Opciones del reproductor' : 'Materiales del curso'}</p>
      </>
    )
  }
  window.history.replaceState(null, '', '/admin/capacitaciones/curso/materiales')
  render(
    <QueryClientProvider client={new QueryClient()}>
      <Curso />
    </QueryClientProvider>,
  )
  const nav = within(screen.getByRole('navigation', { name: 'Secciones de la capacitación' }))
  fireEvent.click(nav.getByRole('link', { name: 'Configuración' }))
  expect(window.location.pathname).toBe('/admin/capacitaciones/curso/revision')
  expect(nav.getByRole('link', { name: 'Configuración' }).getAttribute('aria-current')).toBe('page')
  expect(screen.getByText('Opciones del reproductor')).toBeTruthy()
  expect(screen.queryByRole('dialog')).toBeNull()
})

test('reutiliza las notas vigentes al volver a Resultados', async () => {
  vi.mocked(revisionCursoApi).mockResolvedValue({
    total: 1,
    aprobados: 1,
    promedio: 15.55,
    notaMinima: 11,
    pagina: 1,
    paginas: 1,
    trabajadores: [
      {
        id: 'qa',
        nombres: 'Prueba',
        apellidos: 'Apollo',
        usuario: 'qa',
        mejorNota: 15.55,
        intentosUsados: 1,
        aprobado: true,
        completadoEn: null,
      },
    ],
  })
  const cliente = new QueryClient()
  const contenido = (
    <QueryClientProvider client={cliente}>
      <ResultadosCurso cursoId="curso" />
    </QueryClientProvider>
  )
  const { unmount } = render(contenido)
  await screen.findByText('Prueba Apollo')
  unmount()
  render(contenido)
  expect(screen.getByText('Prueba Apollo')).toBeTruthy()
  expect(screen.queryByRole('status', { name: 'Cargando resultados' })).toBeNull()
  expect(revisionCursoApi).toHaveBeenCalledTimes(1)
})
