// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, test, vi } from 'vitest'
import JuegoAutorPage from './JuegoAutorPage'
import { juegoFetch } from './juegosApi'
import { notify } from '../../../shared/lib/toast'
vi.mock('../../../shared/lib/toast', () => ({ notify: { success: vi.fn(), error: vi.fn() } }))

vi.mock('./juegosApi', () => ({ juegoFetch: vi.fn() }))
vi.mock('../../trabajador/CapsulasCapacitacionModal', () => ({
  CapsulasCapacitacionModal: () => null,
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
  vi.mocked(juegoFetch).mockReset()
})

function contenido(total: number) {
  return {
    templateId: 'drag_drop_blocks',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      steps: Array.from({ length: total }, (_, i) => ({
        id: `p${i}`,
        texto: `Paso ${i + 1}`,
        explanation: 'Motivo',
      })),
    },
  }
}

test('informa el puntaje imposible y permite aplicar el máximo alcanzable', async () => {
  const juego = contenido(5)
  juego.config = { ...juego.config, pointsPerHit: 2, passingScore: 10 }
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    estadoCurso: 'DRAFT',
    revision: { id: 'revision', estado: 'DRAFT', contenido: juego },
  })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.change(await screen.findByLabelText('Puntaje mínimo'), { target: { value: '15' } })
  expect(
    await screen.findByText(
      'El puntaje mínimo de 15 supera el máximo alcanzable de 10. Ningún trabajador podría aprobar.',
    ),
  ).toBeTruthy()
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  expect((await screen.findByRole('alert')).textContent).toContain('Puntaje mínimo configurado: 15')
  expect(juegoFetch).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: 'Aplicar 10 puntos' }))
  expect((screen.getByLabelText('Puntaje mínimo') as HTMLInputElement).value).toBe('10')
  expect(
    screen.queryByText(
      'El puntaje mínimo de 15 supera el máximo alcanzable de 10. Ningún trabajador podría aprobar.',
    ),
  ).toBeNull()
})

test('HU-27: muestra el editor visual y genera un escenario', async () => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => true),
  )
  const revision = {
    id: 'revision',
    estado: 'DRAFT',
    contenido: {
      templateId: 'decision_scenario',
      version: '1.0',
      config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
      data: {
        opciones: [
          { id: 'detener', texto: 'Detener', consecuencia: 'Se evita la exposición.' },
          { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
        ],
        items: [
          {
            id: 'situacion',
            texto: 'Hay un peligro activo.',
            opcionesIds: ['detener', 'continuar'],
            correctaId: 'detener',
            explanation: 'Primero se controla el peligro.',
          },
        ],
      },
    },
  }
  const generado = {
    ...revision,
    contenido: {
      ...revision.contenido,
      data: {
        ...revision.contenido.data,
        opciones: [
          { id: 'detener', texto: 'Detener', consecuencia: 'Protege a las personas.' },
          { id: 'continuar', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
        ],
        items: [
          {
            ...revision.contenido.data.items[0],
            texto: 'Un equipo detecta una fuga.',
          },
        ],
      },
    },
  }
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce({ estadoCurso: 'DRAFT', revision })
    .mockResolvedValueOnce(generado)
    .mockImplementationOnce(async (_url, init) => ({
      ...generado,
      contenido: JSON.parse(init!.body as string),
    }))

  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)

  expect((await screen.findAllByDisplayValue('Detener')).length).toBeGreaterThan(0)
  expect(screen.getByDisplayValue('Se evita la exposición.')).toBeTruthy()
  fireEvent.change(screen.getByRole('textbox', { name: 'Situación o tema para generar' }), {
    target: { value: 'Enchufe dañado' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Generar escenario con IA' }))
  await waitFor(() =>
    expect(juegoFetch).toHaveBeenLastCalledWith(
      '/api/capacitaciones/curso/capsulas/capsula/juego/generar-escenario',
      expect.objectContaining({ method: 'POST' }),
    ),
  )
  expect(await screen.findByDisplayValue('Un equipo detecta una fuga.')).toBeTruthy()
  expect(screen.getByDisplayValue('Protege a las personas.')).toBeTruthy()

  fireEvent.change(screen.getByRole('textbox', { name: 'Texto de situación 1' }), {
    target: { value: 'La alarma indica una fuga.' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'Consecuencia de opción 1' }), {
    target: { value: 'Se evita la exposición.' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(3))
  const cuerpo = JSON.parse(vi.mocked(juegoFetch).mock.calls[2][1]!.body as string)
  await waitFor(() =>
    expect(notify.success).toHaveBeenCalledWith('Cambios del juego guardados correctamente'),
  )
  expect(cuerpo.version).toBe('1.1')
  expect(cuerpo.data.items[0].texto).toBe('La alarma indica una fuga.')
  expect(cuerpo.data.opciones[0].consecuencia).toBe('Se evita la exposición.')
})

test('explica por qué un curso en revisión no permite editar aunque el juego sea borrador', async () => {
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    estadoCurso: 'IN_REVIEW',
    revision: { id: 'revision', estado: 'DRAFT', contenido: contenido(3) },
  })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  expect(
    await screen.findByText(
      'La capacitación está en revisión. Devuélvela a borrador para modificar el juego.',
    ),
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Guardar borrador' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Generar escenario con IA' })).toBeNull()
})

