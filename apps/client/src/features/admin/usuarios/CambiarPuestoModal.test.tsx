// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import type { CatalogoItemDto, UsuarioListadoDto } from '@apollo/shared/src/dtos/usuario.dto'
import { CambiarPuestoModal } from './CambiarPuestoModal'
import { cambiarPuesto } from './usuariosApi'

vi.mock('./usuariosApi', () => ({
  cambiarPuesto: vi.fn(),
  vistaPreviaCambioPuesto: vi.fn(() => new Promise(() => {})),
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const item = (id: string, nombre: string, extra: object = {}) =>
  ({ id, nombre, disponible: true, ...extra }) as unknown as CatalogoItemDto

const usuario = {
  id: 'u1',
  nombres: 'Ana',
  apellidos: 'Ríos',
  sede: { id: 's1', nombre: 'Lima' },
  area: { id: 'a1', nombre: 'Operaciones' },
  puesto: { id: 'p1', nombre: 'Operario' },
} as unknown as UsuarioListadoDto

test('DEF-68: el aviso del intento anterior desaparece al elegir otro destino', async () => {
  vi.mocked(cambiarPuesto).mockRejectedValueOnce(
    new Error('El usuario ya está en esa sede, área y puesto'),
  )
  render(
    <CambiarPuestoModal
      usuarios={[usuario]}
      catalogos={{
        sedes: [item('s1', 'Lima'), item('s2', 'Arequipa')],
        areas: [item('a1', 'Operaciones')],
        puestos: [
          item('p1', 'Operario', { areaId: 'a1' }),
          item('p2', 'Supervisor', { areaId: 'a1' }),
        ],
      }}
      onCerrar={() => {}}
      onHecho={() => {}}
    />,
  )

  fireEvent.click(screen.getByRole('button', { name: 'Guardar cambio' }))
  await screen.findByText('El usuario ya está en esa sede, área y puesto')

  fireEvent.change(screen.getByLabelText('Puesto'), { target: { value: 'p2' } })
  await waitFor(() =>
    expect(screen.queryByText('El usuario ya está en esa sede, área y puesto')).toBeNull(),
  )
})
