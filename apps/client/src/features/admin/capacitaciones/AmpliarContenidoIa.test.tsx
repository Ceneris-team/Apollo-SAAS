// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import { AmpliarContenidoIa } from './AmpliarContenidoIa'
import { materialApi } from './subidaMaterial'

vi.mock('./subidaMaterial', () => ({ materialApi: vi.fn() }))
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
})

test.each(['PREGUNTAS', 'CAPSULAS'] as const)(
  'permite ampliar %s después de una generación completa',
  async (modo) => {
    vi.mocked(materialApi).mockResolvedValueOnce({ estado: 'COMPLETADO', id: 'anterior' })
    const recargar = vi.fn()
    render(<AmpliarContenidoIa cursoId="curso" modo={modo} onCompletado={recargar} />)
    await waitFor(() => expect(materialApi).toHaveBeenCalledTimes(1))
    vi.mocked(materialApi)
      .mockResolvedValueOnce({ estado: 'PENDIENTE', id: 'nueva' })
      .mockResolvedValueOnce({ estado: 'COMPLETADO', id: 'nueva' })
    fireEvent.click(screen.getByRole('button', { name: /Añadir .* con IA/ }))
    await waitFor(() => expect(recargar).toHaveBeenCalledTimes(1))
    expect(materialApi).toHaveBeenCalledWith(
      '/api/capacitaciones/curso/paquete-ia/ampliar',
      'POST',
      { modo },
    )
    expect(screen.getByRole('status').textContent).toContain('Contenido añadido')
  },
)
