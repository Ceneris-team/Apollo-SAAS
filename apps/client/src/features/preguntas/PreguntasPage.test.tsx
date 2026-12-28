// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { PreguntasDto } from '@apollo/shared/src/dtos/pregunta.dto'
import { PreguntasPage } from './PreguntasPage'

const fetchMock = vi.fn()

vi.mock('../../shared/lib/sesion', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../shared/lib/sesion')>()
  return {
    ...actual,
    obtenerUsuarioSesion: () => ({
      id: 'sup-1',
      nombre: 'Supervisor Test',
      role: 'SUPERVISOR',
      empresaId: 'emp-1',
    }),
  }
})

vi.mock('../../shared/components/layout/AdminLayout', () => ({
  AdminLayout: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}))

vi.mock('../admin/capacitaciones/CabeceraCapacitacion', () => ({
  CabeceraCapacitacion: ({ titulo }: { titulo: string }) => <h1>{titulo}</h1>,
}))

vi.mock('./useVideoConPreguntas', () => ({
  useVideoCapsula: () => ({
    video: {
      capsula: { id: 'cap-vid', titulo: 'Anclaje seguro' },
      estado: 'LISTO',
      motivo: null,
      url: 'https://video.test/index.m3u8',
      thumbnailUrl: null,
      tipo: 'application/vnd.apple.mpegurl',
      inicioSeg: 0,
      finSeg: 60,
      expiraEn: null,
    },
    error: '',
  }),
  useVideoMaterial: () => ({ video: null, error: '' }),
}))

vi.mock('./useHlsPlayback', () => ({
  useHlsPlayback: () => ({ error: '', reintentar: vi.fn() }),
}))

const baseData: PreguntasDto = {
  capacitacion: {
    id: 'curso-1',
    titulo: 'Trabajo en altura',
    estado: 'DRAFT',
    editable: true,
  },
  version: 2,
  limites: {
    maxPreguntas: 100,
    maxPorCapsula: 10,
    separacionMinSeg: 5,
    minOpciones: 2,
    maxOpciones: 6,
  },
  iaDisponible: true,
  iaMotivo: null,
  capsulasVideo: [],
  capsulasPantalla: [],
  capsulasDiapositivas: [
    {
      id: 'cap-slide',
      titulo: 'Uso de arnés',
      orden: 1,
      materialId: 'mat-1',
      desde: 1,
      hasta: 10,
      material: { id: 'mat-1', nombre: 'guia.pdf' },
    },
  ],
  preguntas: [
    {
      id: 'p-ia',
      tipo: 'OPCION_UNICA',
      origen: 'IA',
      enunciado: '¿Qué debes revisar en el arnés antes de usarlo?',
      opciones: [
        { id: 'a', texto: 'Las costuras y hebillas', correcta: true },
        { id: 'b', texto: 'El color de la etiqueta', correcta: false },
      ],
      explicacion: 'La diapositiva 7 indica revisar costuras y hebillas.',
      capsulaId: 'cap-slide',
      segundo: null,
      orden: 1,
      actualizadoEn: '2026-12-15T10:00:00Z',
      fuente: {
        tipo: 'DIAPOSITIVA',
        etiqueta: 'Diapositiva 7',
        capsulaId: 'cap-slide',
        materialId: 'mat-1',
        numero: 7,
        aproximada: false,
      },
      regeneraciones: 0,
      editadaPorHumano: false,
      revisada: true,
    },
    {
      id: 'p-manual',
      tipo: 'VERDADERO_FALSO',
      origen: 'MANUAL',
      enunciado: 'El casco debe llevar barbiquejo en altura.',
      opciones: [
        { id: 'v', texto: 'Verdadero', correcta: true },
        { id: 'f', texto: 'Falso', correcta: false },
      ],
      explicacion: 'Evita que el casco caiga.',
      capsulaId: null,
      segundo: null,
      orden: 2,
      actualizadoEn: '2026-12-15T10:00:00Z',
      fuente: {
        tipo: 'MANUAL',
        etiqueta: 'Escrita a mano',
        capsulaId: null,
      },
      regeneraciones: 0,
      editadaPorHumano: false,
      revisada: false,
    },
  ],
}

function respuestaJson(body: unknown, ok = true, status = 200) {
  return Promise.resolve({
    ok,
    status,
    json: () => Promise.resolve(body),
  })
}