test('muestra como toast e informe el rechazo de una pieza repetida al guardar', async () => {
  const opciones = ['a', 'b', 'c'].map((id) => ({ id, texto: `Pareja ${id}` }))
  const juego = {
    templateId: 'match_pairs',
    version: '1.0',
    config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
    data: {
      opciones,
      items: opciones.map(({ id }, i) => ({
        id: `i${i}`,
        texto: `Pieza ${i}`,
        opcionesIds: opciones.map((o) => o.id),
        correctaId: id,
        explanation: 'Motivo',
      })),
    },
  }
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    estadoCurso: 'DRAFT',
    revision: { id: 'revision', estado: 'DRAFT', contenido: juego },
  })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.change(await screen.findByRole('textbox', { name: 'Texto de pieza 2' }), {
    target: { value: '  PIEZA 0  ' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  expect((await screen.findByRole('alert')).textContent).toContain(
    'Esta pieza ya existe en el mismo lado del emparejamiento.',
  )
  expect(notify.error).toHaveBeenCalledWith(
    'No se pudieron guardar los cambios del juego',
    expect.objectContaining({
      message: expect.stringContaining('Esta pieza ya existe en el mismo lado del emparejamiento.'),
    }),
  )
  expect(juegoFetch).toHaveBeenCalledTimes(1)
})

test('DEF-188: pide confirmación antes de reemplazar un escenario editado', async () => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => false),
  )
  vi.mocked(juegoFetch).mockResolvedValueOnce({
    estadoCurso: 'DRAFT',
    revision: {
      id: 'revision',
      estado: 'DRAFT',
      contenido: {
        templateId: 'decision_scenario',
        version: '1.1',
        config: { pointsPerHit: 1, passingScore: 1, requireCompletion: true },
        data: {
          opciones: [
            { id: 'a', texto: 'Detener', consecuencia: 'Evita el riesgo.' },
            { id: 'b', texto: 'Continuar', consecuencia: 'Aumenta el riesgo.' },
          ],
          items: [
            {
              id: 'i',
              texto: 'Hay un peligro.',
              opcionesIds: ['a', 'b'],
              correctaId: 'a',
              explanation: 'Se detiene la tarea.',
            },
          ],
        },
      },
    },
  })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  const situacion = await screen.findByRole('textbox', { name: 'Texto de situación 1' })
  fireEvent.change(situacion, { target: { value: 'Situación editada' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Situación o tema para generar' }), {
    target: { value: 'Nuevo escenario' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Generar escenario con IA' }))
  expect(window.confirm).toHaveBeenCalled()
  expect(juegoFetch).toHaveBeenCalledTimes(1)
})

test('DEF-188: conserva un escenario nuevo escrito si se cancela la generación', async () => {
  vi.stubGlobal(
    'confirm',
    vi.fn(() => false),
  )
  vi.mocked(juegoFetch).mockResolvedValueOnce({ estadoCurso: 'DRAFT', revision: null })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: /Escenario de decisión/ }))
  const situacion = screen.getByRole('textbox', { name: 'Texto de situación 1' })
  fireEvent.change(situacion, { target: { value: 'Riesgo eléctrico sin controlar' } })
  fireEvent.change(screen.getByRole('textbox', { name: 'Situación o tema para generar' }), {
    target: { value: 'Un equipo con cables expuestos' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Generar escenario con IA' }))
  expect(window.confirm).toHaveBeenCalledOnce()
  expect(juegoFetch).toHaveBeenCalledTimes(1)
  expect((situacion as HTMLInputElement).value).toBe('Riesgo eléctrico sin controlar')
})

test('DEF-190: SUPERADMIN no ve acciones de edición ni generación', async () => {
  vi.mocked(juegoFetch).mockResolvedValueOnce({ estadoCurso: 'DRAFT', revision: null })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar={false} plataforma />)
  expect(
    await screen.findByText(
      'La edición de juegos está disponible para administradores de empresa y supervisores.',
    ),
  ).toBeTruthy()
  expect(screen.queryByRole('button', { name: 'Generar escenario con IA' })).toBeNull()
  expect(screen.queryByRole('button', { name: 'Guardar borrador' })).toBeNull()
})

test.each([2, 11])(
  'DEF-80: avisa en español al guardar %i pasos y no envía contenido inválido',
  async (total) => {
    vi.mocked(juegoFetch).mockResolvedValueOnce({
      estadoCurso: 'DRAFT',
      revision: {
        id: 'revision',
        estado: 'DRAFT',
        contenido: contenido(total),
      },
    })
    render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
    const campo = await screen.findByRole('textbox', { name: 'Texto del paso 1' })
    expect(screen.queryByRole('textbox', { name: 'Contenido JSON' })).toBeNull()
    fireEvent.change(campo, { target: { value: 'Paso corregido' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    expect((await screen.findByRole('alert')).textContent).toContain(
      total < 3 ? 'al menos 3 pasos' : 'como máximo 10 pasos',
    )
    expect(notify.error).toHaveBeenCalledWith(
      'No se pudieron guardar los cambios del juego',
      expect.objectContaining({
        message: expect.stringContaining(total < 3 ? 'al menos 3 pasos' : 'como máximo 10 pasos'),
      }),
    )
    expect(juegoFetch).toHaveBeenCalledTimes(1)

    if (total < 3) {
      fireEvent.click(screen.getByRole('button', { name: 'Agregar paso' }))
      fireEvent.change(screen.getByRole('textbox', { name: 'Texto del paso 3' }), {
        target: { value: 'Paso nuevo' },
      })
      fireEvent.change(
        screen.getAllByRole('textbox', { name: /Explicación de la respuesta correcta/ })[2],
        { target: { value: 'Motivo nuevo' } },
      )
    } else fireEvent.click(screen.getByRole('button', { name: 'Eliminar paso 11' }))
    const corregido = contenido(total < 3 ? 3 : 10)
    vi.mocked(juegoFetch).mockResolvedValueOnce({
      id: 'revision',
      estado: 'DRAFT',
      contenido: corregido,
    })
    expect(screen.queryByRole('alert')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
    await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
    expect(juegoFetch).toHaveBeenLastCalledWith(
      '/api/capacitaciones/curso/capsulas/capsula/juego/borrador',
      expect.objectContaining({ method: 'PUT', body: expect.any(String) }),
    )
    const body = JSON.parse(vi.mocked(juegoFetch).mock.calls[1][1]!.body as string)
    expect(body.data.steps).toHaveLength(total < 3 ? 3 : 10)
    expect(body.data.steps[0].texto).toBe('Paso corregido')
    expect((await screen.findByRole('status')).textContent).toContain(
      'Cambios del juego guardados correctamente',
    )
  },
)

test('permite crear un verdadero/falso y seleccionar gráficamente la solución', async () => {
  vi.mocked(juegoFetch).mockResolvedValueOnce({ estadoCurso: 'DRAFT', revision: null })
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: /Verdadero o falso/ }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Texto de afirmación 1' }), {
    target: { value: 'Usar casco es obligatorio.' },
  })
  fireEvent.click(screen.getAllByRole('radio', { name: 'Verdadero' })[0])
  fireEvent.change(
    screen.getAllByRole('textbox', { name: /Explicación de la respuesta correcta/ })[0],
    {
      target: { value: 'Protege la cabeza.' },
    },
  )
  expect((screen.getAllByRole('radio', { name: 'Verdadero' })[0] as HTMLInputElement).checked).toBe(
    true,
  )
  expect(screen.queryByRole('textbox', { name: 'Contenido JSON' })).toBeNull()
})

test.each([
  ['Emparejar elementos', 'Pieza', 'Pareja', 'Pareja correcta'],
  ['Clasificación', 'Tarjeta', 'Categoría', 'Categoría correcta'],
  ['Escenario de decisión', 'Situación', 'Opción', 'Respuesta correcta'],
])('crea %s con su formulario y guarda el contrato', async (plantilla, item, opcion, solucion) => {
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce({ estadoCurso: 'DRAFT', revision: null })
    .mockImplementationOnce(async (_url, init) => ({
      id: 'revision',
      estado: 'DRAFT',
      contenido: JSON.parse(init!.body as string),
    }))
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: new RegExp(plantilla) }))
  for (let i = 1; i <= (plantilla === 'Emparejar elementos' ? 3 : 2); i++)
    fireEvent.change(screen.getByRole('textbox', { name: `${opcion} ${i}` }), {
      target: { value: `Respuesta ${i}` },
    })
  if (plantilla === 'Escenario de decisión')
    for (let i = 1; i <= 2; i++)
      fireEvent.change(screen.getByRole('textbox', { name: `Consecuencia de opción ${i}` }), {
        target: { value: `Consecuencia ${i}` },
      })
  const cantidad = plantilla === 'Escenario de decisión' ? 1 : plantilla === 'Clasificación' ? 4 : 3
  for (let i = 1; i <= cantidad; i++) {
    fireEvent.change(screen.getByRole('textbox', { name: `Texto de ${item.toLowerCase()} ${i}` }), {
      target: { value: `Elemento ${i}` },
    })
    fireEvent.change(
      screen.getAllByRole('textbox', { name: /Explicación de la respuesta correcta/ })[i - 1],
      { target: { value: `Motivo ${i}` } },
    )
  }
  if (cantidad === 1) fireEvent.click(screen.getByRole('radio', { name: 'Respuesta 1' }))
  if (plantilla === 'Emparejar elementos')
    fireEvent.change(screen.getAllByRole('textbox', { name: 'URL de imagen (opcional)' })[0], {
      target: { value: '/senal.png' },
    })
  expect(screen.getAllByText(solucion).length).toBe(cantidad)
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
})

test('configura un visor de PDF sin editar JSON', async () => {
  vi.mocked(juegoFetch)
    .mockResolvedValueOnce({ estadoCurso: 'DRAFT', revision: null })
    .mockImplementationOnce(async (_url, init) => ({
      id: 'revision',
      estado: 'DRAFT',
      contenido: JSON.parse(init!.body as string),
    }))
  render(<JuegoAutorPage cursoId="curso" capsulaId="capsula" puedePublicar />)
  fireEvent.click(await screen.findByRole('button', { name: /Visor de documentos/ }))
  fireEvent.change(screen.getByRole('textbox', { name: 'Título del documento' }), {
    target: { value: 'Manual SST' },
  })
  fireEvent.change(screen.getByRole('textbox', { name: 'URL del PDF' }), {
    target: { value: '/manual.pdf' },
  })
  fireEvent.change(screen.getByRole('spinbutton', { name: 'Número de páginas' }), {
    target: { value: '3' },
  })
  fireEvent.click(screen.getByRole('button', { name: 'Guardar borrador' }))
  await waitFor(() => expect(juegoFetch).toHaveBeenCalledTimes(2))
  expect(screen.queryByRole('alert')).toBeNull()
})