describe('HU-25: PreguntasPage', () => {
  beforeEach(() => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
  })

  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('muestra contador de revisadas, filtro IA, fuente de diapositiva y comparación al regenerar', async () => {
    fetchMock.mockImplementation((url: string, init?: RequestInit) => {
      if (url.endsWith('/preguntas') && (!init?.method || init.method === 'GET')) {
        return respuestaJson(baseData)
      }
      if (url.endsWith('/preguntas/p-ia/fuente')) {
        return respuestaJson({
          tipo: 'DIAPOSITIVA',
          etiqueta: 'Diapositiva 7',
          aproximada: false,
          capsula: { id: 'cap-slide', titulo: 'Uso de arnés' },
          diapositiva: {
            materialId: 'mat-1',
            numero: 7,
            desde: 1,
            hasta: 10,
            totalPaginas: 10,
            lqip: 'data:image/webp;base64,abc',
            ancho: 1280,
            alto: 720,
            url: 'https://cdn.test/slide-7.webp',
            texto: null,
          },
        })
      }
      if (url.endsWith('/preguntas/p-ia/regenerar') && init?.method === 'POST') {
        return respuestaJson({
          ...baseData,
          version: 3,
          preguntas: [
            {
              ...baseData.preguntas[0],
              enunciado: '¿Cuál es la inspección obligatoria previa al uso del arnés?',
              regeneraciones: 1,
              revisada: false,
            },
            baseData.preguntas[1],
          ],
        })
      }
      return respuestaJson({})
    })

    render(<PreguntasPage cursoId="curso-1" />)

    await waitFor(() => {
      expect(screen.getByText('1 de 2 revisadas')).toBeTruthy()
    })

    // Verifica que la pregunta de diapositivas no se pinta como "Solo banco"
    expect(screen.getByText('Diapositiva 7')).toBeTruthy()

    // Filtrar por Generadas por IA
    fireEvent.click(screen.getByRole('tab', { name: 'Generadas por IA' }))
    expect(screen.queryByText('El casco debe llevar barbiquejo en altura.')).toBeNull()

    // Abrir pestaña Fuente
    fireEvent.click(screen.getByRole('tab', { name: 'Fuente' }))
    await waitFor(() => {
      expect(screen.getByText('Diapositiva 7 de 10')).toBeTruthy()
    })

    // Regenerar con instrucción opcional
    fireEvent.click(screen.getByRole('button', { name: /Regenerar/i }))
    fireEvent.change(screen.getByLabelText('Instrucción opcional para la IA'), {
      target: { value: 'hazla más específica' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Regenerar pregunta' }))

    await waitFor(() => {
      expect(screen.getByText('Nueva versión generada. ¿La conservas?')).toBeTruthy()
    })
    expect(screen.getByRole('button', { name: /Conservar la nueva/i })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Volver a la anterior/i })).toBeTruthy()
  })

  it('deshabilita Regenerar cuando la IA no está configurada', async () => {
    fetchMock.mockImplementation(() =>
      respuestaJson({
        ...baseData,
        iaDisponible: false,
        iaMotivo:
          'La regeneración con IA no está disponible en este momento. Puedes editar la pregunta manualmente o avisar al administrador de la plataforma.',
      }),
    )

    render(<PreguntasPage cursoId="curso-1" />)

    await waitFor(() => {
      expect(
        screen.getByText(
          'La regeneración con IA no está disponible en este momento. Puedes editar la pregunta manualmente o avisar al administrador de la plataforma.',
        ),
      ).toBeTruthy()
    })
    const btn = screen.getByRole('button', { name: /Regenerar/i }) as HTMLButtonElement
    expect(btn.disabled).toBe(true)
  })

  it('DEF-169 y DEF-171: muestra el minuto de origen en video y evita «Escrita a mano» en pregunta IA sin fuente', async () => {
    const datosConVideoYIaSinFuente: PreguntasDto = {
      ...baseData,
      capsulasVideo: [
        {
          id: 'cap-vid',
          titulo: 'Anclaje seguro',
          orden: 2,
          inicioSeg: 0,
          finSeg: 120,
          material: { id: 'mat-vid', nombre: 'video.mp4' },
        },
      ],
      preguntas: [
        {
          ...baseData.preguntas[0],
          id: 'p-vid',
          capsulaId: 'cap-vid',
          segundo: 48,
          fuente: {
            tipo: 'VIDEO',
            etiqueta: 'Minuto 0:10',
            capsulaId: 'cap-vid',
            segundo: 48,
            inicioSeg: 10,
            finSeg: 20,
            aproximada: false,
          },
        },
        {
          ...baseData.preguntas[0],
          id: 'p-ia-sin-fuente',
          orden: 2,
          capsulaId: null,
          segundo: null,
          fuente: {
            tipo: 'MANUAL',
            etiqueta: 'Sin fuente registrada',
            capsulaId: null,
            aproximada: true,
          },
        },
      ],
    }

    fetchMock.mockImplementation((url: string) => {
      if (url.endsWith('/preguntas')) return respuestaJson(datosConVideoYIaSinFuente)
      if (url.endsWith('/preguntas/p-vid/fuente')) {
        return respuestaJson({
          tipo: 'VIDEO',
          etiqueta: 'Minuto 0:10',
          aproximada: false,
          capsula: { id: 'cap-vid', titulo: 'Anclaje seguro' },
          video: {
            materialId: 'mat-vid',
            materialDisponible: true,
            inicioSeg: 10,
            finSeg: 20,
            segundo: 48,
            fraseOrigen: 'Explica el anclaje en 0:10.',
            segmentos: [
              { inicioSeg: 10, finSeg: 20, texto: 'Explica el anclaje en 0:10.', resaltado: true },
            ],
          },
        })
      }
      if (url.endsWith('/preguntas/p-ia-sin-fuente/fuente')) {
        return respuestaJson({
          tipo: 'MANUAL',
          etiqueta: 'Sin fuente registrada',
          capsula: null,
        })
      }
      return respuestaJson({})
    })

    render(<PreguntasPage cursoId="curso-1" />)
    await waitFor(() => {
      expect(screen.getByText('Pregunta 1')).toBeTruthy()
    })

    // DEF-169: el botón "Ir al minuto" usa 0:10 (inicioSeg), no 0:48 (segundo)
    fireEvent.click(screen.getByRole('tab', { name: 'Fuente' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Ir al minuto 0:10/i })).toBeTruthy()
    })
    expect(screen.queryByRole('button', { name: /Ir al minuto 0:48/i })).toBeNull()

    // DEF-171: pregunta IA sin fuente no dice "Escrita a mano"
    const botonesLista = screen.getAllByRole('button')
    const btnSegunda = botonesLista.find((b) => b.textContent?.includes('2'))!
    fireEvent.click(btnSegunda)
    await waitFor(() => {
      expect(screen.getByText('Generada por IA · sin fuente registrada')).toBeTruthy()
    })
    expect(screen.queryByText('Escrita a mano')).toBeNull()
  })

  it('DEF-174, DEF-175, DEF-178 y DEF-179: Enter abre el ítem enfocado, modo lectura oculta Marcar revisada, video sin segundo no dice Pantalla y Esc cierra el detalle', async () => {
    const datos: PreguntasDto = {
      ...baseData,
      capacitacion: { ...baseData.capacitacion, estado: 'PUBLISHED', editable: false },
      capsulasVideo: [
        {
          id: 'cap-vid',
          titulo: 'Anclaje seguro',
          orden: 2,
          inicioSeg: 0,
          finSeg: 120,
          material: { id: 'mat-vid', nombre: 'video.mp4' },
        },
      ],
      preguntas: [
        baseData.preguntas[0],
        {
          ...baseData.preguntas[1],
          id: 'p-vid-sin-min',
          orden: 2,
          enunciado: 'Pregunta de video sin minuto',
          capsulaId: 'cap-vid',
          segundo: null,
          revisada: false,
        },
      ],
    }

    fetchMock.mockImplementation(() => respuestaJson(datos))

    render(<PreguntasPage cursoId="curso-1" />)
    await waitFor(() => {
      expect(screen.getByText('Pregunta de video sin minuto')).toBeTruthy()
    })

    // DEF-178: no muestra "Anclaje seguro · Pantalla"
    expect(screen.getByText(/Anclaje seguro · Video \(sin minuto asignado\)/)).toBeTruthy()
    expect(screen.queryByText(/Anclaje seguro · Pantalla/)).toBeNull()

    // DEF-174: keydown Enter sobre el botón de la pregunta 2 no queda bloqueado con preventDefault
    const btnPregunta2 = screen.getByRole('button', { name: /Pregunta de video sin minuto/i })
    const eventoEnter = new KeyboardEvent('keydown', {
      key: 'Enter',
      bubbles: true,
      cancelable: true,
    })
    btnPregunta2.dispatchEvent(eventoEnter)
    expect(eventoEnter.defaultPrevented).toBe(false)

    // Seleccionar pregunta 2 (no revisada) abre el detalle
    fireEvent.click(btnPregunta2)
    await waitFor(() => {
      expect(screen.getByText('Pregunta 2')).toBeTruthy()
    })

    // DEF-175: en modo lectura no existe botón para marcar revisada
    expect(screen.queryByRole('button', { name: /Marcar revisada/i })).toBeNull()

    // DEF-179: Esc cierra el detalle (aside vuelve a tener clase hidden lg:block)
    const aside = screen.getByLabelText('Detalle de la pregunta 2')
    expect(aside.className).toContain('fixed inset-0')
    fireEvent.keyDown(window, { key: 'Escape' })
    await waitFor(() => {
      expect(aside.className).toContain('hidden lg:block')
    })
  })
})
